import { Pool, PoolClient, types } from 'pg';
import { env } from './env';

// Parse PostgreSQL BIGINT (OID 20) and NUMERIC (OID 1700) into JS numbers so IDs and COUNT(*) match JSON expectations.
types.setTypeParser(20, (val: string) => parseInt(val, 10));
types.setTypeParser(1700, (val: string) => parseFloat(val));

export type DbRow = Record<string, any>;

export interface DbExecResult {
  insertId: number;
  affectedRows: number;
  rows: DbRow[];
}

export interface DbClient {
  query<T extends DbRow[] = DbRow[]>(sql: string, params?: any[]): Promise<T>;
  execute(sql: string, params?: any[]): Promise<DbExecResult>;
}

let pool: Pool | undefined;

/**
 * Converts `?` positional SQL placeholders into PostgreSQL `$1, $2, ...` placeholders
 * while leaving `?` characters inside string literals and SQL comments untouched.
 */
export function convertPlaceholders(sql: string): string {
  let out = '';
  let paramIndex = 1;
  let i = 0;

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    // Single-quoted SQL string literal ('...' with '' escape)
    if (ch === "'") {
      out += ch;
      i++;
      while (i < sql.length) {
        out += sql[i];
        if (sql[i] === "'") {
          if (sql[i + 1] === "'") {
            out += "'";
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      continue;
    }

    // Line comment (-- ...)
    if (ch === '-' && next === '-') {
      while (i < sql.length && sql[i] !== '\n') {
        out += sql[i];
        i++;
      }
      continue;
    }

    // Block comment (/* ... */)
    if (ch === '/' && next === '*') {
      out += '/*';
      i += 2;
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) {
        out += sql[i];
        i++;
      }
      if (i < sql.length) {
        out += '*/';
        i += 2;
      }
      continue;
    }

    if (ch === '?') {
      out += `$${paramIndex++}`;
      i++;
      continue;
    }

    out += ch;
    i++;
  }

  return out;
}

function buildPoolConfig() {
  const useSsl = env.db.ssl || Boolean(env.db.connectionString);
  const ssl = useSsl ? { rejectUnauthorized: false } : undefined;

  if (env.db.connectionString) {
    return {
      connectionString: env.db.connectionString,
      ssl,
      max: 10,
    };
  }

  return {
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.database,
    ssl,
    max: 10,
  };
}

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool(buildPoolConfig());
  }
  return pool;
}

function wrapRunner(runner: Pool | PoolClient): DbClient {
  return {
    async query<T extends DbRow[] = DbRow[]>(sql: string, params: any[] = []): Promise<T> {
      const result = await runner.query(convertPlaceholders(sql), params);
      return result.rows as T;
    },
    async execute(sql: string, params: any[] = []): Promise<DbExecResult> {
      const result = await runner.query(convertPlaceholders(sql), params);
      const firstId = result.rows[0]?.id;
      return {
        insertId: firstId !== undefined && firstId !== null ? Number(firstId) : 0,
        affectedRows: result.rowCount ?? 0,
        rows: result.rows,
      };
    },
  };
}

export async function query<T extends DbRow[] = DbRow[]>(sql: string, params: any[] = []): Promise<T> {
  return wrapRunner(getPool()).query<T>(sql, params);
}

export async function execute(sql: string, params: any[] = []): Promise<DbExecResult> {
  return wrapRunner(getPool()).execute(sql, params);
}

export async function withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(wrapRunner(client));
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function closeDb(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}

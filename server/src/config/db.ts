import mysql, { Pool, PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import knex, { Knex } from 'knex';
import { env } from './env';

let pool: Pool | null = null;
let knexInstance: Knex | null = null;

export function getPool(): Pool {
  if (!pool) {
    pool = mysql.createPool({
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      database: env.db.database,
      waitForConnections: true,
      connectionLimit: 15,
      queueLimit: 0,
      timezone: 'Z',
      dateStrings: false,
      ssl: env.db.ssl ? { rejectUnauthorized: false } : undefined,
    });
  }
  return pool;
}

export function getKnex(): Knex {
  if (!knexInstance) {
    knexInstance = knex({
      client: 'mysql2',
      connection: {
        host: env.db.host,
        port: env.db.port,
        user: env.db.user,
        password: env.db.password,
        database: env.db.database,
        timezone: 'Z',
      },
      pool: { min: 0, max: 10 },
    });
  }
  return knexInstance;
}

export type DbRow = RowDataPacket & Record<string, any>;

export async function query<T extends RowDataPacket[] = DbRow[]>(
  sql: string,
  params: any[] = []
): Promise<T> {
  const [rows] = await getPool().execute<T>(sql, params);
  return rows;
}

export async function execute(sql: string, params: any[] = []): Promise<ResultSetHeader> {
  const [result] = await getPool().execute<ResultSetHeader>(sql, params);
  return result;
}

export async function withTransaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function closeDb(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
  if (knexInstance) {
    await knexInstance.destroy();
    knexInstance = null;
  }
}

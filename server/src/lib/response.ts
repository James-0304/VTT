import { Response } from 'express';

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
}

export function ok<T>(
  res: Response,
  data: T,
  meta?: PaginationMeta | Record<string, unknown>,
  status = 200
): Response {
  const payload: Record<string, unknown> = { data };
  if (meta) {
    payload.meta = meta;
  }
  return res.status(status).json(payload);
}

export function created<T>(res: Response, data: T): Response {
  return ok(res, data, undefined, 201);
}

export function parsePagination(query: Record<string, unknown>): {
  page: number;
  pageSize: number;
  offset: number;
} {
  const rawPage = Number(query.page ?? 1);
  const rawSize = Number(query.pageSize ?? 20);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const pageSize =
    Number.isFinite(rawSize) && rawSize >= 1 ? Math.min(Math.floor(rawSize), 50) : 20;
  return { page, pageSize, offset: (page - 1) * pageSize };
}

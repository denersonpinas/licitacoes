import pg from "pg";

// Datas e numéricos: timestamptz vira Date (padrão); numeric vira number (os valores cabem em double).
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));

declare global {
  // eslint-disable-next-line no-var
  var __radarPool: pg.Pool | undefined;
}

/** URL do banco. Na Vercel o banco do Radar foi conectado com o prefixo LICITACAO_STORAGE_, que tem prioridade sobre DATABASE_URL. */
export function urlDoBanco(): string | undefined {
  return process.env.LICITACAO_STORAGE_DATABASE_URL || process.env.DATABASE_URL;
}

export function pool(): pg.Pool {
  if (!globalThis.__radarPool) {
    const url = urlDoBanco();
    if (!url) throw new Error("DATABASE_URL não definida. Copie .env.example para .env.");
    globalThis.__radarPool = new pg.Pool({ connectionString: url, max: Number(process.env.DB_POOL_MAX ?? 10) });
  }
  return globalThis.__radarPool;
}

export async function q<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const r = await pool().query(sql, params);
  return r.rows as T[];
}

export async function q1<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
  const r = await q<T>(sql, params);
  return r[0];
}

export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const r = await fn(c);
    await c.query("COMMIT");
    return r;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

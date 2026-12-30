// Aplica, em ordem, os arquivos de db/migrations ainda não aplicados.
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { pool, urlDoBanco } from "../src/lib/db";

export async function migrate(): Promise<string[]> {
  const p = pool();
  await p.query(`CREATE TABLE IF NOT EXISTS schema_migrations (nome text PRIMARY KEY, aplicada_em timestamptz NOT NULL DEFAULT now())`);
  const feitas = new Set((await p.query(`SELECT nome FROM schema_migrations`)).rows.map((r) => r.nome as string));
  const dir = path.resolve(process.cwd(), "db/migrations");
  const arquivos = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const aplicadas: string[] = [];
  for (const f of arquivos) {
    if (feitas.has(f)) continue;
    const sql = fs.readFileSync(path.join(dir, f), "utf8");
    const c = await p.connect();
    try {
      await c.query("BEGIN");
      await c.query(sql);
      await c.query(`INSERT INTO schema_migrations (nome) VALUES ($1)`, [f]);
      await c.query("COMMIT");
      aplicadas.push(f);
    } catch (e) {
      await c.query("ROLLBACK");
      throw new Error(`Falha na migração ${f}: ${(e as Error).message}`);
    } finally {
      c.release();
    }
  }
  return aplicadas;
}

const direto = process.argv[1] && path.resolve(process.argv[1]).includes("migrate");
if (direto && !urlDoBanco() && process.argv.includes("--se-configurado")) {
  // Build na Vercel antes de o banco ser conectado: segue sem migrar.
  console.log("DATABASE_URL não definida: migrações puladas.");
} else if (direto) {
  migrate()
    .then((a) => {
      console.log(a.length ? `Migrações aplicadas: ${a.join(", ")}` : "Banco já está atualizado.");
      return pool().end();
    })
    .catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
}

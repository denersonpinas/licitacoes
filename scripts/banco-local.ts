// Postgres embutido para desenvolvimento (sem Docker nem instalação), em .data/pg.
// Cria o banco "radar" se faltar e aplica as migrações. Se a porta já estiver em uso, assume que o banco já está no ar.
import "dotenv/config";
import path from "node:path";
import fs from "node:fs";
import net from "node:net";
import EmbeddedPostgres from "embedded-postgres";

export const PORTA_LOCAL = Number(process.env.LOCAL_PG_PORT ?? 5433);

function portaEmUso(porta: number): Promise<boolean> {
  return new Promise((ok) => {
    const s = net.connect({ port: porta, host: "127.0.0.1" });
    s.once("connect", () => (s.destroy(), ok(true)));
    s.once("error", () => ok(false));
  });
}

/** Sobe o banco local. Devolve uma função para pará-lo (ou null se ele já estava no ar). */
export async function subirBancoLocal(): Promise<(() => Promise<void>) | null> {
  process.env.DATABASE_URL ??= `postgres://postgres:postgres@localhost:${PORTA_LOCAL}/radar`;
  if (await portaEmUso(PORTA_LOCAL)) {
    console.log(`Postgres já está no ar na porta ${PORTA_LOCAL}.`);
    return null;
  }
  const dir = path.resolve(".data/pg");
  const pg = new EmbeddedPostgres({
    databaseDir: dir, user: "postgres", password: "postgres", port: PORTA_LOCAL, persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C", "--lc-messages=C"],
    onLog: () => {},
    onError: (e) => console.error(String(e)),
  });
  if (!fs.existsSync(path.join(dir, "PG_VERSION"))) {
    console.log("Inicializando o banco local em .data/pg ...");
    await pg.initialise();
  }
  // Um encerramento abrupto (terminal fechado) deixa o postmaster.pid para trás e impede a partida.
  const pid = path.join(dir, "postmaster.pid");
  if (fs.existsSync(pid)) fs.rmSync(pid);
  await pg.start();
  const c = pg.getPgClient();
  await c.connect();
  const existe = await c.query(`SELECT 1 FROM pg_database WHERE datname = 'radar'`);
  if (!existe.rowCount) await c.query(`CREATE DATABASE radar ENCODING 'UTF8' TEMPLATE template0`);
  await c.end();

  const { migrate } = await import("./migrate");
  const a = await migrate();
  console.log(a.length ? `Migrações aplicadas: ${a.join(", ")}` : "Banco já está atualizado.");
  console.log(`Postgres local pronto na porta ${PORTA_LOCAL}.`);
  return () => pg.stop();
}

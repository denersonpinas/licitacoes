// npm run dev: sobe o banco local (se ainda não estiver no ar) e o Next.js na porta 3100, num só comando.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { subirBancoLocal } from "./banco-local";

const usaBancoLocal = !process.env.DATABASE_URL || /@(localhost|127\.0\.0\.1):5433\//.test(process.env.DATABASE_URL);

async function main() {
  const parar = usaBancoLocal ? await subirBancoLocal() : null;
  const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");
  const app = spawn(process.execPath, [nextBin, "dev", "-p", "3100"], { stdio: "inherit" });
  const sair = async (codigo = 0) => {
    app.kill();
    if (parar) await parar().catch(() => {});
    process.exit(codigo);
  };
  app.on("exit", (c) => void sair(c ?? 0));
  process.on("SIGINT", () => void sair());
  process.on("SIGTERM", () => void sair());
}

main().catch((e) => {
  console.error("Não consegui subir o banco local:", e);
  process.exit(1);
});

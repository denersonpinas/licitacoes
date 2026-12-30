// Só o banco local, sem o app: npm run db:local (útil para rodar o coletor ou jobs à parte).
import { subirBancoLocal } from "./banco-local";

subirBancoLocal()
  .then((parar) => {
    if (!parar) return;
    console.log("Ctrl+C para parar.");
    const sair = () => void parar().finally(() => process.exit(0));
    process.on("SIGINT", sair);
    process.on("SIGTERM", sair);
    setInterval(() => {}, 1 << 30);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });

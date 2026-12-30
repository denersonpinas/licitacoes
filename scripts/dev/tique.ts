// Teste local de um tique do coletor serverless: npx tsx scripts/dev/tique.ts [orcamentoMs]
import { subirBancoLocal } from "../banco-local";
const parar = await subirBancoLocal();
const { tique } = await import("../../src/coletor/tick");
const { encerrarPool } = await import("../../src/coletor/jobs");
const t0 = Date.now();
console.log("1º tique:", await tique(Number(process.argv[2] ?? 15000)), `${Math.round((Date.now() - t0) / 1000)} s`);
console.log("2º tique:", await tique(1000));
await encerrarPool();
await parar?.();

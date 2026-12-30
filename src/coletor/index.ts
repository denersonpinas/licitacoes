// Processo do coletor: agenda os jobs e executa, um por vez, tudo que chama o PNCP.
// Entre jobs agendados, consome a fila de detalhamento (itens e arquivos), por ordem de prazo.
// Uso: npm run coletor
import "dotenv/config";
import { Cron } from "croner";
import { q1 } from "../lib/db";
import * as jobs from "./jobs";

const TZ = "America/Sao_Paulo";
type Tarefa = "varredura" | "teste_contrato" | "municipios_sync";

const pendentes: Tarefa[] = [];
const agendar = (t: Tarefa) => {
  if (!pendentes.includes(t)) pendentes.push(t);
  acordar();
};
let acordar: () => void = () => {};
const dormir = (ms: number) => new Promise<void>((r) => {
  const t = setTimeout(r, ms);
  acordar = () => {
    clearTimeout(t);
    r();
  };
});

async function rodar(nome: string, fn: () => Promise<string>, avisar = false) {
  const t0 = Date.now();
  console.log(`[coletor] ${nome}: início`);
  try {
    const r = await fn();
    console.log(`[coletor] ${nome}: ${r} (${Math.round((Date.now() - t0) / 1000)} s)`);
  } catch (e) {
    console.error(`[coletor] ${nome} falhou: ${(e as Error).message}`);
    if (avisar) await jobs.avisarFalha(`o job ${nome} falhou`, (e as Error).message).catch(() => {});
  }
}

async function executar(t: Tarefa) {
  if (t === "municipios_sync") return rodar("municipios_sync", jobs.municipiosSync, true);
  if (t === "teste_contrato") return rodar("teste_contrato", jobs.testeContrato);
  // varredura → fechar encerradas → classificar
  await rodar("varredura_abertas", () => jobs.varreduraAbertas({ deveParar: () => parando }), true);
  await rodar("fechar_encerradas", jobs.fecharEncerradas);
  await rodar("classificar", jobs.classificarTudo);
}

let parando = false;
let avisouAtraso = false;

async function main() {
  await jobs.marcarInterrompidas();
  const nMun = (await q1<{ n: number }>(`SELECT count(*)::int AS n FROM municipio`))!.n;
  if (nMun === 0) agendar("municipios_sync");

  // Na partida: retoma varredura interrompida ou faz uma se a última OK tiver mais de 3 h.
  const ult = await q1<{ status: string; inicio: Date; fim: Date | null }>(
    `SELECT status, inicio, fim FROM coleta_execucao WHERE job = 'varredura_abertas' ORDER BY inicio DESC LIMIT 1`,
  );
  const ultOk = await q1<{ fim: Date }>(`SELECT max(fim) AS fim FROM coleta_execucao WHERE job = 'varredura_abertas' AND status = 'ok'`);
  if (!ult || ult.status === "interrompida" || !ultOk?.fim || Date.now() - ultOk.fim.getTime() > 3 * 3600000) agendar("varredura");

  new Cron("0 6-21/3 * * *", { timezone: TZ }, () => agendar("varredura"));
  new Cron("0 5 * * *", { timezone: TZ }, () => agendar("teste_contrato"));
  new Cron("0 2 1 * *", { timezone: TZ }, () => agendar("municipios_sync"));
  // Alertas não chamam o PNCP: rodam no horário, em paralelo ao que estiver em curso.
  new Cron("0 7 * * 1-5", { timezone: TZ }, () => void rodar("alertas_diarios", jobs.alertasDiarios, true));
  // Vigia: varredura rodando há mais de 6 h gera aviso por e-mail (uma vez por ocorrência).
  new Cron("*/10 * * * *", { timezone: TZ }, async () => {
    const r = await q1<{ inicio: Date }>(
      `SELECT inicio FROM coleta_execucao WHERE job = 'varredura_abertas' AND status = 'rodando' AND inicio < now() - interval '6 hours' LIMIT 1`,
    );
    if (r && !avisouAtraso) {
      avisouAtraso = true;
      await jobs.avisarFalha("varredura atrasada", `A varredura iniciada em ${r.inicio.toISOString()} passou de 6 horas.`);
    } else if (!r) avisouAtraso = false;
  });

  console.log(`[coletor] pronto. Pendentes: ${pendentes.join(", ") || "nenhum"}`);
  while (!parando) {
    const t = pendentes.shift();
    if (t) {
      await executar(t);
      continue;
    }
    const r = await jobs.detalharLote({ deveParar: () => parando || pendentes.length > 0 }).catch((e) => {
      console.error(`[detalhar] ${(e as Error).message}`);
      return "erro";
    });
    if (r.startsWith("0 detalhadas") || r === "erro") await dormir(60000);
  }
}

for (const s of ["SIGINT", "SIGTERM"] as const) {
  process.on(s, () => {
    if (parando) process.exit(1);
    console.log("[coletor] parando após a chamada em curso...");
    parando = true;
    acordar();
    setTimeout(() => process.exit(0), 120000).unref();
  });
}

main()
  .then(() => jobs.encerrarPool())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });

// Coletor em "tiques" curtos, para hospedagem serverless (Vercel): cada chamada trabalha por um tempo limitado
// e para, deixando o progresso gravado. A próxima chamada continua de onde parou.
// No VPS (npm run coletor) o laço contínuo de index.ts continua valendo; este módulo não é usado lá.
import { q, q1 } from "../lib/db";
import * as jobs from "./jobs";

// Trava por prazo (lease) numa linha de "parametro": funciona atrás de pooler de conexões, ao contrário de advisory lock.
// Se a função for encerrada no meio, a trava expira sozinha em 6 minutos.
async function pegarTrava(): Promise<boolean> {
  const r = await q1(
    `INSERT INTO parametro (chave, valor) VALUES ('coletor_trava', jsonb_build_object('ate', now() + interval '6 minutes'))
     ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor, atualizado_em = now()
       WHERE (parametro.valor->>'ate')::timestamptz < now()
     RETURNING 1`,
  );
  return !!r;
}
const soltarTrava = () => q(`DELETE FROM parametro WHERE chave = 'coletor_trava'`);

export type TarefaAvulsa = "alertas_diarios" | "teste_contrato" | "municipios_sync";

/** Executa uma rodada do coletor por até `orcamentoMs` (novas chamadas ao PNCP não começam depois disso). */
export async function tique(orcamentoMs: number, avulsa?: TarefaAvulsa): Promise<string> {
  // Alertas não chamam o PNCP: rodam no horário mesmo com um tique em andamento.
  if (avulsa === "alertas_diarios") return jobs.alertasDiarios();
  if (!(await pegarTrava())) return "outro tique em andamento";
  try {
    return await rodada(Date.now() + orcamentoMs, avulsa);
  } finally {
    await soltarTrava();
  }
}

async function rodada(limite: number, avulsa?: TarefaAvulsa): Promise<string> {
  const deveParar = () => Date.now() > limite;
  // Uma função encerrada pela plataforma deixa a execução como "rodando": vira "interrompida" e é retomada.
  await q(`UPDATE coleta_execucao SET status = 'interrompida', fim = coalesce(fim, now())
            WHERE status = 'rodando' AND inicio < now() - interval '6 minutes'`);

  if (avulsa === "teste_contrato") return jobs.testeContrato();
  const nMun = (await q1<{ n: number }>(`SELECT count(*)::int AS n FROM municipio`))!.n;
  if (avulsa === "municipios_sync" || nMun === 0) return `municipios_sync: ${await jobs.municipiosSync()}`;

  // Varredura: continua a interrompida ou começa outra se a última completa tiver mais de 3 h.
  const ult = await q1<{ status: string; inicio: Date }>(
    `SELECT status, inicio FROM coleta_execucao WHERE job = 'varredura_abertas' ORDER BY inicio DESC LIMIT 1`,
  );
  const ultOk = await q1<{ fim: Date | null }>(`SELECT max(fim) AS fim FROM coleta_execucao WHERE job = 'varredura_abertas' AND status = 'ok'`);
  const retomar = ult?.status === "interrompida" && Date.now() - ult.inicio.getTime() < 6 * 3600000;
  const vencida = !ultOk?.fim || Date.now() - ultOk.fim.getTime() > 3 * 3600000;
  if (retomar || vencida) {
    const r = await jobs.varreduraAbertas({ deveParar });
    if (r === "interrompida") return "varredura: continua no próximo tique";
    const f = await jobs.fecharEncerradas();
    const cl = await jobs.classificarTudo();
    return `varredura: ${r} · ${f} · ${cl}`;
  }

  // Entre varreduras: itens e arquivos, por ordem de prazo.
  return `detalhamento: ${await jobs.detalharLote({ deveParar })}`;
}

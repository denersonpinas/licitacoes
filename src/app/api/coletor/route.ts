// Chamado pelos agendamentos da Vercel (vercel.json → schedules). Protegido por CRON_SECRET.
// GET /api/coletor            → um tique do coletor (varredura, detalhamento...)
// GET /api/coletor?job=<nome> → tarefa avulsa: alertas_diarios, teste_contrato ou municipios_sync
import { tique, type TarefaAvulsa } from "@/coletor/tick";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const AVULSAS: TarefaAvulsa[] = ["alertas_diarios", "teste_contrato", "municipios_sync"];
// Novas chamadas ao PNCP só começam nos primeiros 110 s; o resto do limite de 300 s é folga para a última chamada terminar.
const ORCAMENTO_MS = Number(process.env.COLETOR_ORCAMENTO_MS ?? 110000);

export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || req.headers.get("authorization") !== `Bearer ${segredo}`) {
    return new Response("Não autorizado", { status: 401 });
  }
  const job = new URL(req.url).searchParams.get("job") as TarefaAvulsa | null;
  if (job && !AVULSAS.includes(job)) return new Response("Job desconhecido", { status: 400 });
  const t0 = Date.now();
  try {
    const r = await tique(ORCAMENTO_MS, job ?? undefined);
    console.log(`[coletor] ${r} (${Math.round((Date.now() - t0) / 1000)} s)`);
    return Response.json({ ok: true, resultado: r });
  } catch (e) {
    console.error(`[coletor] falhou: ${(e as Error).message}`);
    return Response.json({ ok: false, erro: (e as Error).message }, { status: 500 });
  }
}

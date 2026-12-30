// Busca global: número de controle PNCP abre o detalhe; nome de município filtra pelo município; o resto busca no objeto.
import { redirect } from "next/navigation";
import { q, q1 } from "@/lib/db";
import { usuarioAtual } from "@/lib/auth";

export async function GET(req: Request) {
  await usuarioAtual();
  const termo = (new URL(req.url).searchParams.get("q") ?? "").trim();
  if (!termo) redirect("/licitacoes");
  const ctrl = termo.match(/\d{14}-\d+-\d+\/\d{4}/);
  if (ctrl) {
    const l = await q1<{ id: number }>(`SELECT id FROM licitacao WHERE numero_controle = $1`, [ctrl[0]]);
    if (l) redirect(`/licitacoes/${l.id}`);
  }
  const muns = await q<{ ibge: number }>(`SELECT ibge FROM municipio WHERE f_norm(nome) = f_norm($1)`, [termo]);
  if (muns.length === 1) redirect(`/licitacoes?mun=${muns[0].ibge}`);
  redirect(`/licitacoes?q=${encodeURIComponent(termo)}&raio=500`);
}

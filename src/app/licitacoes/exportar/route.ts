// Exporta a lista filtrada em CSV (separador ";" e BOM, para abrir direto no Excel em português).
import { usuarioAtual } from "@/lib/auth";
import { listarLicitacoes } from "@/lib/consultas";
import { lerFiltros } from "@/lib/filtros";
import { getParams } from "@/lib/params";
import { nomeStatus } from "@/lib/format";
import { linkPncp, MODALIDADES } from "@/coletor/pncp";

const cel = (v: unknown) => {
  const s = v == null ? "" : v instanceof Date ? v.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const dec = (n: number | null) => (n == null ? "" : n.toFixed(2).replace(".", ","));

export async function GET(req: Request) {
  await usuarioAtual();
  const par = await getParams();
  const f = lerFiltros(new URL(req.url).searchParams, par.raio_padrao_km);
  const rows = await listarLicitacoes(f, { limite: 10000, offset: 0 });
  const cab = ["Encerramento", "Município", "Distância estrada (km)", "População", "Objeto", "Categorias", "Modalidade", "Registro de preços", "Valor estimado (R$)", "Frete ida e volta (R$)", "Triagem", "Responsável", "Nº controle PNCP", "Link PNCP"];
  const linhas = rows.map((l) =>
    [
      l.data_encerramento, l.municipio, l.distancia_estrada_km, l.populacao, l.objeto, l.categorias.join(", "),
      MODALIDADES[l.modalidade_id] ?? l.modalidade_nome, l.srp ? "Sim" : "Não", dec(l.valor_estimado),
      l.distancia_estrada_km != null ? dec(l.distancia_estrada_km * 2 * par.frete_por_km) : "", nomeStatus(l.status), l.responsavel ?? "",
      l.numero_controle, linkPncp(l.numero_controle),
    ].map(cel).join(";"),
  );
  const hoje = new Date().toISOString().slice(0, 10);
  return new Response("﻿" + [cab.join(";"), ...linhas].join("\r\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="licitacoes-${hoje}.csv"` },
  });
}

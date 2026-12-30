import { usuarioAtual } from "@/lib/auth";
import { q } from "@/lib/db";
import { nomeStatus } from "@/lib/format";
import { linkPncp } from "@/coletor/pncp";

const cel = (v: unknown) => {
  const s = v == null ? "" : v instanceof Date ? v.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const dec = (n: number | null) => (n == null ? "" : n.toFixed(2).replace(".", ","));

export async function GET() {
  await usuarioAtual();
  const rows = await q<{ data_encerramento: Date | null; municipio: string; objeto: string; valor_estimado: number | null; valor_proposta: number | null; status: string; responsavel: string | null; notas: string | null; motivo_descarte: string | null; numero_controle: string }>(
    `SELECT l.data_encerramento, m.nome AS municipio, l.objeto, l.valor_estimado, t.valor_proposta, t.status, u.nome AS responsavel,
            t.notas, t.motivo_descarte, l.numero_controle
       FROM triagem t JOIN licitacao l ON l.id = t.licitacao_id JOIN municipio m ON m.ibge = l.ibge LEFT JOIN usuario u ON u.id = t.responsavel_id
      WHERE t.status <> 'nova' ORDER BY t.status, l.data_encerramento`,
  );
  const cab = ["Encerramento", "Município", "Objeto", "Valor estimado (R$)", "Valor da proposta (R$)", "Status", "Responsável", "Notas", "Motivo do descarte", "Nº controle PNCP", "Link PNCP"];
  const linhas = rows.map((r) =>
    [r.data_encerramento, r.municipio, r.objeto, dec(r.valor_estimado), dec(r.valor_proposta), nomeStatus(r.status), r.responsavel, r.notas, r.motivo_descarte, r.numero_controle, linkPncp(r.numero_controle)]
      .map(cel)
      .join(";"),
  );
  return new Response("﻿" + [cab.join(";"), ...linhas].join("\r\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="oportunidades-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}

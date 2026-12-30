import Link from "next/link";
import { Card, Head } from "@/components/ui";
import { q, q1 } from "@/lib/db";
import { getParams } from "@/lib/params";
import { filaDetalhamento } from "@/coletor/jobs";
import { MODALIDADES } from "@/coletor/pncp";
import { dataHora, duracao, haQuanto, km, numero, pessoas } from "@/lib/format";

export const metadata = { title: "Coleta e cobertura" };

const JOBS: [string, string][] = [
  ["varredura_abertas", "A cada 3 h, das 6h às 21h"],
  ["detalhar_licitacao", "Contínuo, entre varreduras"],
  ["classificar", "Após cada varredura e cada detalhe"],
  ["fechar_encerradas", "Após cada varredura"],
  ["alertas_diarios", "7h, dias úteis"],
  ["teste_contrato", "Diário, 5h"],
  ["municipios_sync", "Mensal (dia 1, 2h)"],
];

type Exec = { job: string; inicio: Date; fim: Date | null; status: string; novos: number; alterados: number; erros: number; mensagem: string | null; modalidade: number | null; pagina: number | null; total_paginas: number | null };

function Estado({ e }: { e?: Exec }) {
  if (!e) return <span className="tag">Nunca rodou</span>;
  if (e.status === "ok") return <span className="tag info">OK</span>;
  if (e.status === "rodando") return <span className="tag info">Rodando</span>;
  if (e.status === "interrompida") return <span className="tag warn">Interrompida</span>;
  return <span className="tag urgent" title={e.mensagem ?? undefined}>! Erro</span>;
}

export default async function Coleta() {
  const par = await getParams();
  const ult = await q<Exec>(
    `SELECT DISTINCT ON (job) job, inicio, fim, status, novos, alterados, erros, mensagem, modalidade, pagina, total_paginas
       FROM coleta_execucao ORDER BY job, inicio DESC`,
  );
  const porJob = new Map(ult.map((e) => [e.job, e]));
  const fila = await filaDetalhamento();
  const varr = porJob.get("varredura_abertas");
  const recentes = await q<Exec>(`SELECT job, inicio, fim, status, novos, alterados, erros, mensagem, modalidade, pagina, total_paginas FROM coleta_execucao ORDER BY inicio DESC LIMIT 12`);
  const totais = (await q1<{ abertas: number; detalhadas: number; total: number }>(
    `SELECT count(*) FILTER (WHERE NOT encerrada AND (data_encerramento IS NULL OR data_encerramento >= now()))::int AS abertas,
            count(*) FILTER (WHERE detalhado_em IS NOT NULL AND NOT encerrada)::int AS detalhadas, count(*)::int AS total FROM licitacao`,
  ))!;
  const cobertura = await q<{ ibge: number; nome: string; distancia_estrada_km: number | null; populacao: number | null; n90: number; abertas: number }>(
    `SELECT m.ibge, m.nome, m.distancia_estrada_km, m.populacao,
            count(l.id) FILTER (WHERE l.data_publicacao > now() - interval '90 days')::int AS n90,
            count(l.id) FILTER (WHERE NOT l.encerrada AND (l.data_encerramento IS NULL OR l.data_encerramento >= now()))::int AS abertas
       FROM municipio m LEFT JOIN licitacao l ON l.ibge = m.ibge
      WHERE m.distancia_reta_km <= $1
      GROUP BY m.ibge ORDER BY n90 ASC, m.populacao DESC NULLS LAST`,
    [par.raio_padrao_km],
  );
  const semPub = cobertura.filter((c) => c.n90 === 0);
  const problema = semPub.filter((c) => (c.populacao ?? 0) > 20000).length;

  return (
    <>
      <Head title="Coleta e cobertura" sub="Os dados estão atualizados? Quais municípios não aparecem?" />
      <div className="main-side">
        <Card flush title="Estado dos jobs">
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>Job</th>
                  <th>Quando roda</th>
                  <th>Última execução</th>
                  <th className="num">Duração</th>
                  <th className="num">Novos</th>
                  <th className="num">Alterados</th>
                  <th className="num">Erros</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {JOBS.map(([j, quando]) => {
                  const e = porJob.get(j);
                  return (
                    <tr key={j}>
                      <td>
                        <span className="mono">{j}</span>
                      </td>
                      <td className="small muted">{quando}</td>
                      <td title={e?.mensagem ?? undefined}>
                        {e ? dataHora(e.inicio) : "—"}
                        {e?.mensagem && <div className="small muted" style={{ maxWidth: 260 }}>{e.mensagem.replace(/ciclo:\S+\s?/, "")}</div>}
                      </td>
                      <td className="num">{e ? (e.fim ? duracao(e.fim.getTime() - e.inicio.getTime()) : "em curso") : "—"}</td>
                      <td className="num">{e ? numero(e.novos) : "—"}</td>
                      <td className="num">{e ? numero(e.alterados) : "—"}</td>
                      <td className="num">{e ? numero(e.erros) : "—"}</td>
                      <td>
                        <Estado e={e} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
        <div className="col">
          <Card title="Fila de detalhamento">
            <div style={{ fontSize: 26, fontWeight: 600, lineHeight: "32px" }}>{numero(fila)}</div>
            <p>licitações aguardando itens e arquivos</p>
            <p className="small muted">
              Só dentro do raio de detalhamento ({par.raio_detalhamento_km} km). Prioridade: prazo mais próximo, depois menor distância. Cerca de {Math.max(1, Math.round((fila * 7) / 60))} min no ritmo atual.
            </p>
            {varr?.status === "rodando" && (
              <p className="small muted" style={{ marginTop: 8 }}>
                Varredura em andamento: {varr.modalidade != null ? MODALIDADES[varr.modalidade] ?? `modalidade ${varr.modalidade}` : ""}, página {varr.pagina ?? "?"}
                {varr.total_paginas ? ` de ${varr.total_paginas}` : ""}.
              </p>
            )}
          </Card>
          <Card title="Base">
            <p className="small">
              {numero(totais.abertas)} licitações municipais abertas na base, {numero(totais.detalhadas)} com itens. {numero(totais.total)} no histórico.
            </p>
            <p className="small muted" style={{ marginTop: 8 }}>
              Última varredura completa: {varr?.status === "ok" && varr.fim ? haQuanto(varr.fim) : "nenhuma ainda"}.
            </p>
          </Card>
        </div>
      </div>

      <Card
        flush
        title={`Cobertura no raio de ${par.raio_padrao_km} km · publicações no PNCP em 90 dias (menor primeiro)`}
        extra={<span className="small muted">{cobertura.length} municípios · {semPub.length} sem publicação · {problema} a verificar</span>}
      >
        <div className="notice small" style={{ margin: "0 12px 8px" }}>
          A contagem usa o que o coletor já viu. Nos primeiros dias ela só inclui licitações abertas; o histórico de 90 dias se completa com o tempo.
        </div>
        <div className="scroll-y" style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Município</th>
                <th className="num">Distância</th>
                <th className="num">População</th>
                <th className="num">Publicadas 90 d</th>
                <th className="num">Abertas agora</th>
                <th>Diagnóstico</th>
              </tr>
            </thead>
            <tbody>
              {cobertura.map((c) => (
                <tr key={c.ibge}>
                  <td>
                    <Link className="link" href={`/licitacoes?mun=${c.ibge}`}>
                      {c.nome}
                    </Link>
                  </td>
                  <td className="num">{km(c.distancia_estrada_km)}</td>
                  <td className="num">{pessoas(c.populacao)}</td>
                  <td className="num">{c.n90}</td>
                  <td className="num">{c.abertas}</td>
                  <td>
                    {c.n90 > 0 ? (
                      "—"
                    ) : (c.populacao ?? 0) > 20000 ? (
                      <span className="tag warn">! Verificar: obrigado e sem publicação</span>
                    ) : (
                      <span className="tag">Obrigado a partir de abril/2027</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card flush title="Últimas execuções">
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Job</th>
                <th>Início</th>
                <th className="num">Duração</th>
                <th>Estado</th>
                <th>Resultado</th>
              </tr>
            </thead>
            <tbody>
              {recentes.map((e, i) => (
                <tr key={i}>
                  <td>
                    <span className="mono">{e.job}</span>
                  </td>
                  <td>{dataHora(e.inicio)}</td>
                  <td className="num">{e.fim ? duracao(e.fim.getTime() - e.inicio.getTime()) : "em curso"}</td>
                  <td>
                    <Estado e={e} />
                  </td>
                  <td className="small">{(e.mensagem ?? "").replace(/ciclo:\S+\s?/, "") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

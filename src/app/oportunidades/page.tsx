import Link from "next/link";
import { Card, Head, Kpi, Municipio, Prazo } from "@/components/ui";
import { Quadro, type Cartao } from "@/components/cliente";
import { q, q1 } from "@/lib/db";
import { dataCurta, moedaCurta, nomeStatus } from "@/lib/format";

export const metadata = { title: "Oportunidades" };

const LANES = [
  { id: "interessante", nome: "Interessante" },
  { id: "em_analise", nome: "Em análise" },
  { id: "proposta_enviada", nome: "Proposta enviada" },
  { id: "ganha", nome: "Ganha" },
  { id: "perdida", nome: "Perdida" },
];

type Op = {
  id: number; objeto: string; status: string; valor_estimado: number | null; valor_proposta: number | null; data_encerramento: Date | null;
  encerrada: boolean; municipio: string; distancia_estrada_km: number | null; populacao: number | null; responsavel: string | null; atualizado_em: Date;
};

export default async function Oportunidades({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const tabela = sp.visao === "tabela";
  const ops = await q<Op>(
    `SELECT l.id, l.objeto, t.status, l.valor_estimado, t.valor_proposta, l.data_encerramento,
            (l.encerrada OR l.data_encerramento < now()) AS encerrada, m.nome AS municipio, m.distancia_estrada_km, m.populacao,
            u.nome AS responsavel, t.atualizado_em
       FROM triagem t JOIN licitacao l ON l.id = t.licitacao_id JOIN municipio m ON m.ibge = l.ibge
       LEFT JOIN usuario u ON u.id = t.responsavel_id
      WHERE t.status IN ('interessante', 'em_analise', 'proposta_enviada')
         OR (t.status IN ('ganha', 'perdida') AND t.atualizado_em > now() - interval '90 days')
      ORDER BY l.data_encerramento ASC NULLS LAST`,
  );
  const k = await q1<{ ganhas: number; perdidas: number; valor: number | null }>(
    `SELECT count(*) FILTER (WHERE t.status = 'ganha')::int AS ganhas, count(*) FILTER (WHERE t.status = 'perdida')::int AS perdidas,
            sum(coalesce(t.valor_proposta, l.valor_estimado)) FILTER (WHERE t.status = 'ganha') AS valor
       FROM triagem t JOIN licitacao l ON l.id = t.licitacao_id WHERE t.atualizado_em > now() - interval '90 days'`,
  );
  const taxa = k && k.ganhas + k.perdidas > 0 ? `${Math.round((100 * k.ganhas) / (k.ganhas + k.perdidas))}%` : "—";

  const cartoes: Cartao[] = ops.map((l) => ({
    id: l.id,
    status: l.status,
    conteudo: (
      <>
        <div>{l.encerrada ? <span className="small muted">{l.data_encerramento ? `encerrada em ${dataCurta(l.data_encerramento)}` : "encerrada"}</span> : <Prazo data={l.data_encerramento} />}</div>
        <Municipio nome={l.municipio} estradaKm={l.distancia_estrada_km} populacao={l.populacao} />
        <Link className="link-ink obj small" href={`/licitacoes/${l.id}`} title={l.objeto}>
          {l.objeto}
        </Link>
        <div className="head small">
          <b>{l.valor_proposta ? `Proposta ${moedaCurta(l.valor_proposta)}` : moedaCurta(l.valor_estimado)}</b>
          <span className="tag">{l.responsavel ?? "sem resp."}</span>
        </div>
      </>
    ),
  }));

  return (
    <>
      <Head title="Oportunidades" sub="Em que pé estão as licitações que escolhemos?">
        <Link className={`btn${!tabela ? " on" : ""}`} href="/oportunidades" aria-pressed={!tabela}>
          Quadro
        </Link>
        <Link className={`btn${tabela ? " on" : ""}`} href="/oportunidades?visao=tabela" aria-pressed={tabela}>
          Tabela
        </Link>
        <a className="btn" href="/oportunidades/exportar">
          Exportar CSV
        </a>
      </Head>
      <div className="kpis" style={{ maxWidth: 560 }}>
        <Kpi rotulo="Taxa de vitória · 90 dias" valor={taxa} nota="ganhas ÷ (ganhas + perdidas)" />
        <Kpi rotulo="Valor ganho · 90 dias" valor={k?.valor ? moedaCurta(k.valor) : "—"} nota="pelo valor da proposta, ou o estimado" />
      </div>
      {!ops.length && (
        <div className="notice info">
          Nenhuma oportunidade ainda. Na <Link href="/licitacoes">lista de licitações</Link>, mude a triagem de uma licitação para “Interessante” e ela aparece aqui.
        </div>
      )}
      {tabela ? (
        <Card flush>
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>Encerra</th>
                  <th>Município</th>
                  <th>Objeto</th>
                  <th className="num">Valor</th>
                  <th>Status</th>
                  <th>Responsável</th>
                </tr>
              </thead>
              <tbody>
                {ops.map((l) => (
                  <tr key={l.id}>
                    <td>{l.encerrada ? <span className="small muted">encerrada</span> : <Prazo data={l.data_encerramento} />}</td>
                    <td>
                      <Municipio nome={l.municipio} estradaKm={l.distancia_estrada_km} populacao={l.populacao} />
                    </td>
                    <td>
                      <Link className="link-ink obj" href={`/licitacoes/${l.id}`} title={l.objeto}>
                        {l.objeto}
                      </Link>
                    </td>
                    <td className="num">{moedaCurta(l.valor_estimado)}</td>
                    <td>{nomeStatus(l.status)}</td>
                    <td>{l.responsavel ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Quadro lanes={LANES} cartoes={cartoes} />
      )}
    </>
  );
}

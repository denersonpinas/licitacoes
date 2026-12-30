import Link from "next/link";
import { Card, Head, Kpi, Prazo } from "@/components/ui";
import { TabelaLicitacoes } from "@/components/tabela";
import { usuarioAtual } from "@/lib/auth";
import { q } from "@/lib/db";
import { listarLicitacoes, totaisLicitacoes } from "@/lib/consultas";
import { lerFiltros, paraQuery, whereFiltros } from "@/lib/filtros";
import { getParams } from "@/lib/params";
import { dataCurta, moedaCurta, nomeStatus, numero } from "@/lib/format";

export const metadata = { title: "Painel" };

const CORES = ["var(--scale-4)", "var(--scale-3)", "var(--scale-2)", "var(--scale-1)"];

async function GraficoDiario({ raio }: { raio: number }) {
  // Publicadas por dia nos últimos 30 dias, no raio, pelas 3 categorias ativas mais frequentes + demais.
  const rows = await q<{ dia: string; cat: string | null; n: number }>(
    `SELECT to_char(l.data_publicacao AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD') AS dia, c.nome AS cat, count(DISTINCT l.id)::int AS n
       FROM licitacao l JOIN municipio m ON m.ibge = l.ibge
       LEFT JOIN licitacao_categoria lc ON lc.licitacao_id = l.id
       LEFT JOIN categoria c ON c.id = lc.categoria_id AND c.ativa
      WHERE l.data_publicacao >= now() - interval '30 days' AND m.distancia_reta_km <= $1
      GROUP BY 1, 2`,
    [raio],
  );
  const porCat = new Map<string, number>();
  rows.forEach((r) => r.cat && porCat.set(r.cat, (porCat.get(r.cat) ?? 0) + r.n));
  const top = [...porCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => c);
  const series = [...top, "Sem categoria ou outras"];
  const dias: string[] = [];
  for (let i = 29; i >= 0; i--) dias.push(new Date(Date.now() - i * 86400000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }));
  const mat = dias.map((d) => series.map((s, j) => rows.filter((r) => r.dia === d && (j < top.length ? r.cat === s : !r.cat || !top.includes(r.cat))).reduce((a, r) => a + r.n, 0)));
  const max = Math.max(1, ...mat.map((v) => v.reduce((a, b) => a + b, 0)));
  if (!rows.length) return <p className="muted small">Sem publicações coletadas nos últimos 30 dias.</p>;
  return (
    <div className="col">
      <div className="legend">
        {series.map((s, i) => (
          <span key={s}>
            <i style={{ background: CORES[i], border: i === 3 ? "1px solid var(--line-strong)" : undefined }} />
            {s}
          </span>
        ))}
      </div>
      <div className="bars" role="img" aria-label="Licitações publicadas por dia nos últimos 30 dias, por categoria">
        {mat.map((v, i) => (
          <div key={dias[i]} title={`${dias[i].split("-").reverse().slice(0, 2).join("/")}: ${series.map((s, j) => `${v[j]} ${s.toLowerCase()}`).join(", ")}`}>
            {v.map((n, j) => (
              <span key={j} style={{ height: `${(n / max) * 108}px`, background: CORES[j], borderTop: n ? "1px solid var(--surface)" : undefined }} />
            ))}
          </div>
        ))}
      </div>
      <div className="head small muted">
        <span>{dias[0].split("-").reverse().slice(0, 2).join("/")}</span>
        <span>Por data de publicação no PNCP</span>
        <span>{dias[29].split("-").reverse().slice(0, 2).join("/")}</span>
      </div>
    </div>
  );
}

export default async function Painel() {
  const u = await usuarioAtual();
  const par = await getParams();
  const base = lerFiltros({}, par.raio_padrao_km);
  const ativas = { ...base, cat: "ativas" };
  const link = (extra: Partial<typeof base>) => `/licitacoes?${paraQuery({ ...ativas, ...extra }, par.raio_padrao_km)}`;

  const [abertas, novas, sete, urgentes, emAnalise, filtros, minhas] = await Promise.all([
    totaisLicitacoes(ativas),
    totaisLicitacoes({ ...ativas, novas: true }),
    totaisLicitacoes({ ...ativas, enc: "7" }),
    listarLicitacoes({ ...ativas, enc: "3" }, { limite: 8, offset: 0 }),
    q<{ n: number }>(`SELECT count(*)::int AS n FROM triagem WHERE status = 'em_analise'`),
    q<{ id: number; nome: string; query: string }>(`SELECT id, nome, query FROM filtro_salvo WHERE usuario_id = $1 ORDER BY id`, [u.id]),
    q<{ id: number; objeto: string; municipio: string; status: string; valor_estimado: number | null; data_encerramento: Date | null }>(
      `SELECT l.id, l.objeto, m.nome AS municipio, t.status, l.valor_estimado, l.data_encerramento
         FROM triagem t JOIN licitacao l ON l.id = t.licitacao_id JOIN municipio m ON m.ibge = l.ibge
        WHERE t.responsavel_id = $1 AND t.status IN ('interessante', 'em_analise', 'proposta_enviada')
        ORDER BY l.data_encerramento ASC NULLS LAST LIMIT 6`,
      [u.id],
    ),
  ]);
  const total3 = await totaisLicitacoes({ ...ativas, enc: "3" });

  // Novas desde ontem em cada filtro salvo, com os municípios.
  const porFiltro = await Promise.all(
    filtros.map(async (f) => {
      const fil = { ...lerFiltros(new URLSearchParams(f.query), par.raio_padrao_km), novas: true, pag: 1 };
      const w = whereFiltros(fil);
      const r = await q<{ n: number; muns: string[] }>(
        `SELECT count(*)::int AS n, (array_agg(DISTINCT m.nome))[1:3] AS muns
           FROM licitacao l JOIN municipio m ON m.ibge = l.ibge LEFT JOIN triagem t ON t.licitacao_id = l.id WHERE ${w.sql}`,
        w.params,
      );
      return { ...f, n: r[0]?.n ?? 0, muns: r[0]?.muns ?? [], href: `/licitacoes?${paraQuery(fil, par.raio_padrao_km)}` };
    }),
  );

  const hoje = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }).format(new Date());
  return (
    <>
      <Head title={`Hoje, ${hoje}`} sub={`Raio de ${par.raio_padrao_km} km a partir de ${par.origem.nome} · categorias ativas`} />
      <div className="kpis">
        <Kpi rotulo="Abertas agora" valor={numero(abertas.n)} nota={`${numero(abertas.municipios)} municípios`} href={link({})} />
        <Kpi rotulo="Novas desde ontem" valor={numero(novas.n)} href={link({ novas: true })} />
        <Kpi rotulo="Encerram em 7 dias" valor={numero(sete.n)} href={link({ enc: "7" })} />
        <Kpi
          rotulo="Valor estimado das abertas"
          valor={abertas.valor ? moedaCurta(abertas.valor) : "—"}
          nota={abertas.sem_valor ? `+ ${numero(abertas.sem_valor)} sem valor informado` : undefined}
          href={link({})}
        />
        <Kpi rotulo="Em análise pela equipe" valor={numero(emAnalise[0]?.n ?? 0)} href="/oportunidades" />
      </div>
      <div className="main-side">
        <div className="col">
          <Card flush title="Encerram nos próximos 3 dias" extra={total3.n > urgentes.length ? <Link className="link small" href={link({ enc: "3" })}>Ver todas ({numero(total3.n)})</Link> : undefined}>
            {urgentes.length ? (
              <TabelaLicitacoes rows={urgentes} compacto volta={paraQuery({ ...ativas, enc: "3" }, par.raio_padrao_km)} />
            ) : (
              <div className="vazio">Nada das categorias ativas encerra nos próximos 3 dias.</div>
            )}
          </Card>
          <Card title="Publicadas por dia nos últimos 30 dias">
            <GraficoDiario raio={par.raio_padrao_km} />
          </Card>
        </div>
        <div className="col">
          <Card title="Novas que batem nos seus filtros" extra={<span className="small muted">desde ontem</span>}>
            {porFiltro.length ? (
              porFiltro.map((f) => (
                <div key={f.id} style={{ marginBottom: 8 }}>
                  <div className="head">
                    <Link className="link" href={f.href}>
                      {f.nome}
                    </Link>
                    <b>{f.n}</b>
                  </div>
                  <div className="small muted">{f.n ? f.muns.join(", ") : "Nenhuma nova"}</div>
                </div>
              ))
            ) : (
              <p className="small muted">
                Você ainda não tem filtros salvos. Monte um na <Link href="/licitacoes">lista</Link> e use “Salvar filtro”.
              </p>
            )}
          </Card>
          <Card title="Minhas oportunidades">
            {minhas.length ? (
              minhas.map((l) => (
                <div key={l.id} className="row" style={{ flexWrap: "nowrap", marginBottom: 8, alignItems: "flex-start" }}>
                  <Prazo data={l.data_encerramento} />
                  <div style={{ minWidth: 0 }}>
                    <Link className="link" href={`/licitacoes/${l.id}`}>
                      {l.municipio}
                    </Link>
                    <div className="small muted obj" title={l.objeto}>
                      {nomeStatus(l.status)} · {moedaCurta(l.valor_estimado)} · {l.objeto}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <p className="small muted">Nenhuma oportunidade com você como responsável. Ao mudar a triagem de uma licitação, você vira o responsável.</p>
            )}
          </Card>
        </div>
      </div>
      <p className="small muted">Atualizado em {dataCurta(new Date())} às {new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })}.</p>
    </>
  );
}

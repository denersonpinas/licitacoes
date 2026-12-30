import Link from "next/link";
import { Card, Head, Municipio, Prazo, Valor } from "@/components/ui";
import { usuarioAtual } from "@/lib/auth";
import { q } from "@/lib/db";
import { categorias, listarLicitacoes, type LinhaLicitacao } from "@/lib/consultas";
import { lerFiltros, resumoFiltros, whereFiltros } from "@/lib/filtros";
import { getParams } from "@/lib/params";
import { dataHora } from "@/lib/format";
import { alternarAlerta, excluirFiltro, renomearFiltro } from "../acoes";

export const metadata = { title: "Alertas e filtros salvos" };

export default async function Alertas({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const u = await usuarioAtual();
  const par = await getParams();
  const cats = await categorias();
  const nomeCat = (c: string) => (c === "ativas" ? "Categorias ativas" : cats.find((x) => String(x.id) === c)?.nome ?? "Categoria removida");
  const filtros = await q<{ id: number; nome: string; query: string; alerta: boolean }>(
    `SELECT id, nome, query, alerta FROM filtro_salvo WHERE usuario_id = $1 ORDER BY id`,
    [u.id],
  );
  const linhas = await Promise.all(
    filtros.map(async (f) => {
      const fil = lerFiltros(new URLSearchParams(f.query), par.raio_padrao_km);
      fil.pag = 1;
      const w = whereFiltros(fil);
      const n = (await q<{ n: number }>(
        `SELECT count(*)::int AS n FROM licitacao l JOIN municipio m ON m.ibge = l.ibge LEFT JOIN triagem t ON t.licitacao_id = l.id
          WHERE ${w.sql} AND l.primeira_vez > now() - interval '7 days'`,
        w.params,
      ))[0].n;
      return { ...f, fil, n, resumo: resumoFiltros(fil, nomeCat) };
    }),
  );

  // Prévia do próximo e-mail: novas desde o último envio, ainda não enviadas, nos filtros com alerta.
  const ultimo = (await q<{ d: Date }>(`SELECT coalesce(max(enviado_em), now() - interval '1 day') AS d FROM alerta_envio WHERE usuario_id = $1 AND status IN ('enviado', 'sem novidades')`, [u.id]))[0].d;
  const vistos = new Set<number>();
  const previa: LinhaLicitacao[] = [];
  for (const f of linhas.filter((x) => x.alerta)) {
    const r = await listarLicitacoes(f.fil, {
      limite: 50,
      offset: 0,
      extraWhere: `l.primeira_vez > $X1 AND NOT EXISTS (SELECT 1 FROM alerta_enviada ae WHERE ae.usuario_id = $X2 AND ae.licitacao_id = l.id)`,
      extraParams: [ultimo, u.id],
    });
    for (const l of r) if (!vistos.has(l.id)) (vistos.add(l.id), previa.push(l));
  }
  const envios = await q<{ enviado_em: Date; quantidade: number; status: string; erro: string | null }>(
    `SELECT enviado_em, quantidade, status, erro FROM alerta_envio WHERE usuario_id = $1 ORDER BY enviado_em DESC LIMIT 10`,
    [u.id],
  );
  const editando = sp.renomear ? Number(sp.renomear) : null;

  return (
    <>
      <Head title="Alertas e filtros salvos" sub={`E-mail diário às 7h, em dias úteis, para ${u.email}`}>
        <Link className="btn primary" href="/licitacoes">
          Novo filtro a partir da lista
        </Link>
      </Head>
      <Card flush>
        {linhas.length ? (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Filtros</th>
                  <th>Alerta diário</th>
                  <th className="num">Novas em 7 dias</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((f) => (
                  <tr key={f.id}>
                    <td>
                      {editando === f.id ? (
                        <form action={renomearFiltro} className="inline-form">
                          <input type="hidden" name="id" value={f.id} />
                          <input className="field" name="nome" defaultValue={f.nome} aria-label="Novo nome" autoFocus required />
                          <button className="btn" type="submit">
                            Salvar
                          </button>
                        </form>
                      ) : (
                        <b>{f.nome}</b>
                      )}
                    </td>
                    <td>{f.resumo}</td>
                    <td>
                      <form action={alternarAlerta}>
                        <input type="hidden" name="id" value={f.id} />
                        <button className="btn ghost" type="submit" aria-pressed={f.alerta} title={f.alerta ? "Desligar alerta" : "Ligar alerta"}>
                          <input type="checkbox" checked={f.alerta} readOnly tabIndex={-1} aria-hidden />
                          {f.alerta ? "Ligado" : "Desligado"}
                        </button>
                      </form>
                    </td>
                    <td className="num">{f.n}</td>
                    <td>
                      <div className="row" style={{ flexWrap: "nowrap" }}>
                        <Link className="btn" href={`/licitacoes?${f.query}`}>
                          Abrir lista
                        </Link>
                        <Link className="btn ghost" href={`/alertas?renomear=${f.id}`}>
                          Renomear
                        </Link>
                        <form action={excluirFiltro}>
                          <input type="hidden" name="id" value={f.id} />
                          <button className="btn ghost" type="submit">
                            Excluir
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="vazio">
            <b>Nenhum filtro salvo.</b> Na <Link href="/licitacoes">lista de licitações</Link>, ajuste os filtros e use “Salvar filtro”. A URL da lista vira o filtro.
          </div>
        )}
      </Card>
      <div className="main-side">
        <Card title="Prévia do próximo e-mail">
          <p className="small muted" style={{ marginBottom: 8 }}>
            {previa.length
              ? `Assunto: ${previa.length} ${previa.length === 1 ? "licitação nova" : "licitações novas"} nos seus filtros`
              : "Nada novo nos filtros com alerta ligado desde o último envio. Sem novidade, nenhum e-mail é enviado."}
          </p>
          {previa.length > 0 && (
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead>
                  <tr>
                    <th>Encerra</th>
                    <th>Município</th>
                    <th>Objeto</th>
                    <th className="num">Valor</th>
                    <th>Link</th>
                  </tr>
                </thead>
                <tbody>
                  {previa.slice(0, 10).map((l) => (
                    <tr key={l.id}>
                      <td>
                        <Prazo data={l.data_encerramento} />
                      </td>
                      <td>
                        <Municipio nome={l.municipio} estradaKm={l.distancia_estrada_km} populacao={l.populacao} />
                      </td>
                      <td>
                        <div className="obj" title={l.objeto}>
                          {l.objeto}
                        </div>
                      </td>
                      <td className="num">
                        <Valor v={l.valor_estimado} />
                      </td>
                      <td>
                        <Link className="link" href={`/licitacoes/${l.id}`}>
                          Abrir
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {previa.length > 10 && <p className="small muted" style={{ marginTop: 8 }}>e mais {previa.length - 10}.</p>}
            </div>
          )}
        </Card>
        <Card flush title="Últimos envios">
          {envios.length ? (
            <table>
              <thead>
                <tr>
                  <th>Data</th>
                  <th className="num">Licitações</th>
                  <th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {envios.map((e, i) => (
                  <tr key={i}>
                    <td>{dataHora(e.enviado_em)}</td>
                    <td className="num">{e.quantidade}</td>
                    <td title={e.erro ?? undefined}>{e.status === "enviado" ? "Entregue" : e.status === "sem novidades" ? "Sem novidades" : <span className="tag urgent">Erro</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="vazio small">Nenhum envio ainda.</div>
          )}
        </Card>
      </div>
    </>
  );
}

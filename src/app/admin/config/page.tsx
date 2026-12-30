import Link from "next/link";
import { Card, Head } from "@/components/ui";
import { EditorRegra } from "@/components/cliente";
import { usuarioAtual } from "@/lib/auth";
import { q } from "@/lib/db";
import { categorias, usuarios } from "@/lib/consultas";
import { getParams } from "@/lib/params";
import { excluirCategoria, mudarPapel, salvarCategoria, salvarParametros } from "../../acoes";

export const metadata = { title: "Configurações" };

const SALVO: Record<string, string> = {
  categoria: "Categoria salva. As licitações abertas foram reclassificadas.",
  excluida: "Categoria excluída.",
  parametros: "Parâmetros salvos. Distâncias recalculadas.",
};
const ERRO: Record<string, string> = {
  nome: "Dê um nome à categoria.",
  duplicada: "Já existe uma categoria com esse nome.",
  "proprio-papel": "Você não pode tirar o seu próprio papel de admin.",
};

export default async function Config({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const eu = await usuarioAtual();
  const admin = eu.papel === "admin";
  const [cats, par, equipe] = await Promise.all([categorias(), getParams(), usuarios()]);
  const contagem = new Map(
    (await q<{ id: number; n: number }>(
      `SELECT lc.categoria_id AS id, count(*)::int AS n FROM licitacao_categoria lc JOIN licitacao l ON l.id = lc.licitacao_id
        WHERE NOT l.encerrada AND (l.data_encerramento IS NULL OR l.data_encerramento >= now()) GROUP BY 1`,
    )).map((r) => [r.id, r.n]),
  );
  const nova = sp.cat === "nova";
  const sel = nova ? null : cats.find((c) => String(c.id) === sp.cat) ?? cats[0];
  const municipios = await q<{ ibge: number; nome: string }>(`SELECT ibge, nome FROM municipio ORDER BY nome`);
  const raioCobertura = await q<{ n: number }>(`SELECT count(*)::int AS n FROM municipio WHERE distancia_reta_km <= $1`, [par.raio_padrao_km]);

  return (
    <>
      <Head title="Configurações" sub={admin ? "Categorias, raio, frete e usuários" : "Somente administradores editam. Você está vendo os valores atuais."} />
      {sp.salvo && SALVO[sp.salvo] && <div className="notice info" role="status">{SALVO[sp.salvo]}</div>}
      {sp.erro && ERRO[sp.erro] && <div className="erro" role="alert">{ERRO[sp.erro]}</div>}
      <div className="notice small">
        As categorias e o raio ainda não foram definidos pela empresa. Os valores atuais são os sugeridos no estudo de viabilidade (11 categorias, raio de 200 km a partir de São Carlos) e podem ser trocados aqui a qualquer momento.
      </div>
      <div className="main-side">
        <div className="col">
          <Card title="Categorias de material" extra={admin ? <Link className="btn" href="/admin/config?cat=nova">Nova categoria</Link> : undefined}>
            <div className="col">
              <div className="row">
                {cats.map((c) => (
                  <Link key={c.id} href={`/admin/config?cat=${c.id}`} className={`btn${sel?.id === c.id ? " on" : ""}`} title={c.ativa ? undefined : "Inativa"}>
                    {c.nome} <span className="small muted">{contagem.get(c.id) ?? 0}</span>
                    {!c.ativa && <span className="small muted"> · inativa</span>}
                  </Link>
                ))}
              </div>
              {(sel || nova) && (
                <form action={salvarCategoria} className="col" key={sel?.id ?? "nova"}>
                  {sel && <input type="hidden" name="id" value={sel.id} />}
                  <fieldset disabled={!admin} className="col" style={{ border: 0, padding: 0, margin: 0 }}>
                    <label className="col" style={{ gap: 4 }}>
                      Nome
                      <input className="field" name="nome" defaultValue={sel?.nome ?? ""} required maxLength={60} />
                    </label>
                    <EditorRegra incluir={sel?.incluir.join(", ") ?? ""} excluir={sel?.excluir.join(", ") ?? ""} />
                    <label className="check">
                      <input type="checkbox" name="ativa" value="1" defaultChecked={sel?.ativa ?? true} />
                      Categoria ativa (entra no Painel, nos destaques de itens e no filtro “Categorias ativas”)
                    </label>
                    <div className="row">
                      <button className="btn primary" type="submit">
                        Salvar categoria
                      </button>
                    </div>
                  </fieldset>
                </form>
              )}
              {sel && admin && (
                <form action={excluirCategoria}>
                  <input type="hidden" name="id" value={sel.id} />
                  <button className="btn ghost" type="submit">
                    Excluir “{sel.nome}”
                  </button>
                </form>
              )}
            </div>
          </Card>
          <Card flush title="Usuários e papéis" extra={<span className="small muted">Acesso liberado no Cloudflare Access; o usuário é criado no primeiro acesso</span>}>
            <table>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>E-mail</th>
                  <th>Papel</th>
                </tr>
              </thead>
              <tbody>
                {equipe.map((u) => (
                  <tr key={u.id}>
                    <td>{u.nome}</td>
                    <td>{u.email}</td>
                    <td>
                      {admin ? (
                        <form action={mudarPapel} className="inline-form">
                          <input type="hidden" name="id" value={u.id} />
                          <select className="field" name="papel" defaultValue={u.papel} aria-label={`Papel de ${u.nome}`}>
                            <option value="admin">admin</option>
                            <option value="equipe">equipe</option>
                          </select>
                          <button className="btn ghost" type="submit">
                            Salvar
                          </button>
                        </form>
                      ) : (
                        u.papel
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
        <Card title="Parâmetros">
          <form action={salvarParametros} className="col">
            <fieldset disabled={!admin} className="col" style={{ border: 0, padding: 0, margin: 0 }}>
              <label className="col" style={{ gap: 4 }}>
                <span className="small">Origem</span>
                <select className="field" name="origem_ibge" defaultValue={par.origem.ibge}>
                  {municipios.map((m) => (
                    <option key={m.ibge} value={m.ibge}>
                      {m.nome}
                    </option>
                  ))}
                </select>
                <span className="small muted">Distâncias e frete partem da sede deste município.</span>
              </label>
              <label className="col" style={{ gap: 4 }}>
                <span className="small">Raio padrão (km, linha reta)</span>
                <input className="field" name="raio_padrao_km" inputMode="numeric" defaultValue={par.raio_padrao_km} />
                <span className="small muted">Valor inicial dos filtros e do Painel. Hoje cobre {raioCobertura[0].n} municípios.</span>
              </label>
              <label className="col" style={{ gap: 4 }}>
                <span className="small">Raio de detalhamento (km)</span>
                <input className="field" name="raio_detalhamento_km" inputMode="numeric" defaultValue={par.raio_detalhamento_km} />
                <span className="small muted">Só dentro dele itens e arquivos são coletados.</span>
              </label>
              <label className="col" style={{ gap: 4 }}>
                <span className="small">Custo de frete (R$/km)</span>
                <input className="field" name="frete_por_km" inputMode="decimal" defaultValue={String(par.frete_por_km).replace(".", ",")} />
                <span className="small muted">Valor de exemplo, a definir. Frete = estrada × 2 × custo.</span>
              </label>
              <label className="col" style={{ gap: 4 }}>
                <span className="small">Fator de estrada</span>
                <input className="field" name="fator_estrada" inputMode="decimal" defaultValue={String(par.fator_estrada).replace(".", ",")} />
                <span className="small muted">Distância por estrada = linha reta × fator, até haver cálculo por rota.</span>
              </label>
              <label className="col" style={{ gap: 4 }}>
                <span className="small">Velocidade média (km/h)</span>
                <input className="field" name="velocidade_media_kmh" inputMode="numeric" defaultValue={par.velocidade_media_kmh} />
                <span className="small muted">Para o tempo de viagem aproximado no detalhe.</span>
              </label>
              <div className="row">
                <button className="btn primary" type="submit">
                  Salvar parâmetros
                </button>
              </div>
            </fieldset>
          </form>
        </Card>
      </div>
    </>
  );
}

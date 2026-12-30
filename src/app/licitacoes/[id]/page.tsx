import Link from "next/link";
import { notFound } from "next/navigation";
import { q, q1 } from "@/lib/db";
import { getParams } from "@/lib/params";
import { usuarios } from "@/lib/consultas";
import { Card, DL, Municipio, Prazo, Saida } from "@/components/ui";
import { TriagemSelect } from "@/components/cliente";
import { cnpj, dataHora, faixaPorte, km, moeda, numero, pessoas, prazo, regressiva, STATUS } from "@/lib/format";
import { linkPncp, MODALIDADES } from "@/coletor/pncp";
import { salvarTriagem } from "../../acoes";

type Detalhe = {
  id: number; numero_controle: string; cnpj: string; ano: number; sequencial: number; objeto: string; informacao_complementar: string | null;
  modalidade_id: number; modalidade_nome: string | null; modo_disputa: string | null; instrumento: string | null; srp: boolean;
  valor_estimado: number | null; valor_homologado: number | null; situacao: string | null; amparo_legal: string | null;
  data_publicacao: Date | null; data_abertura: Date | null; data_encerramento: Date | null; link_sistema: string | null;
  unidade_nome: string | null; processo: string | null; numero_compra: string | null; detalhado_em: Date | null; detalhe_erro: string | null;
  encerrada: boolean; primeira_vez: Date; ultima_vez: Date;
  orgao: string; ibge: number; municipio: string; populacao: number | null; pib_mil: number | null; pib_ano: number | null;
  receita_prevista: number | null; area_km2: number | null; distancia_reta_km: number | null; distancia_estrada_km: number | null;
  status: string; responsavel_id: number | null; responsavel: string | null; valor_proposta: number | null; notas: string | null; motivo_descarte: string | null;
  abertas_municipio: number;
};

function host(u: string): string {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "link externo";
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const l = /^\d+$/.test(id) ? await q1<{ objeto: string }>(`SELECT objeto FROM licitacao WHERE id = $1`, [id]) : null;
  return { title: l ? l.objeto.slice(0, 60) : "Licitação" };
}

export default async function DetalheLicitacao({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^\d+$/.test(id)) notFound();
  const par = await getParams();
  const l = await q1<Detalhe>(
    `SELECT l.*, o.razao_social AS orgao, m.nome AS municipio, m.populacao, m.pib_mil, m.pib_ano, m.receita_prevista, m.area_km2,
            m.distancia_reta_km, m.distancia_estrada_km,
            coalesce(t.status, 'nova') AS status, t.responsavel_id, u.nome AS responsavel, t.valor_proposta, t.notas, t.motivo_descarte,
            (SELECT count(*)::int FROM licitacao x WHERE x.ibge = l.ibge AND NOT x.encerrada AND (x.data_encerramento IS NULL OR x.data_encerramento >= now())) AS abertas_municipio
       FROM licitacao l JOIN orgao o ON o.cnpj = l.cnpj JOIN municipio m ON m.ibge = l.ibge
       LEFT JOIN triagem t ON t.licitacao_id = l.id LEFT JOIN usuario u ON u.id = t.responsavel_id
      WHERE l.id = $1`,
    [id],
  );
  if (!l) notFound();

  // Itens: os que casam com categorias ativas ficam destacados e no topo.
  const itens = await q<{ numero: number; descricao: string; quantidade: number | null; unidade: string | null; valor_unitario: number | null; valor_total: number | null; exclusivo_me: boolean; criterio_julgamento: string | null; casa: boolean }>(
    `WITH r AS (
       SELECT '\\m(' || string_agg(regexp_replace(f_norm(trim(t)), '([.*+?^$(){}|\\[\\]\\\\])', '\\\\\\1', 'g'), '|') || ')\\M' AS inc
         FROM categoria c, unnest(c.incluir) t WHERE c.ativa AND trim(t) <> ''
     )
     SELECT i.numero, i.descricao, i.quantidade, i.unidade, i.valor_unitario, i.valor_total, i.exclusivo_me, i.criterio_julgamento,
            coalesce(f_norm(i.descricao) ~ r.inc, false) AS casa
       FROM item_licitacao i CROSS JOIN r WHERE i.licitacao_id = $1 ORDER BY casa DESC, i.numero`,
    [l.id],
  );
  const arquivos = await q<{ sequencial: number; titulo: string | null; tipo: string | null; url: string }>(
    `SELECT sequencial, titulo, tipo, url FROM arquivo WHERE licitacao_id = $1 ORDER BY sequencial`,
    [l.id],
  );
  const historico = await q<{ em: Date; nome: string | null; campo: string; de: string | null; para: string | null }>(
    `SELECT h.em, u.nome, h.campo, h.de, h.para FROM triagem_historico h LEFT JOIN usuario u ON u.id = h.usuario_id
      WHERE h.licitacao_id = $1 ORDER BY h.em DESC LIMIT 20`,
    [l.id],
  );
  const categorias = await q<{ nome: string }>(
    `SELECT c.nome FROM licitacao_categoria lc JOIN categoria c ON c.id = lc.categoria_id WHERE lc.licitacao_id = $1 AND c.ativa ORDER BY c.nome`,
    [l.id],
  );
  const equipe = await usuarios();

  const p = prazo(l.data_encerramento);
  const reg = regressiva(l.data_encerramento);
  const edital = arquivos.find((a) => /edital/i.test(`${a.tipo} ${a.titulo}`)) ?? arquivos[0];
  const pncpUrl = linkPncp(l.numero_controle);
  const totalItens = itens.reduce((s, i) => s + (i.valor_total ?? 0), 0);
  const viagemMin = l.distancia_estrada_km != null ? Math.round((l.distancia_estrada_km / par.velocidade_media_kmh) * 60) : null;
  const criterios = [...new Set(itens.map((i) => i.criterio_julgamento).filter(Boolean))];
  const agora = new Date();
  const volta = sp.v ? `/licitacoes?${sp.v}` : "/licitacoes";

  return (
    <>
      <div>
        <Link className="link small" href={volta}>
          ← Voltar à lista{sp.v ? " (filtros mantidos)" : ""}
        </Link>
      </div>
      <Card>
        <div className="col">
          <h1>{l.objeto}</h1>
          {categorias.length > 0 && (
            <div className="row">
              {categorias.map((c) => (
                <span key={c.nome} className="tag info">
                  {c.nome}
                </span>
              ))}
            </div>
          )}
          <div className="row" style={{ gap: 24, alignItems: "flex-start" }}>
            <Prazo info={p} extra={reg && l.data_encerramento ? `${reg} · ${dataHora(l.data_encerramento)}` : p.data} />
            <Municipio nome={l.municipio} estradaKm={l.distancia_estrada_km} populacao={l.populacao} />
            <div>
              <div className="small muted">Valor estimado</div>
              <b>{moeda(l.valor_estimado)}</b>
            </div>
            <div>
              <div className="small muted">Modalidade</div>
              {MODALIDADES[l.modalidade_id] ?? l.modalidade_nome}
              {l.srp ? " · RP" : ""}
            </div>
            <div>
              <div className="small muted">Triagem</div>
              <TriagemSelect id={l.id} status={l.status} resp={l.responsavel} />
            </div>
          </div>
          {l.status === "descartada" && l.motivo_descarte && <div className="notice small">Descartada: {l.motivo_descarte}</div>}
          {l.encerrada && <div className="notice small">Esta licitação está encerrada ou saiu da lista de propostas abertas do PNCP.</div>}
          <div className="row">
            {edital && (
              <Saida className="btn primary" href={edital.url}>
                Abrir {edital.tipo?.toLowerCase().includes("edital") ? "edital" : "documento"} (PNCP)
              </Saida>
            )}
            {l.link_sistema && <Saida className="btn" href={l.link_sistema}>Ir ao sistema de disputa ({host(l.link_sistema)})</Saida>}
            <Saida className={`btn${edital ? "" : " primary"}`} href={pncpUrl}>
              Ver no PNCP
            </Saida>
          </div>
        </div>
      </Card>

      <Card title="Prazos">
        <div className="timeline t3">
          {([
            ["Publicação no PNCP", l.data_publicacao],
            ["Início das propostas", l.data_abertura],
            ["Fim das propostas", l.data_encerramento],
          ] as const).map(([rot, d]) => (
            <div key={rot} className={d && d < agora ? "done" : ""}>
              <div className="small muted">{rot}</div>
              <b>{d ? dataHora(d) : "—"}</b>
            </div>
          ))}
        </div>
      </Card>

      <Card flush title={`Itens${itens.length ? ` (${itens.length})` : ""}`} extra={itens.some((i) => i.casa) ? <span className="small muted">Destacados: casam com categorias ativas</span> : undefined}>
        {itens.length ? (
          <div style={{ overflowX: "auto" }} className="scroll-y">
            <table>
              <thead>
                <tr>
                  <th className="num">Nº</th>
                  <th>Descrição</th>
                  <th className="num">Qtd.</th>
                  <th>Unid.</th>
                  <th className="num">Unitário est.</th>
                  <th className="num">Total</th>
                  <th>ME/EPP</th>
                </tr>
              </thead>
              <tbody>
                {itens.map((i) => (
                  <tr key={i.numero} className={i.casa ? "hit" : ""}>
                    <td className="num">{i.numero}</td>
                    <td>
                      <div className="obj" title={i.descricao}>
                        {i.descricao}
                      </div>
                    </td>
                    <td className="num">{numero(i.quantidade, 2)}</td>
                    <td>{i.unidade ?? "—"}</td>
                    <td className="num">{i.valor_unitario ? moeda(i.valor_unitario) : "Sigiloso"}</td>
                    <td className="num">{i.valor_total ? moeda(i.valor_total) : "—"}</td>
                    <td>{i.exclusivo_me ? "Sim" : "Não"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td></td>
                  <td>Total</td>
                  <td></td>
                  <td></td>
                  <td></td>
                  <td className="num">{totalItens ? moeda(totalItens) : "—"}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="vazio">
            {l.detalhado_em
              ? "O PNCP não informou itens para esta contratação."
              : (l.distancia_reta_km ?? 0) > par.raio_detalhamento_km
                ? `Município fora do raio de detalhamento (${par.raio_detalhamento_km} km): itens e arquivos não são coletados. Veja no PNCP.`
                : `Itens ainda não coletados: esta licitação está na fila de detalhamento${l.detalhe_erro ? ` (última tentativa falhou: ${l.detalhe_erro.slice(0, 120)})` : ""}.`}
          </div>
        )}
      </Card>

      <div className="two">
        <Card title="Dados da contratação">
          <DL
            d={[
              ["Órgão", l.orgao],
              ["CNPJ", cnpj(l.cnpj)],
              ["Unidade compradora", l.unidade_nome ?? "—"],
              ["Instrumento", l.instrumento ?? "—"],
              ["Modo de disputa", l.modo_disputa ?? "—"],
              ["Julgamento", criterios.length === 0 ? "—" : criterios.length === 1 ? criterios[0]! : "varia por item"],
              ["Registro de preços", l.srp ? "Sim" : "Não"],
              ["Amparo legal", l.amparo_legal ?? "—"],
              ["Processo", l.processo ?? "—"],
              ["Situação no PNCP", l.situacao ?? "—"],
              ["Nº controle PNCP", <span className="mono" key="n">{l.numero_controle}</span>],
            ]}
          />
          {l.informacao_complementar && <p className="small muted" style={{ marginTop: 12 }}>{l.informacao_complementar}</p>}
        </Card>
        <div className="col">
          <Card title="Logística">
            <DL
              d={[
                ["Distância em linha reta", km(l.distancia_reta_km)],
                ["Por estrada (estimada)", `${km(l.distancia_estrada_km)} (linha reta × ${String(par.fator_estrada).replace(".", ",")})`],
                ["Frete ida e volta", l.distancia_estrada_km != null ? `${moeda(l.distancia_estrada_km * 2 * par.frete_por_km)} (R$ ${String(par.frete_por_km).replace(".", ",")}/km)` : "—"],
                ["Viagem aproximada", viagemMin != null ? `${viagemMin >= 60 ? `${Math.floor(viagemMin / 60)} h ${viagemMin % 60} min` : `${viagemMin} min`} (só ida, ${par.velocidade_media_kmh} km/h)` : "—"],
              ]}
            />
          </Card>
          <Card title="Município" extra={<Link className="link small" href={`/licitacoes?mun=${l.ibge}`}>Ver abertas no município</Link>}>
            <DL
              d={[
                ["Município", `${l.municipio} · ${faixaPorte(l.populacao)} hab.`],
                ["População (2022)", l.populacao ? `${pessoas(l.populacao)} (${numero(l.populacao)})` : "—"],
                [`PIB${l.pib_ano ? ` ${l.pib_ano}` : ""}`, l.pib_mil ? moeda(l.pib_mil * 1000).replace(/,00$/, "") : "—"],
                ["Receita prevista", l.receita_prevista ? moeda(l.receita_prevista) : "Não carregada (SICONFI, fase 2)"],
                ["Abertas agora", String(l.abertas_municipio)],
              ]}
            />
          </Card>
        </div>
      </div>

      <div className="two">
        <Card title="Arquivos">
          {arquivos.length ? (
            <ul className="lista-simples">
              {arquivos.map((a) => (
                <li key={a.sequencial} className="row">
                  <span className="tag">{a.tipo ?? "Documento"}</span>
                  <Saida href={a.url}>{a.titulo || `Documento ${a.sequencial}`} (PNCP)</Saida>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">{l.detalhado_em ? "Nenhum arquivo publicado no PNCP." : "Arquivos ainda não coletados."} Os documentos também ficam na página do PNCP.</p>
          )}
        </Card>
        <section className="card" id="triagem">
          <div className="ch">
            <h2>Triagem e notas</h2>
          </div>
          {sp.salvo && <div className="notice info small" role="status" style={{ marginBottom: 8 }}>Triagem salva.</div>}
          {sp.erro === "motivo" && <div className="erro" role="alert" style={{ marginBottom: 8 }}>Informe o motivo do descarte.</div>}
          <form action={salvarTriagem} className="col">
            <input type="hidden" name="licitacao_id" value={l.id} />
            <div className="two">
              <label className="stack small">
                Status
                <select className="field" name="status" defaultValue={l.status}>
                  {STATUS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label className="stack small">
                Responsável
                <select className="field" name="responsavel_id" defaultValue={l.responsavel_id ?? ""}>
                  <option value="">Sem responsável</option>
                  {equipe.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label className="stack small">
                Valor de proposta pretendido
                <input className="field" name="valor_proposta" inputMode="decimal" defaultValue={l.valor_proposta != null ? l.valor_proposta.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : ""} placeholder="R$ 0,00" />
              </label>
              <label className="stack small">
                Motivo do descarte
                <input className="field" name="motivo_descarte" defaultValue={l.motivo_descarte ?? ""} placeholder="Só se descartada" />
              </label>
            </div>
            <label className="stack small">
              Notas
              <textarea className="field" name="notas" rows={3} defaultValue={l.notas ?? ""} placeholder="Prazo de entrega, amostra, exigências de habilitação…" />
            </label>
            <div className="row">
              <button className="btn primary" type="submit">
                Salvar
              </button>
            </div>
          </form>
          {historico.length > 0 && (
            <div className="small muted" style={{ marginTop: 12 }}>
              {historico.map((h, i) => (
                <div key={i}>
                  {dataHora(h.em)} · {h.nome ?? "alguém"} {h.campo === "notas" ? "editou as notas" : `mudou ${h.campo}${h.de ? ` de ${h.de}` : ""} para ${h.para ?? "vazio"}`}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="phase">
        <h2>Histórico de preços · fase 2</h2>
        <p className="muted small">Preços homologados de itens parecidos na região nos últimos 12 meses e quem venceu. Aparece depois do job de resultados.</p>
      </div>
      <p className="small muted">
        Vista no PNCP pela primeira vez em {dataHora(l.primeira_vez)}; última conferência {dataHora(l.ultima_vez)}.
        {l.detalhado_em ? ` Itens coletados em ${dataHora(l.detalhado_em)}.` : ""}
      </p>
    </>
  );
}

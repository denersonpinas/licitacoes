import Link from "next/link";
import { Head, Card } from "@/components/ui";
import { TabelaLicitacoes } from "@/components/tabela";
import { FormFiltros, Ordenar, RaioSlider } from "@/components/cliente";
import { categorias, listarLicitacoes, POR_PAGINA, totaisLicitacoes } from "@/lib/consultas";
import { lerFiltros, paraQuery } from "@/lib/filtros";
import { getParams } from "@/lib/params";
import { FAIXAS_PORTE, moedaCurta, numero, STATUS } from "@/lib/format";
import { MODALIDADES } from "@/coletor/pncp";
import { descartarEmMassa, salvarFiltro } from "../acoes";
import { q1 } from "@/lib/db";

export const metadata = { title: "Licitações" };

const AVISOS: Record<string, string> = {
  salvo: "Filtro salvo. Ele guarda esta mesma URL e aparece em Alertas.",
  alerta: "Alerta diário ligado para este filtro (7h, dias úteis).",
  motivo: "Informe o motivo para descartar as selecionadas.",
  nenhuma: "Selecione ao menos uma licitação para descartar.",
};

export default async function Licitacoes({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const par = await getParams();
  const f = lerFiltros(sp, par.raio_padrao_km);
  const [rows, tot, cats] = await Promise.all([listarLicitacoes(f), totaisLicitacoes(f), categorias()]);
  const mun = f.mun != null ? await q1<{ nome: string }>(`SELECT nome FROM municipio WHERE ibge = $1`, [f.mun]) : null;
  const query = paraQuery(f, par.raio_padrao_km, { pag: 1 });
  const paginas = Math.max(1, Math.ceil(tot.n / POR_PAGINA));
  const avisoRaw = typeof sp.aviso === "string" ? sp.aviso : "";
  const aviso = avisoRaw.startsWith("descartadas-") ? `${avisoRaw.split("-")[1]} licitação(ões) descartada(s).` : AVISOS[avisoRaw];
  const pagLink = (p: number) => `/licitacoes?${paraQuery(f, par.raio_padrao_km, { pag: p })}`;

  return (
    <>
      <Head title="Licitações" sub={`Abertas em municípios de SP a partir de ${par.origem.nome}`}>
        <details className="salvar">
          <summary className="btn">Salvar filtro</summary>
          <form action={salvarFiltro} className="inline-form" style={{ marginTop: 8 }}>
            <input type="hidden" name="query" value={query} />
            <input className="field" name="nome" placeholder="Nome do filtro" aria-label="Nome do filtro" required style={{ width: 200 }} />
            <label className="check">
              <input type="checkbox" name="alerta" value="1" defaultChecked />
              Alerta diário por e-mail
            </label>
            <button className="btn primary" type="submit">
              Salvar
            </button>
          </form>
        </details>
        <a className="btn" href={`/licitacoes/exportar?${query}`}>
          Exportar CSV
        </a>
      </Head>
      {aviso && (
        <div className={`notice${avisoRaw === "salvo" || avisoRaw === "alerta" || avisoRaw.startsWith("descartadas") ? " info" : ""}`} role="status">
          {aviso}
        </div>
      )}
      {f.mun == null && f.raio > par.raio_detalhamento_km && (
        <div className="notice" role="status">
          Acima de {par.raio_detalhamento_km} km os itens e arquivos não são coletados: a busca por palavra só olha o objeto.
        </div>
      )}
      <div className="split">
        <FormFiltros id="filtros" className="card filters" ariaLabel="Filtros">
          <input type="hidden" name="pag" value="1" data-padrao="1" />
                    {f.mun != null && (
            <div className="notice info small">
              Município: <b>{mun?.nome ?? f.mun}</b> <input type="hidden" name="mun" value={f.mun} />{" "}
              <Link href={`/licitacoes?${paraQuery({ ...f, mun: null }, par.raio_padrao_km, { pag: 1 })}`}>usar o raio</Link>
            </div>
          )}
          {f.novas && <input type="hidden" name="novas" value="1" />}
          <RaioSlider valor={f.raio} padrao={par.raio_padrao_km} />
          <label className="l">
            Categoria de material
            <select className="field" name="cat" defaultValue={f.cat}>
              <option value="">Todas</option>
              <option value="ativas">Categorias ativas</option>
              {cats.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.nome}
                  {c.ativa ? "" : " (inativa)"}
                </option>
              ))}
            </select>
          </label>
          <label className="l">
            Palavras no objeto ou nos itens
            <input className="field" type="search" name="q" defaultValue={f.q} placeholder="ex.: papel higiênico" />
          </label>
          <label className="l">
            Encerramento
            <select className="field" name="enc" defaultValue={f.enc}>
              <option value="">Qualquer data</option>
              <option value="hoje">Hoje</option>
              <option value="3">Até 3 dias</option>
              <option value="7">Até 7 dias</option>
              <option value="30">Até 30 dias</option>
              <option value="intervalo">Intervalo…</option>
            </select>
          </label>
          {f.enc === "intervalo" && (
            <div className="row" style={{ flexWrap: "nowrap" }}>
              <input className="field" type="date" name="de" defaultValue={f.de} aria-label="Encerra a partir de" style={{ width: "50%" }} />
              <input className="field" type="date" name="ate" defaultValue={f.ate} aria-label="Encerra até" style={{ width: "50%" }} />
            </div>
          )}
          <label className="l">
            Modalidade
            <select className="field" name="mod" defaultValue={f.mod ?? ""}>
              <option value="">Todas</option>
              {Object.entries(MODALIDADES).map(([id, n]) => (
                <option key={id} value={id}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="l">
            Valor estimado (R$)
            <div className="row" style={{ flexWrap: "nowrap" }}>
              <input className="field" name="vmin" inputMode="decimal" defaultValue={f.vmin ?? ""} placeholder="mín." aria-label="Valor mínimo" style={{ width: "50%" }} />
              <input className="field" name="vmax" inputMode="decimal" defaultValue={f.vmax ?? ""} placeholder="máx." aria-label="Valor máximo" style={{ width: "50%" }} />
            </div>
          </label>
          <input type="hidden" name="ni" value="0" data-espelho="ni" />
          <label className="check">
            <input type="checkbox" name="ni" value="1" defaultChecked={f.ni} data-padrao="1" />
            Incluir não informado
          </label>
          <label className="l">
            Porte do município
            <select className="field" name="porte" defaultValue={f.porte ?? ""}>
              <option value="">Todos</option>
              {FAIXAS_PORTE.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input type="checkbox" name="rp" value="1" defaultChecked={f.rp} />
            Só registro de preços
          </label>
          <label className="check">
            <input type="checkbox" name="me" value="1" defaultChecked={f.me} />
            Só exclusivas ME/EPP
          </label>
          <label className="l">
            Status de triagem
            <select className="field" name="st" defaultValue={f.st}>
              <option value="">Todos</option>
              {STATUS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input type="checkbox" name="descartadas" value="1" defaultChecked={f.descartadas} />
            Mostrar descartadas
          </label>
          <div className="acoes">
            <button className="btn" type="submit">
              Aplicar
            </button>
            <Link className="btn ghost" href="/licitacoes">
              Limpar
            </Link>
          </div>
        </FormFiltros>

        <div className="col">
          <div className="head">
            <b>
              {numero(tot.n)} {tot.n === 1 ? "licitação" : "licitações"} · {numero(tot.municipios)} {tot.municipios === 1 ? "município" : "municípios"} ·{" "}
              {tot.valor ? `${moedaCurta(tot.valor)} estimados` : "sem valor estimado"}
              {tot.sem_valor > 0 && <span className="small muted" style={{ fontWeight: 400 }}> (+ {numero(tot.sem_valor)} sem valor informado)</span>}
            </b>
            <div className="row">
              <form action={descartarEmMassa} id="selecao" className="inline-form">
                <input type="hidden" name="volta" value={query} />
                <input className="field" name="motivo" placeholder="Motivo do descarte" aria-label="Motivo do descarte das selecionadas" style={{ width: 170 }} />
                <button className="btn" type="submit">
                  Descartar selecionadas
                </button>
              </form>
              <Ordenar valor={f.ord} form="filtros" />
            </div>
          </div>
          <Card flush>
            {rows.length ? (
              <TabelaLicitacoes rows={rows} q={f.q} form="selecao" fretePorKm={par.frete_por_km} volta={paraQuery(f, par.raio_padrao_km)} />
            ) : (
              <div className="vazio">
                <b>Nenhuma licitação com estes filtros.</b> Aumente o raio, troque a categoria ou limpe a busca.
              </div>
            )}
          </Card>
          {paginas > 1 && (
            <nav className="pager small" aria-label="Paginação">
              <span className="muted">
                Página {f.pag} de {paginas}
              </span>
              <span className="row">
                {f.pag > 1 && (
                  <Link className="btn" href={pagLink(f.pag - 1)}>
                    ← Anterior
                  </Link>
                )}
                {f.pag < paginas && (
                  <Link className="btn" href={pagLink(f.pag + 1)}>
                    Próxima →
                  </Link>
                )}
              </span>
            </nav>
          )}
        </div>
      </div>
    </>
  );
}

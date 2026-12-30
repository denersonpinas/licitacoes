// Filtros da lista de licitações. A URL é a fonte de verdade: o filtro salvo é a própria query string.
import { FAIXAS_PORTE, ehStatus, nomeStatus, type StatusId } from "./format";
import { MODALIDADES } from "../coletor/pncp";

export type Filtros = {
  raio: number;
  cat: string; // "" todas · "ativas" qualquer categoria ativa · id
  q: string;
  enc: string; // "" · "hoje" · "3" · "7" · "30" · "intervalo"
  de: string; // AAAA-MM-DD
  ate: string;
  mod: number | null;
  vmin: number | null;
  vmax: number | null;
  ni: boolean; // incluir valor não informado
  porte: number | null;
  rp: boolean;
  me: boolean;
  st: StatusId | "";
  descartadas: boolean; // mostrar descartadas
  mun: number | null; // código IBGE (busca global por município; ignora o raio)
  novas: boolean; // vistas pela primeira vez desde ontem
  ord: "enc" | "dist" | "valor" | "pub";
  pag: number;
};

type Busca = Record<string, string | string[] | undefined> | URLSearchParams;

function pega(sp: Busca, k: string): string {
  if (sp instanceof URLSearchParams) return sp.get(k) ?? "";
  const v = sp[k];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}
const num = (s: string) => (s.trim() === "" || isNaN(Number(s.replace(",", "."))) ? null : Number(s.replace(",", ".")));

export function lerFiltros(sp: Busca, raioPadrao: number): Filtros {
  const ord = pega(sp, "ord");
  const st = pega(sp, "st");
  const mod = num(pega(sp, "mod"));
  const porte = num(pega(sp, "porte"));
  return {
    raio: Math.min(700, Math.max(10, num(pega(sp, "raio")) ?? raioPadrao)),
    cat: pega(sp, "cat"),
    q: pega(sp, "q").trim().slice(0, 200),
    enc: ["hoje", "3", "7", "30", "intervalo"].includes(pega(sp, "enc")) ? pega(sp, "enc") : "",
    de: /^\d{4}-\d{2}-\d{2}$/.test(pega(sp, "de")) ? pega(sp, "de") : "",
    ate: /^\d{4}-\d{2}-\d{2}$/.test(pega(sp, "ate")) ? pega(sp, "ate") : "",
    mod: mod != null && MODALIDADES[mod] ? mod : null,
    vmin: num(pega(sp, "vmin")),
    vmax: num(pega(sp, "vmax")),
    ni: pega(sp, "ni") !== "0",
    porte: porte != null && FAIXAS_PORTE.some((f) => f.id === porte) ? porte : null,
    rp: pega(sp, "rp") === "1",
    me: pega(sp, "me") === "1",
    st: ehStatus(st) ? st : "",
    descartadas: pega(sp, "descartadas") === "1",
    mun: num(pega(sp, "mun")),
    novas: pega(sp, "novas") === "1",
    ord: (["enc", "dist", "valor", "pub"] as const).find((o) => o === ord) ?? "enc",
    pag: Math.max(1, num(pega(sp, "pag")) ?? 1),
  };
}

/** Serializa só o que difere do padrão, para URLs curtas e filtros salvos estáveis. */
export function paraQuery(f: Filtros, raioPadrao: number, extra: Partial<Record<keyof Filtros, unknown>> = {}): string {
  const g = { ...f, ...extra } as Filtros;
  const u = new URLSearchParams();
  if (g.raio !== raioPadrao) u.set("raio", String(g.raio));
  if (g.cat) u.set("cat", g.cat);
  if (g.q) u.set("q", g.q);
  if (g.enc) u.set("enc", g.enc);
  if (g.enc === "intervalo" && g.de) u.set("de", g.de);
  if (g.enc === "intervalo" && g.ate) u.set("ate", g.ate);
  if (g.mod != null) u.set("mod", String(g.mod));
  if (g.vmin != null) u.set("vmin", String(g.vmin));
  if (g.vmax != null) u.set("vmax", String(g.vmax));
  if (!g.ni) u.set("ni", "0");
  if (g.porte != null) u.set("porte", String(g.porte));
  if (g.rp) u.set("rp", "1");
  if (g.me) u.set("me", "1");
  if (g.st) u.set("st", g.st);
  if (g.descartadas) u.set("descartadas", "1");
  if (g.mun != null) u.set("mun", String(g.mun));
  if (g.novas) u.set("novas", "1");
  if (g.ord !== "enc") u.set("ord", g.ord);
  if (g.pag > 1) u.set("pag", String(g.pag));
  return u.toString();
}

/** Resumo em texto para filtros salvos e e-mails: "Limpeza · até 150 km · encerra em até 7 dias". */
export function resumoFiltros(f: Filtros, nomeCategoria: (c: string) => string): string {
  const p: string[] = [];
  p.push(f.cat ? nomeCategoria(f.cat) : "Todas as categorias");
  if (f.mun == null) p.push(`até ${f.raio} km`);
  if (f.novas) p.push("novas desde ontem");
  if (f.q) p.push(`"${f.q}"`);
  if (f.enc === "hoje") p.push("encerra hoje");
  else if (f.enc === "intervalo") p.push(`encerra ${f.de ? "de " + f.de.split("-").reverse().join("/") : ""} ${f.ate ? "até " + f.ate.split("-").reverse().join("/") : ""}`.trim());
  else if (f.enc) p.push(`encerra em até ${f.enc} dias`);
  if (f.mod != null) p.push(MODALIDADES[f.mod]);
  if (f.vmin != null || f.vmax != null) p.push(`valor ${f.vmin != null ? "de R$ " + f.vmin.toLocaleString("pt-BR") : ""} ${f.vmax != null ? "até R$ " + f.vmax.toLocaleString("pt-BR") : ""}`.trim());
  if (!f.ni) p.push("sem valor não informado");
  if (f.porte != null) p.push(FAIXAS_PORTE.find((x) => x.id === f.porte)!.nome + " hab.");
  if (f.rp) p.push("só registro de preços");
  if (f.me) p.push("só exclusivas ME/EPP");
  if (f.st) p.push(nomeStatus(f.st));
  return p.join(" · ");
}

/**
 * Cláusula WHERE (aliases: l = licitacao, m = municipio, t = triagem) e parâmetros.
 * `inicio` é o índice do primeiro parâmetro posicional.
 */
export function whereFiltros(f: Filtros, inicio = 1): { sql: string; params: unknown[] } {
  const w: string[] = [`NOT l.encerrada`, `(l.data_encerramento IS NULL OR l.data_encerramento >= now())`];
  const params: unknown[] = [];
  const p = (v: unknown) => {
    params.push(v);
    return `$${inicio + params.length - 1}`;
  };
  if (f.mun != null) w.push(`l.ibge = ${p(f.mun)}`);
  else w.push(`m.distancia_reta_km <= ${p(f.raio)}`);
  if (f.cat === "ativas") w.push(`EXISTS (SELECT 1 FROM licitacao_categoria lc JOIN categoria c ON c.id = lc.categoria_id WHERE lc.licitacao_id = l.id AND c.ativa)`);
  else if (/^\d+$/.test(f.cat)) w.push(`EXISTS (SELECT 1 FROM licitacao_categoria lc WHERE lc.licitacao_id = l.id AND lc.categoria_id = ${p(Number(f.cat))})`);
  if (f.q) {
    const a = p(f.q);
    w.push(`(l.busca @@ websearch_to_tsquery('portuguese', f_unaccent(${a}))
      OR f_norm(l.objeto) LIKE '%' || f_norm(${a}) || '%'
      OR EXISTS (SELECT 1 FROM item_licitacao i WHERE i.licitacao_id = l.id AND f_norm(i.descricao) LIKE '%' || f_norm(${a}) || '%'))`);
  }
  const hojeBR = `(date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo')`;
  if (f.enc === "hoje") w.push(`l.data_encerramento < ${hojeBR} + interval '1 day'`);
  else if (["3", "7", "30"].includes(f.enc)) w.push(`l.data_encerramento < ${hojeBR} + interval '1 day' * ${p(Number(f.enc) + 1)}`);
  else if (f.enc === "intervalo") {
    if (f.de) w.push(`l.data_encerramento >= (${p(f.de)}::date::timestamp AT TIME ZONE 'America/Sao_Paulo')`);
    if (f.ate) w.push(`l.data_encerramento < ((${p(f.ate)}::date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo')`);
  }
  if (f.novas) w.push(`l.primeira_vez >= ${hojeBR} - interval '1 day'`);
  if (f.mod != null) w.push(`l.modalidade_id = ${p(f.mod)}`);
  const faixa: string[] = [];
  if (f.vmin != null) faixa.push(`l.valor_estimado >= ${p(f.vmin)}`);
  if (f.vmax != null) faixa.push(`l.valor_estimado <= ${p(f.vmax)}`);
  if (faixa.length) w.push(f.ni ? `(l.valor_estimado IS NULL OR (${faixa.join(" AND ")}))` : `(${faixa.join(" AND ")})`);
  else if (!f.ni) w.push(`l.valor_estimado IS NOT NULL`);
  if (f.porte != null) {
    const fx = FAIXAS_PORTE.find((x) => x.id === f.porte)!;
    w.push(`m.populacao BETWEEN ${p(fx.min)} AND ${p(fx.max)}`);
  }
  if (f.rp) w.push(`l.srp`);
  if (f.me) w.push(`l.exclusiva_me`);
  if (f.st) w.push(`coalesce(t.status, 'nova') = ${p(f.st)}`);
  else if (!f.descartadas) w.push(`coalesce(t.status, 'nova') <> 'descartada'`);
  return { sql: w.join("\n  AND "), params };
}

export function orderBy(f: Filtros): string {
  switch (f.ord) {
    case "dist":
      return `m.distancia_reta_km ASC, l.data_encerramento ASC NULLS LAST, l.id`;
    case "valor":
      return `l.valor_estimado DESC NULLS LAST, l.data_encerramento ASC NULLS LAST, l.id`;
    case "pub":
      return `l.data_publicacao DESC NULLS LAST, l.id DESC`;
    default:
      return `l.data_encerramento ASC NULLS LAST, m.distancia_reta_km ASC, l.id`;
  }
}

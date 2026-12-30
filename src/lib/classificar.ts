// Classificação por regras de palavras-chave: cada termo casa com palavras inteiras do objeto,
// da informação complementar e da descrição dos itens, sem acento e sem diferenciar maiúsculas.
import { q, q1 } from "./db";

// Monta, em SQL, o regex "\m(termo1|termo2)\M" a partir de um text[] (termos normalizados e escapados).
const REGEX_DE = (col: string) => `(
  SELECT CASE WHEN count(*) = 0 THEN NULL ELSE '\\m(' || string_agg(regexp_replace(f_norm(trim(t)), '([.*+?^$(){}|\\[\\]\\\\])', '\\\\\\1', 'g'), '|') || ')\\M' END
  FROM unnest(${col}) t WHERE trim(t) <> '')`;

const TEXTO_LICITACAO = `f_norm(l.objeto || ' ' || coalesce(l.informacao_complementar, '') || ' ' ||
  coalesce((SELECT string_agg(i.descricao, ' ') FROM item_licitacao i WHERE i.licitacao_id = l.id), ''))`;

/** Reclassifica licitações abertas (todas, ou só os ids dados). Mantém marcações manuais. Devolve quantas ligações criou. */
export async function classificar(ids?: number[]): Promise<number> {
  const filtroIds = ids?.length ? `AND l.id = ANY($1::bigint[])` : "";
  const params = ids?.length ? [ids] : [];
  await q(
    `DELETE FROM licitacao_categoria lc USING licitacao l
      WHERE lc.licitacao_id = l.id AND lc.origem = 'regra' AND NOT l.encerrada ${filtroIds}`,
    params,
  );
  const r = await q1<{ n: number }>(
    `WITH regras AS (
       SELECT c.id, ${REGEX_DE("c.incluir")} AS inc, ${REGEX_DE("c.excluir")} AS exc FROM categoria c WHERE c.ativa
     ), alvo AS (
       SELECT l.id, ${TEXTO_LICITACAO} AS txt FROM licitacao l WHERE NOT l.encerrada ${filtroIds}
     ), ins AS (
       INSERT INTO licitacao_categoria (licitacao_id, categoria_id, origem, confianca)
       SELECT a.id, r.id, 'regra', 1 FROM alvo a JOIN regras r ON r.inc IS NOT NULL AND a.txt ~ r.inc AND (r.exc IS NULL OR a.txt !~ r.exc)
       ON CONFLICT (licitacao_id, categoria_id) DO NOTHING
       RETURNING 1
     ) SELECT count(*)::int AS n FROM ins`,
    params,
  );
  return r?.n ?? 0;
}

/** Prévia ao vivo: quantas licitações abertas uma regra pegaria (e um exemplo de objeto). */
export async function previaRegra(incluir: string[], excluir: string[]): Promise<{ n: number; exemplos: string[] }> {
  const rows = await q<{ n: number; objeto: string }>(
    `WITH r AS (SELECT ${REGEX_DE("$1::text[]")} AS inc, ${REGEX_DE("$2::text[]")} AS exc),
     m AS (
       SELECT l.objeto FROM licitacao l, r
        WHERE NOT l.encerrada AND (l.data_encerramento IS NULL OR l.data_encerramento > now())
          AND r.inc IS NOT NULL AND ${TEXTO_LICITACAO} ~ r.inc AND (r.exc IS NULL OR ${TEXTO_LICITACAO} !~ r.exc)
     )
     SELECT (SELECT count(*)::int FROM m) AS n, objeto FROM (SELECT objeto FROM m LIMIT 3) e
     UNION ALL SELECT (SELECT count(*)::int FROM m), NULL WHERE NOT EXISTS (SELECT 1 FROM m)`,
    [incluir, excluir],
  );
  return { n: rows[0]?.n ?? 0, exemplos: rows.map((r) => r.objeto).filter(Boolean) };
}

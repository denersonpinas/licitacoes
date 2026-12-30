// Consultas de leitura compartilhadas entre telas, alertas e exportação.
import { q, q1 } from "./db";
import { orderBy, whereFiltros, type Filtros } from "./filtros";

export type LinhaLicitacao = {
  id: number;
  numero_controle: string;
  objeto: string;
  modalidade_id: number;
  modalidade_nome: string | null;
  srp: boolean;
  exclusiva_me: boolean;
  valor_estimado: number | null;
  data_encerramento: Date | null;
  data_publicacao: Date | null;
  primeira_vez: Date;
  ibge: number;
  municipio: string;
  populacao: number | null;
  distancia_reta_km: number | null;
  distancia_estrada_km: number | null;
  categorias: string[];
  status: string;
  responsavel_id: number | null;
  responsavel: string | null;
};

export const SELECT_LINHA = `
  l.id, l.numero_controle, l.objeto, l.modalidade_id, l.modalidade_nome, l.srp, l.exclusiva_me, l.valor_estimado,
  l.data_encerramento, l.data_publicacao, l.primeira_vez, l.ibge, m.nome AS municipio, m.populacao,
  m.distancia_reta_km, m.distancia_estrada_km,
  coalesce((SELECT array_agg(c.nome ORDER BY c.nome) FROM licitacao_categoria lc JOIN categoria c ON c.id = lc.categoria_id
            WHERE lc.licitacao_id = l.id AND c.ativa), '{}') AS categorias,
  coalesce(t.status, 'nova') AS status, t.responsavel_id, u.nome AS responsavel`;

export const FROM_LINHA = `
  FROM licitacao l
  JOIN municipio m ON m.ibge = l.ibge
  LEFT JOIN triagem t ON t.licitacao_id = l.id
  LEFT JOIN usuario u ON u.id = t.responsavel_id`;

export const POR_PAGINA = 50;

export async function listarLicitacoes(f: Filtros, opts: { limite?: number; offset?: number; extraWhere?: string; extraParams?: unknown[] } = {}) {
  const w = whereFiltros(f, 1);
  const params = [...w.params, ...(opts.extraParams ?? [])];
  const extra = opts.extraWhere ? `AND ${opts.extraWhere.replace(/\$X(\d+)/g, (_, n) => `$${w.params.length + Number(n)}`)}` : "";
  const limite = opts.limite ?? POR_PAGINA;
  const offset = opts.offset ?? (f.pag - 1) * POR_PAGINA;
  return q<LinhaLicitacao>(
    `SELECT ${SELECT_LINHA} ${FROM_LINHA} WHERE ${w.sql} ${extra} ORDER BY ${orderBy(f)} LIMIT ${limite} OFFSET ${offset}`,
    params,
  );
}

export async function totaisLicitacoes(f: Filtros) {
  const w = whereFiltros(f, 1);
  return (await q1<{ n: number; municipios: number; valor: number | null; sem_valor: number }>(
    `SELECT count(*)::int AS n, count(DISTINCT l.ibge)::int AS municipios, sum(l.valor_estimado) AS valor,
            count(*) FILTER (WHERE l.valor_estimado IS NULL)::int AS sem_valor
       FROM licitacao l JOIN municipio m ON m.ibge = l.ibge LEFT JOIN triagem t ON t.licitacao_id = l.id
      WHERE ${w.sql}`,
    w.params,
  ))!;
}

export async function categorias() {
  return q<{ id: number; nome: string; incluir: string[]; excluir: string[]; ativa: boolean }>(
    `SELECT id, nome, incluir, excluir, ativa FROM categoria ORDER BY nome`,
  );
}

export async function usuarios() {
  return q<{ id: number; nome: string; email: string; papel: string }>(`SELECT id, nome, email, papel FROM usuario ORDER BY nome`);
}

export async function ultimaAtualizacao(): Promise<Date | null> {
  const r = await q1<{ fim: Date | null }>(
    `SELECT max(fim) AS fim FROM coleta_execucao WHERE job = 'varredura_abertas' AND status = 'ok'`,
  );
  return r?.fim ?? null;
}

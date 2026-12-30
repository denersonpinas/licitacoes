// Adaptador do PNCP: único ponto que conhece o formato da API.
// Todo acesso passa pelo limitador global: uma chamada por vez, pausa entre chamadas,
// tempo limite e novas tentativas com espera crescente em 429, 5xx e falha de rede.
import crypto from "node:crypto";

const BASE_CONSULTA = "https://pncp.gov.br/api/consulta/v1";
const BASE_PNCP = "https://pncp.gov.br/api/pncp/v1";

const PAUSA_MS = Number(process.env.PNCP_PAUSA_MS ?? 3000);
const TIMEOUT_MS = Number(process.env.PNCP_TIMEOUT_MS ?? 90000);
const ESPERAS_MS = (process.env.PNCP_ESPERAS_MS ?? "30000,120000,480000").split(",").map(Number);

/** Modalidades varridas no MVP (tabela de domínio do manual do PNCP). */
export const MODALIDADES: Record<number, string> = {
  6: "Pregão eletrônico",
  8: "Dispensa",
  4: "Concorrência eletrônica",
  5: "Concorrência presencial",
  7: "Pregão presencial",
  12: "Credenciamento",
};

export const MODALIDADE_CURTA: Record<number, string> = {
  6: "Pregão eletr.",
  8: "Dispensa",
  4: "Concorrência eletr.",
  5: "Concorrência pres.",
  7: "Pregão pres.",
  12: "Credenc.",
};

let fila: Promise<unknown> = Promise.resolve();
let ultimaChamada = 0;
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class PncpErro extends Error {
  constructor(msg: string, public status?: number) {
    super(msg);
  }
}

async function chamar(url: string): Promise<unknown> {
  for (let tentativa = 0; ; tentativa++) {
    const espera = ultimaChamada + PAUSA_MS - Date.now();
    if (espera > 0) await dormir(espera);
    let status = 0;
    let erro = "";
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
      const r = await fetch(url, { headers: { accept: "application/json" }, signal: ctl.signal });
      clearTimeout(t);
      status = r.status;
      if (r.status === 204) return null;
      if (r.ok) {
        const txt = await r.text();
        return txt ? JSON.parse(txt) : null;
      }
      if (r.status === 404) throw new PncpErro(`404 em ${url}`, 404);
      erro = `HTTP ${r.status}`;
      if (r.status !== 429 && r.status < 500) throw new PncpErro(`${erro} em ${url}: ${(await r.text()).slice(0, 300)}`, r.status);
    } catch (e) {
      if (e instanceof PncpErro) throw e;
      erro = (e as Error).name === "AbortError" ? `tempo limite de ${TIMEOUT_MS / 1000} s` : (e as Error).message;
    } finally {
      ultimaChamada = Date.now();
    }
    if (tentativa >= ESPERAS_MS.length) throw new PncpErro(`${erro} em ${url} após ${tentativa + 1} tentativas`, status);
    console.warn(`[pncp] ${erro}; nova tentativa em ${ESPERAS_MS[tentativa] / 1000} s`);
    await dormir(ESPERAS_MS[tentativa]);
  }
}

/** Enfileira a chamada no limitador global (serializa todas as chamadas do processo). */
export function get<T>(url: string): Promise<T> {
  const p = fila.then(() => chamar(url));
  fila = p.catch(() => undefined);
  return p as Promise<T>;
}

// ---------- formatos da API ----------
export type PncpContratacao = {
  numeroControlePNCP: string;
  anoCompra: number;
  sequencialCompra: number;
  numeroCompra?: string;
  processo?: string;
  objetoCompra?: string;
  informacaoComplementar?: string;
  modalidadeId: number;
  modalidadeNome?: string;
  modoDisputaNome?: string;
  tipoInstrumentoConvocatorioNome?: string;
  valorTotalEstimado?: number | null;
  valorTotalHomologado?: number | null;
  srp?: boolean;
  situacaoCompraNome?: string;
  amparoLegal?: { nome?: string; descricao?: string } | null;
  dataPublicacaoPncp?: string;
  dataAberturaProposta?: string;
  dataEncerramentoProposta?: string;
  linkSistemaOrigem?: string | null;
  orgaoEntidade: { cnpj: string; razaoSocial: string; esferaId?: string; poderId?: string };
  unidadeOrgao: { codigoIbge?: string; codigoUnidade?: string; nomeUnidade?: string; ufSigla?: string; municipioNome?: string };
};

export type PncpPagina<T> = {
  data: T[];
  totalRegistros: number;
  totalPaginas: number;
  numeroPagina: number;
  paginasRestantes: number;
  empty: boolean;
};

export type PncpItem = {
  numeroItem: number;
  descricao?: string;
  materialOuServico?: string;
  quantidade?: number;
  unidadeMedida?: string;
  valorUnitarioEstimado?: number;
  valorTotal?: number;
  criterioJulgamentoNome?: string;
  tipoBeneficio?: number;
  tipoBeneficioNome?: string;
  situacaoCompraItemNome?: string;
};

export type PncpArquivo = {
  sequencialDocumento: number;
  titulo?: string;
  tipoDocumentoNome?: string;
  url?: string;
  uri?: string;
  statusAtivo?: boolean;
};

function aaaammdd(d: Date): string {
  return d.toISOString().slice(0, 10).replaceAll("-", "");
}

/** Contratações com proposta em aberto, por UF e modalidade (consulta lenta: 20 a 40 s por página). */
export function propostasAbertas(modalidade: number, pagina: number, tamanho = 50, uf = "SP") {
  const fim = new Date(Date.now() + 400 * 86400000);
  const u = `${BASE_CONSULTA}/contratacoes/proposta?dataFinal=${aaaammdd(fim)}&uf=${uf}&codigoModalidadeContratacao=${modalidade}&pagina=${pagina}&tamanhoPagina=${tamanho}`;
  return get<PncpPagina<PncpContratacao> | null>(u);
}

export async function itens(cnpj: string, ano: number, seq: number): Promise<PncpItem[]> {
  const todos: PncpItem[] = [];
  const tam = 500;
  for (let pag = 1; pag < 100; pag++) {
    const r = await get<PncpItem[] | null>(`${BASE_PNCP}/orgaos/${cnpj}/compras/${ano}/${seq}/itens?pagina=${pag}&tamanhoPagina=${tam}`);
    if (!r || !r.length) break;
    todos.push(...r);
    if (r.length < tam) break;
  }
  return todos;
}

export async function arquivos(cnpj: string, ano: number, seq: number): Promise<PncpArquivo[]> {
  try {
    return (await get<PncpArquivo[] | null>(`${BASE_PNCP}/orgaos/${cnpj}/compras/${ano}/${seq}/arquivos`)) ?? [];
  } catch (e) {
    if (e instanceof PncpErro && e.status === 404) return [];
    throw e;
  }
}

// ---------- tradução para o modelo interno ----------
/** Datas do PNCP vêm sem fuso e estão no horário de Brasília (UTC-3, sem horário de verão desde 2019). */
export function dataBrasilia(s?: string | null): Date | null {
  if (!s) return null;
  const iso = /[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s.length === 10 ? s + "T00:00:00" : s}-03:00`;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d;
}

export function hashRegistro(o: unknown): string {
  return crypto.createHash("sha1").update(JSON.stringify(o)).digest("hex");
}

export function linkPncp(numeroControle: string): string {
  // 46634291000170-1-000136/2024 -> https://pncp.gov.br/app/editais/46634291000170/2024/136
  const m = numeroControle.match(/^(\d{14})-\d+-(\d+)\/(\d{4})$/);
  return m ? `https://pncp.gov.br/app/editais/${m[1]}/${m[3]}/${Number(m[2])}` : "https://pncp.gov.br/app/editais";
}

export function urlSistema(link?: string | null): string | null {
  if (!link) return null;
  const l = link.trim();
  if (!l) return null;
  return /^https?:\/\//i.test(l) ? l : `https://${l}`;
}

/** Campos que o teste de contrato espera em toda contratação. */
export const CAMPOS_CONTRATO = [
  "numeroControlePNCP",
  "objetoCompra",
  "modalidadeId",
  "dataEncerramentoProposta",
  "orgaoEntidade.cnpj",
  "orgaoEntidade.esferaId",
  "unidadeOrgao.codigoIbge",
  "valorTotalEstimado",
  "anoCompra",
  "sequencialCompra",
];

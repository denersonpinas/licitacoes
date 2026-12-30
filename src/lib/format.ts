// Regras de leitura do design system: prazo relativo + data, valores no padrão brasileiro,
// município sempre com distância e porte, zero vira "Não informado".
const TZ = "America/Sao_Paulo";

const fmtData = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" });
const fmtDataAno = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });
const fmtHora = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const fmtDia = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** Data no calendário de Brasília, como número de dias desde a época (para diferença em dias de calendário). */
function diaBR(d: Date): number {
  const [y, m, dd] = fmtDia.format(d).split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, dd) / 86400000);
}

export function diasAte(d: Date | null | undefined, agora = new Date()): number | null {
  if (!d) return null;
  return diaBR(d) - diaBR(agora);
}

export const dataCurta = (d: Date) => fmtData.format(d);
export const dataLonga = (d: Date) => fmtDataAno.format(d);
export const hora = (d: Date) => fmtHora.format(d).replace(":00", "h").replace(":", "h");
export const dataHora = (d: Date) => `${fmtData.format(d)} ${fmtHora.format(d)}`;

export type PrazoInfo = { dias: number | null; texto: string; data: string; nivel: "u" | "w" | "" };

export function prazo(d: Date | null | undefined, agora = new Date()): PrazoInfo {
  const dias = diasAte(d, agora);
  if (d == null || dias == null) return { dias: null, texto: "sem prazo", data: "—", nivel: "" };
  if (d.getTime() < agora.getTime()) return { dias, texto: "encerrada", data: dataCurta(d), nivel: "" };
  const nivel = dias <= 2 ? "u" : dias <= 7 ? "w" : "";
  const texto = dias === 0 ? "encerra hoje" : dias === 1 ? "amanhã" : `em ${dias} dias`;
  const data = dias === 0 ? `hoje ${hora(d)}` : dias === 1 ? `${dataCurta(d)} ${hora(d)}` : dataCurta(d);
  return { dias, texto, data, nivel };
}

/** Contagem regressiva para o cabeçalho do detalhe: "2 d 18 h". */
export function regressiva(d: Date | null | undefined, agora = new Date()): string | null {
  if (!d) return null;
  const ms = d.getTime() - agora.getTime();
  if (ms <= 0) return null;
  const h = Math.floor(ms / 3600000);
  return h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : `${h} h ${Math.floor((ms % 3600000) / 60000)} min`;
}

const nf = (min: number, max: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: min, maximumFractionDigits: max });
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function sig3(n: number): string {
  // três algarismos significativos: 2,07 · 38,5 · 214
  return n >= 100 ? nf(0, 0).format(n) : n >= 10 ? nf(0, 1).format(n) : nf(0, 2).format(n);
}

/** Valor abreviado para listas: R$ 2,07 mi · R$ 214 mil · R$ 850. */
export function moedaCurta(v: number | null | undefined): string {
  if (v == null || v === 0) return "Não informado";
  if (v >= 1e9) return `R$ ${sig3(v / 1e9)} bi`;
  if (v >= 1e6) return `R$ ${sig3(v / 1e6)} mi`;
  if (v >= 1e3) return `R$ ${sig3(v / 1e3)} mil`;
  return `R$ ${nf(0, 0).format(v)}`;
}

/** Valor completo para o detalhe: R$ 2.066.126,00. */
export function moeda(v: number | null | undefined): string {
  if (v == null || v === 0) return "Não informado";
  return brl.format(v).replace(/ /g, " ");
}

export function numero(v: number | null | undefined, casas = 0): string {
  if (v == null) return "—";
  return nf(0, casas).format(v);
}

/** População abreviada: 242 mil · 1,14 mi · 8 mil. */
export function pessoas(v: number | null | undefined): string {
  if (v == null) return "—";
  if (v >= 1e6) return `${sig3(v / 1e6)} mi`;
  if (v >= 1e3) return `${nf(0, 0).format(Math.round(v / 1e3))} mil`;
  return nf(0, 0).format(v);
}

export const FAIXAS_PORTE = [
  { id: 1, nome: "até 20 mil", min: 0, max: 20000 },
  { id: 2, nome: "20 a 50 mil", min: 20001, max: 50000 },
  { id: 3, nome: "50 a 100 mil", min: 50001, max: 100000 },
  { id: 4, nome: "100 a 500 mil", min: 100001, max: 500000 },
  { id: 5, nome: "acima de 500 mil", min: 500001, max: 1e9 },
];

export function faixaPorte(pop: number | null | undefined): string {
  if (pop == null) return "porte desconhecido";
  return FAIXAS_PORTE.find((f) => pop >= f.min && pop <= f.max)?.nome ?? "";
}

export function km(v: number | null | undefined): string {
  return v == null ? "— km" : `${nf(0, 0).format(v)} km`;
}

export function cnpj(c: string): string {
  return c.length === 14 ? c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : c;
}

/** Tempo relativo curto: "há 47 min", "há 3 h", "há 2 dias". */
export function haQuanto(d: Date | null | undefined, agora = new Date()): string {
  if (!d) return "nunca";
  const min = Math.max(0, Math.round((agora.getTime() - d.getTime()) / 60000));
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `há ${h} h`;
  return `há ${Math.floor(h / 24)} dias`;
}

export function duracao(ms: number | null | undefined): string {
  if (ms == null) return "—";
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export const STATUS = [
  { id: "nova", nome: "Nova" },
  { id: "interessante", nome: "Interessante" },
  { id: "em_analise", nome: "Em análise" },
  { id: "proposta_enviada", nome: "Proposta enviada" },
  { id: "ganha", nome: "Ganha" },
  { id: "perdida", nome: "Perdida" },
  { id: "descartada", nome: "Descartada" },
] as const;
export type StatusId = (typeof STATUS)[number]["id"];
export const nomeStatus = (s: string | null | undefined) => STATUS.find((x) => x.id === s)?.nome ?? "Nova";
export const ehStatus = (s: unknown): s is StatusId => STATUS.some((x) => x.id === s);

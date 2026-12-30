// Quais endereços podem servir a ferramenta. Na Vercel, só os cobertos pelo login da Vercel (Vercel Authentication):
// os endereços do time, que terminam em "-<time>.vercel.app" (deploy, branch e produção do time).
// O domínio curto de produção (ex.: licitacoes-delta.vercel.app) e domínios próprios ficam de fora,
// porque nesse modo de proteção eles não exigem login. O sufixo do time é deduzido de VERCEL_URL e
// VERCEL_BRANCH_URL (variáveis de sistema da Vercel); APP_URL não é usado, pois pode apontar para o domínio curto.
// Sem essas variáveis na Vercel, só o próprio endereço do deploy é aceito (falha fechada). Fora da Vercel, tudo é permitido.

export function naVercel(): boolean {
  return !!(process.env.VERCEL || process.env.VERCEL_ENV);
}

export function hostDaRequisicao(h: { get(n: string): string | null }): string {
  const bruto = h.get("host") || h.get("x-forwarded-host") || "";
  return bruto.split(",")[0].trim().toLowerCase().replace(/:\d+$/, "");
}

function sufixoDoTime(): string {
  const a = (process.env.VERCEL_URL ?? "").toLowerCase();
  const b = (process.env.VERCEL_BRANCH_URL ?? "").toLowerCase();
  if (!a.endsWith(".vercel.app") || !b.endsWith(".vercel.app")) return "";
  let i = 0;
  while (i < a.length && i < b.length && a[a.length - 1 - i] === b[b.length - 1 - i]) i++;
  const comum = a.slice(a.length - i);
  const traco = comum.indexOf("-");
  const sufixo = traco >= 0 ? comum.slice(traco) : "";
  // Exige ao menos "-x.vercel.app" para não aceitar qualquer *.vercel.app.
  return sufixo.length > "-.vercel.app".length ? sufixo : "";
}

export function hostPermitido(host: string): boolean {
  if (!naVercel()) return true;
  if (!host) return false;
  const proprio = (process.env.VERCEL_URL ?? "").toLowerCase();
  if (proprio && host === proprio) return true;
  const sufixo = sufixoDoTime();
  return !!sufixo && host.endsWith(sufixo);
}

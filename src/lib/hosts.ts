// Quais endereços podem servir a ferramenta. Na Vercel, só os cobertos pelo login da Vercel (Vercel Authentication):
// o APP_URL e os endereços do time ("<projeto>-<algo>-<time>.vercel.app"). O domínio curto de produção
// (ex.: licitacoes-delta.vercel.app) fica de fora, porque no plano Hobby ele não exige login.
// Sem APP_URL válido na Vercel, nada é permitido (falha fechada). Fora da Vercel (local, VPS), tudo é permitido.

export function naVercel(): boolean {
  return !!(process.env.VERCEL || process.env.VERCEL_ENV);
}

export function hostDaRequisicao(h: { get(n: string): string | null }): string {
  const bruto = h.get("host") || h.get("x-forwarded-host") || "";
  return bruto.split(",")[0].trim().toLowerCase().replace(/:\d+$/, "");
}

export function hostPermitido(host: string): boolean {
  if (!naVercel()) return true;
  let appHost = "";
  try {
    appHost = new URL(process.env.APP_URL ?? "").hostname.toLowerCase();
  } catch {}
  if (!appHost || !host) return false;
  if (host === appHost) return true;
  // Endereços do time terminam com o mesmo sufixo do APP_URL, ex.: "-denersonpinas-projects.vercel.app".
  if (appHost.endsWith(".vercel.app") && appHost.includes("-")) return host.endsWith(appHost.slice(appHost.indexOf("-")));
  return false;
}

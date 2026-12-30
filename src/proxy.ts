// Trava de domínio na Vercel: só atende os endereços cobertos pelo login da Vercel (Vercel Authentication).
// O domínio de produção curto (ex.: licitacoes-delta.vercel.app) não tem essa proteção no plano Hobby,
// então ele recebe 404 em vez de mostrar os dados. Fora da Vercel (local, VPS) nada muda.
import { NextResponse, type NextRequest } from "next/server";

export function proxy(req: NextRequest) {
  if (process.env.VERCEL !== "1") return NextResponse.next();
  // Os agendamentos do coletor são validados pelo CRON_SECRET na própria rota.
  if (req.nextUrl.pathname === "/api/coletor") return NextResponse.next();

  const host = (req.headers.get("host") ?? "").toLowerCase();
  let appHost = "";
  try {
    appHost = new URL(process.env.APP_URL ?? "").host.toLowerCase();
  } catch {}
  // Endereços do time na Vercel (produção e cada deploy) terminam com o mesmo sufixo, ex.: "-denersonpinas-projects.vercel.app".
  const sufixoTime = appHost.endsWith(".vercel.app") && appHost.includes("-") ? appHost.slice(appHost.indexOf("-")) : "";
  const permitido = !!appHost && (host === appHost || (!!sufixoTime && host.endsWith(sufixoTime)));
  if (permitido) return NextResponse.next();
  return new NextResponse("Não encontrado", { status: 404 });
}

export const config = {
  matcher: "/((?!_next/static|_next/image|favicon.ico).*)",
};

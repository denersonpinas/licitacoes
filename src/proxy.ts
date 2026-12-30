// Trava de domínio na Vercel (ver src/lib/hosts.ts). A autenticação (src/lib/auth.ts) aplica a mesma regra.
import { NextResponse, type NextRequest } from "next/server";
import { hostDaRequisicao, hostPermitido, naVercel } from "./lib/hosts";

export function proxy(req: NextRequest) {
  // Os agendamentos do coletor são validados pelo CRON_SECRET na própria rota.
  if (req.nextUrl.pathname === "/api/coletor") return NextResponse.next();
  if (hostPermitido(hostDaRequisicao(req.headers))) {
    const r = NextResponse.next();
    r.headers.set("x-radar-trava", naVercel() ? "permitido" : "fora-da-vercel");
    return r;
  }
  return new NextResponse("Não encontrado", { status: 404, headers: { "x-radar-trava": "bloqueado" } });
}

export const config = {
  matcher: "/((?!_next/static|_next/image|favicon.ico).*)",
};

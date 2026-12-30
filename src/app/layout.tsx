import type { Metadata } from "next";
import Link from "next/link";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import "./ds.css";
import "./globals.css";
import { NavLinks } from "@/components/cliente";
import { usuarioAtual } from "@/lib/auth";
import { ultimaAtualizacao } from "@/lib/consultas";
import { haQuanto } from "@/lib/format";
import { q1 } from "@/lib/db";
import { Card } from "@/components/ui";

const sans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex-sans", display: "swap" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex-mono", display: "swap" });

export const metadata: Metadata = { title: { default: "Radar SP", template: "%s · Radar SP" }, description: "Licitações municipais abertas a partir de São Carlos" };
export const dynamic = "force-dynamic";

const NAV: [string, string][] = [
  ["/", "Painel"],
  ["/licitacoes", "Licitações"],
  ["/oportunidades", "Oportunidades"],
  ["/alertas", "Alertas"],
  ["/admin/coleta", "Coleta"],
  ["/admin/config", "Configurações"],
];

async function Rodape() {
  const fim = await ultimaAtualizacao();
  const rodando = await q1<{ inicio: Date }>(`SELECT inicio FROM coleta_execucao WHERE job = 'varredura_abertas' AND status = 'rodando' ORDER BY inicio DESC LIMIT 1`);
  const minutos = fim ? (Date.now() - fim.getTime()) / 60000 : Infinity;
  const stale = minutos > 360;
  const texto = fim
    ? `${stale ? "Atenção: " : ""}Dados do PNCP atualizados ${haQuanto(fim)}`
    : rodando
      ? "Primeira coleta do PNCP em andamento: a lista ainda está incompleta"
      : "Atenção: nenhuma coleta completa do PNCP até agora";
  return (
    <div className={`foot${stale ? " stale" : ""}`} role="status">
      <span>{texto}</span>
      <span>{rodando && fim ? "Varredura em andamento" : "Fonte: PNCP · IBGE"}</span>
    </div>
  );
}

function SemBanco({ detalhe }: { detalhe: string }) {
  const local = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "");
  return (
    <div role="alert" style={{ maxWidth: 680 }}>
      <Card title="Não consegui conectar ao banco de dados">
        <div className="col" style={{ gap: 8 }}>
          {local ? (
            <p>
              O Postgres local não está rodando. Pare este servidor e rode <span className="mono">npm run dev</span>, que sobe o banco e o app juntos. Se preferir
              terminais separados, rode <span className="mono">npm run db:local</span> e deixe-o aberto.
            </p>
          ) : (
            <p>Confira se o serviço do banco está no ar e se a variável DATABASE_URL está correta.</p>
          )}
          <p className="small muted mono">{detalhe}</p>
        </div>
      </Card>
    </div>
  );
}

async function erroDoBanco(): Promise<string> {
  try {
    await q1(`SELECT 1`);
    return "";
  } catch (e) {
    const err = e as Error & { errors?: Error[] };
    return err.message || err.errors?.map((x) => x.message).join("; ") || String(e);
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let nome = "";
  let erroAcesso = "";
  const erroBanco = await erroDoBanco();
  if (!erroBanco) {
    try {
      nome = (await usuarioAtual()).nome;
    } catch (e) {
      erroAcesso = (e as Error).message;
    }
  }
  return (
    <html lang="pt-BR" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <div className="rl app">
          <header className="top">
            <Link href="/" className="brand">
              Radar SP
            </Link>
            <NavLinks itens={NAV} />
            <form action="/buscar" method="get" role="search">
              <input className="field" name="q" style={{ width: 260 }} placeholder="Nº PNCP, município ou objeto" aria-label="Busca global" />
            </form>
            {nome && <span className="usuario">{nome}</span>}
          </header>
          <main className="page">
            {erroBanco ? <SemBanco detalhe={erroBanco} /> : erroAcesso ? <div className="erro">{erroAcesso}</div> : children}
          </main>
          {!erroBanco && !erroAcesso && <Rodape />}
        </div>
      </body>
    </html>
  );
}

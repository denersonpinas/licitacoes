// Acesso: a ferramenta fica atrás do Cloudflare Access. A aplicação confere o token assinado
// (cabeçalho Cf-Access-Jwt-Assertion) contra as chaves públicas da equipe e cria o usuário no primeiro acesso.
// Sem CF_ACCESS_TEAM_DOMAIN configurado (desenvolvimento), entra-se como DEV_USER_EMAIL.
import crypto from "node:crypto";
import { headers } from "next/headers";
import { cache } from "react";
import { q, q1 } from "./db";
import { hostDaRequisicao, hostPermitido } from "./hosts";

export type Usuario = { id: number; email: string; nome: string; papel: "admin" | "equipe" };

type Jwk = crypto.JsonWebKey & { kid: string };
let chaves: { em: number; keys: Jwk[] } | null = null;

async function chavesCloudflare(dominio: string): Promise<Jwk[]> {
  if (chaves && Date.now() - chaves.em < 3600000) return chaves.keys;
  const r = await fetch(`https://${dominio}/cdn-cgi/access/certs`, { cache: "no-store" });
  if (!r.ok) throw new Error(`Não foi possível obter as chaves do Cloudflare Access (HTTP ${r.status})`);
  const j = (await r.json()) as { keys: Jwk[] };
  chaves = { em: Date.now(), keys: j.keys };
  return j.keys;
}

const b64url = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

/** Valida o JWT RS256 do Cloudflare Access e devolve o e-mail; null se inválido. */
export async function emailDoToken(token: string, dominio: string, aud: string): Promise<string | null> {
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) return null;
  const head = JSON.parse(b64url(h).toString()) as { alg: string; kid: string };
  const corpo = JSON.parse(b64url(p).toString()) as { email?: string; aud?: string | string[]; exp?: number; nbf?: number; iss?: string };
  if (head.alg !== "RS256") return null;
  const jwk = (await chavesCloudflare(dominio)).find((k) => k.kid === head.kid);
  if (!jwk) return null;
  const ok = crypto.verify("RSA-SHA256", Buffer.from(`${h}.${p}`), crypto.createPublicKey({ key: jwk, format: "jwk" }), b64url(s));
  if (!ok) return null;
  const agora = Date.now() / 1000;
  const auds = Array.isArray(corpo.aud) ? corpo.aud : [corpo.aud];
  if (!auds.includes(aud)) return null;
  if (corpo.exp && corpo.exp < agora) return null;
  if (corpo.nbf && corpo.nbf > agora + 60) return null;
  if (corpo.iss && corpo.iss !== `https://${dominio}`) return null;
  return corpo.email?.toLowerCase() ?? null;
}

function nomeDoEmail(email: string): string {
  const base = email.split("@")[0].split(/[._-]/)[0];
  return base.charAt(0).toUpperCase() + base.slice(1);
}

async function garantirUsuario(email: string): Promise<Usuario> {
  const existente = await q1<Usuario>(`SELECT id, email, nome, papel FROM usuario WHERE email = $1`, [email]);
  if (existente) return existente;
  const admins = (process.env.ADMIN_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const nenhum = !(await q1(`SELECT 1 FROM usuario LIMIT 1`));
  const papel = nenhum || admins.includes(email) ? "admin" : "equipe";
  const [u] = await q<Usuario>(
    `INSERT INTO usuario (email, nome, papel) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email RETURNING id, email, nome, papel`,
    [email, nomeDoEmail(email), papel],
  );
  return u;
}

/** Usuário da requisição atual (memoizado por requisição). Lança erro se não autenticado. */
export const usuarioAtual = cache(async (): Promise<Usuario> => {
  const dominio = process.env.CF_ACCESS_TEAM_DOMAIN;
  const h = await headers();
  if (!hostPermitido(hostDaRequisicao(h))) throw new Error("Acesso negado: use o endereço da ferramenta protegido pelo login.");
  if (dominio) {
    const aud = process.env.CF_ACCESS_AUD ?? "";
    const token = h.get("cf-access-jwt-assertion");
    const email = token ? await emailDoToken(token, dominio, aud) : null;
    if (!email) throw new Error("Acesso negado: token do Cloudflare Access ausente ou inválido.");
    return garantirUsuario(email);
  }
  if (process.env.NODE_ENV === "production" && process.env.PERMITIR_SEM_LOGIN !== "1") {
    throw new Error("Configure CF_ACCESS_TEAM_DOMAIN e CF_ACCESS_AUD (ou PERMITIR_SEM_LOGIN=1 só em teste).");
  }
  return garantirUsuario((process.env.DEV_USER_EMAIL ?? "dev@exemplo.com.br").toLowerCase());
});

export async function exigirAdmin(): Promise<Usuario> {
  const u = await usuarioAtual();
  if (u.papel !== "admin") throw new Error("Somente administradores podem alterar as configurações.");
  return u;
}

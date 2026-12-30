"use server";
// Ações de escrita das telas. Só as telas escrevem na camada interna (triagem, filtros, categorias, parâmetros).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { q, q1, tx } from "@/lib/db";
import { exigirAdmin, usuarioAtual } from "@/lib/auth";
import { ehStatus, nomeStatus, type StatusId } from "@/lib/format";
import { classificar, previaRegra } from "@/lib/classificar";
import { getParams, recalcularDistancias, setParam } from "@/lib/params";

type Campos = { status?: StatusId; responsavel_id?: number | null; valor_proposta?: number | null; notas?: string | null; motivo_descarte?: string | null };

const ROTULO: Record<keyof Campos, string> = {
  status: "status",
  responsavel_id: "responsável",
  valor_proposta: "valor da proposta",
  notas: "notas",
  motivo_descarte: "motivo do descarte",
};

async function nomeUsuario(id: number | null | undefined) {
  if (!id) return "ninguém";
  return (await q1<{ nome: string }>(`SELECT nome FROM usuario WHERE id = $1`, [id]))?.nome ?? `#${id}`;
}

async function texto(campo: keyof Campos, v: unknown): Promise<string | null> {
  if (v == null || v === "") return null;
  if (campo === "status") return nomeStatus(String(v));
  if (campo === "responsavel_id") return nomeUsuario(Number(v));
  if (campo === "valor_proposta") return Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return String(v);
}

/** Atualiza a triagem de uma licitação e registra no histórico quem mudou o quê. */
async function atualizarTriagem(licitacaoId: number, mud: Campos) {
  const u = await usuarioAtual();
  await tx(async (c) => {
    const atual = (await c.query(`SELECT status, responsavel_id, valor_proposta, notas, motivo_descarte FROM triagem WHERE licitacao_id = $1 FOR UPDATE`, [licitacaoId])).rows[0] as Campos | undefined;
    const antes: Campos = atual ?? { status: "nova", responsavel_id: null, valor_proposta: null, notas: null, motivo_descarte: null };
    const depois: Campos = { ...antes, ...mud };
    // Ao sair de "nova" sem responsável, quem triou assume.
    if (mud.status && mud.status !== "nova" && !depois.responsavel_id && mud.responsavel_id === undefined) depois.responsavel_id = u.id;
    if (depois.status !== "descartada") depois.motivo_descarte = null;
    await c.query(
      `INSERT INTO triagem (licitacao_id, status, responsavel_id, valor_proposta, notas, motivo_descarte, atualizado_em, atualizado_por)
       VALUES ($1, $2, $3, $4, $5, $6, now(), $7)
       ON CONFLICT (licitacao_id) DO UPDATE SET status = EXCLUDED.status, responsavel_id = EXCLUDED.responsavel_id,
         valor_proposta = EXCLUDED.valor_proposta, notas = EXCLUDED.notas, motivo_descarte = EXCLUDED.motivo_descarte,
         atualizado_em = now(), atualizado_por = EXCLUDED.atualizado_por`,
      [licitacaoId, depois.status, depois.responsavel_id ?? null, depois.valor_proposta ?? null, depois.notas ?? null, depois.motivo_descarte ?? null, u.id],
    );
    for (const k of Object.keys(ROTULO) as (keyof Campos)[]) {
      const a = antes[k] ?? null, d = depois[k] ?? null;
      if (String(a ?? "") === String(d ?? "")) continue;
      await c.query(`INSERT INTO triagem_historico (licitacao_id, usuario_id, campo, de, para) VALUES ($1, $2, $3, $4, $5)`, [
        licitacaoId, u.id, ROTULO[k], k === "notas" ? null : await texto(k, a), k === "notas" ? "editadas" : await texto(k, d),
      ]);
    }
  });
}

function revalidarListas(id?: number) {
  revalidatePath("/");
  revalidatePath("/licitacoes");
  revalidatePath("/oportunidades");
  if (id) revalidatePath(`/licitacoes/${id}`);
}

export async function mudarStatus(licitacaoId: number, status: string, motivo?: string): Promise<{ ok: boolean; erro?: string }> {
  if (!ehStatus(status)) return { ok: false, erro: "Status inválido." };
  if (status === "descartada" && !motivo?.trim()) return { ok: false, erro: "Informe o motivo do descarte." };
  await atualizarTriagem(licitacaoId, { status, ...(status === "descartada" ? { motivo_descarte: motivo!.trim().slice(0, 300) } : {}) });
  revalidarListas(licitacaoId);
  return { ok: true };
}

const numeroBR = (s: FormDataEntryValue | null): number | null => {
  const t = String(s ?? "").replace(/[R$\s]/g, "");
  if (!t) return null;
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  return isNaN(n) ? null : n;
};

export async function salvarTriagem(fd: FormData) {
  const id = Number(fd.get("licitacao_id"));
  const status = String(fd.get("status") ?? "");
  const motivo = String(fd.get("motivo_descarte") ?? "").trim();
  const mud: Campos = {
    responsavel_id: fd.get("responsavel_id") ? Number(fd.get("responsavel_id")) : null,
    valor_proposta: numeroBR(fd.get("valor_proposta")),
    notas: String(fd.get("notas") ?? "").trim() || null,
  };
  if (ehStatus(status)) {
    if (status === "descartada" && !motivo) redirect(`/licitacoes/${id}?erro=motivo#triagem`);
    mud.status = status;
    if (status === "descartada") mud.motivo_descarte = motivo.slice(0, 300);
  }
  await atualizarTriagem(id, mud);
  revalidarListas(id);
  redirect(`/licitacoes/${id}?salvo=1#triagem`);
}

export async function descartarEmMassa(fd: FormData) {
  const ids = fd.getAll("ids").map(Number).filter(Boolean);
  const motivo = String(fd.get("motivo") ?? "").trim();
  const volta = String(fd.get("volta") ?? "");
  const sep = volta ? "&" : "";
  if (!ids.length) redirect(`/licitacoes?${volta}${sep}aviso=nenhuma`);
  if (!motivo) redirect(`/licitacoes?${volta}${sep}aviso=motivo`);
  for (const id of ids) await atualizarTriagem(id, { status: "descartada", motivo_descarte: motivo.slice(0, 300) });
  revalidarListas();
  redirect(`/licitacoes?${volta}${sep}aviso=descartadas-${ids.length}`);
}

// ---------- filtros salvos e alertas ----------
export async function salvarFiltro(fd: FormData) {
  const u = await usuarioAtual();
  const nome = String(fd.get("nome") ?? "").trim().slice(0, 80) || "Filtro sem nome";
  const query = String(fd.get("query") ?? "").replace(/(^|&)(pag|aviso)=[^&]*/g, "").replace(/^&/, "");
  const alerta = fd.get("alerta") === "1";
  await q(`INSERT INTO filtro_salvo (usuario_id, nome, query, alerta) VALUES ($1, $2, $3, $4)`, [u.id, nome, query, alerta]);
  revalidatePath("/alertas");
  revalidatePath("/");
  redirect(`/licitacoes?${query}${query ? "&" : ""}aviso=${alerta ? "alerta" : "salvo"}`);
}

async function meuFiltro(id: number) {
  const u = await usuarioAtual();
  const f = await q1<{ id: number }>(`SELECT id FROM filtro_salvo WHERE id = $1 AND usuario_id = $2`, [id, u.id]);
  if (!f) throw new Error("Filtro não encontrado.");
}

export async function alternarAlerta(fd: FormData) {
  const id = Number(fd.get("id"));
  await meuFiltro(id);
  await q(`UPDATE filtro_salvo SET alerta = NOT alerta WHERE id = $1`, [id]);
  revalidatePath("/alertas");
}

export async function renomearFiltro(fd: FormData) {
  const id = Number(fd.get("id"));
  await meuFiltro(id);
  const nome = String(fd.get("nome") ?? "").trim().slice(0, 80);
  if (nome) await q(`UPDATE filtro_salvo SET nome = $2 WHERE id = $1`, [id, nome]);
  revalidatePath("/alertas");
  redirect("/alertas");
}

export async function excluirFiltro(fd: FormData) {
  const id = Number(fd.get("id"));
  await meuFiltro(id);
  await q(`DELETE FROM filtro_salvo WHERE id = $1`, [id]);
  revalidatePath("/alertas");
  revalidatePath("/");
}

// ---------- configurações (somente admin) ----------
const termos = (s: FormDataEntryValue | null) =>
  [...new Set(String(s ?? "").split(/[,;\n]/).map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 200);

export async function previaCategoria(incluir: string, excluir: string) {
  await usuarioAtual();
  return previaRegra(termos(incluir), termos(excluir));
}

export async function salvarCategoria(fd: FormData) {
  await exigirAdmin();
  const id = fd.get("id") ? Number(fd.get("id")) : null;
  const nome = String(fd.get("nome") ?? "").trim().slice(0, 60);
  if (!nome) redirect(`/admin/config?${id ? `cat=${id}&` : ""}erro=nome`);
  const inc = termos(fd.get("incluir"));
  const exc = termos(fd.get("excluir"));
  const ativa = fd.get("ativa") === "1";
  let novoId = id;
  try {
    if (id) await q(`UPDATE categoria SET nome = $2, incluir = $3, excluir = $4, ativa = $5 WHERE id = $1`, [id, nome, inc, exc, ativa]);
    else novoId = (await q1<{ id: number }>(`INSERT INTO categoria (nome, incluir, excluir, ativa) VALUES ($1, $2, $3, $4) RETURNING id`, [nome, inc, exc, ativa]))!.id;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") redirect(`/admin/config?${id ? `cat=${id}&` : ""}erro=duplicada`);
    throw e;
  }
  await classificar();
  revalidatePath("/", "layout");
  redirect(`/admin/config?cat=${novoId}&salvo=categoria`);
}

export async function excluirCategoria(fd: FormData) {
  await exigirAdmin();
  await q(`DELETE FROM categoria WHERE id = $1`, [Number(fd.get("id"))]);
  revalidatePath("/", "layout");
  redirect(`/admin/config?salvo=excluida`);
}

export async function salvarParametros(fd: FormData) {
  await exigirAdmin();
  const p = await getParams();
  const n = (k: string, min: number, max: number, padrao: number) => {
    const v = numeroBR(fd.get(k));
    return v == null || v < min || v > max ? padrao : v;
  };
  const origemIbge = Number(fd.get("origem_ibge"));
  if (origemIbge && origemIbge !== p.origem.ibge) {
    const m = await q1<{ nome: string; lat: number; lon: number }>(`SELECT nome, lat, lon FROM municipio WHERE ibge = $1`, [origemIbge]);
    if (m) await setParam("origem", { nome: m.nome, ibge: origemIbge, lat: m.lat, lon: m.lon });
  }
  await setParam("raio_padrao_km", Math.round(n("raio_padrao_km", 10, 700, p.raio_padrao_km)));
  await setParam("raio_detalhamento_km", Math.round(n("raio_detalhamento_km", 10, 700, p.raio_detalhamento_km)));
  await setParam("frete_por_km", n("frete_por_km", 0, 100, p.frete_por_km));
  await setParam("fator_estrada", n("fator_estrada", 1, 3, p.fator_estrada));
  await setParam("velocidade_media_kmh", n("velocidade_media_kmh", 10, 150, p.velocidade_media_kmh));
  await recalcularDistancias();
  revalidatePath("/", "layout");
  redirect(`/admin/config?salvo=parametros`);
}

export async function mudarPapel(fd: FormData) {
  const eu = await exigirAdmin();
  const id = Number(fd.get("id"));
  const papel = fd.get("papel") === "admin" ? "admin" : "equipe";
  if (id === eu.id && papel !== "admin") redirect(`/admin/config?erro=proprio-papel`);
  await q(`UPDATE usuario SET papel = $2 WHERE id = $1`, [id, papel]);
  revalidatePath("/admin/config");
}

export async function renomearUsuario(fd: FormData) {
  const eu = await usuarioAtual();
  const id = Number(fd.get("id"));
  if (id !== eu.id && eu.papel !== "admin") throw new Error("Sem permissão.");
  const nome = String(fd.get("nome") ?? "").trim().slice(0, 60);
  if (nome) await q(`UPDATE usuario SET nome = $2 WHERE id = $1`, [id, nome]);
  revalidatePath("/", "layout");
}

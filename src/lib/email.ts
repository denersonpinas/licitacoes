// Envio de e-mail pela API do Resend. Sem RESEND_API_KEY, apenas registra no log (desenvolvimento).
export type Email = { para: string[]; assunto: string; html: string; texto?: string };

export async function enviarEmail(e: Email): Promise<{ ok: boolean; id?: string; erro?: string; simulado?: boolean }> {
  const chave = process.env.RESEND_API_KEY;
  if (!chave) {
    console.log(`[email simulado] para ${e.para.join(", ")}: ${e.assunto}`);
    return { ok: true, simulado: true };
  }
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${chave}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? "Radar SP <alertas@exemplo.com.br>",
        to: e.para,
        subject: e.assunto,
        html: e.html,
        text: e.texto,
      }),
    });
    const j = (await r.json().catch(() => ({}))) as { id?: string; message?: string };
    return r.ok ? { ok: true, id: j.id } : { ok: false, erro: j.message ?? `HTTP ${r.status}` };
  } catch (err) {
    return { ok: false, erro: (err as Error).message };
  }
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** E-mails que recebem avisos de falha da coleta: ADMIN_EMAILS ou, na falta, os usuários admin. */
export async function destinatariosAdmin(): Promise<string[]> {
  const env = (process.env.ADMIN_EMAILS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (env.length) return env;
  const { q } = await import("./db");
  return (await q<{ email: string }>(`SELECT email FROM usuario WHERE papel = 'admin'`)).map((r) => r.email);
}

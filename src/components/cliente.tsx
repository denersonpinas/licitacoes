"use client";
// Componentes interativos (cliente). Todo o resto é renderizado no servidor.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { mudarStatus, previaCategoria } from "@/app/acoes";
import { STATUS } from "@/lib/format";

export function NavLinks({ itens }: { itens: [string, string][] }) {
  const p = usePathname();
  return (
    <nav className="nav" aria-label="Principal">
      {itens.map(([href, nome]) => {
        const atual = href === "/" ? p === "/" : p === href || p.startsWith(href + "/");
        return (
          <Link key={href} href={href} aria-current={atual ? "page" : undefined}>
            {nome}
          </Link>
        );
      })}
    </nav>
  );
}

/** Seletor de status de triagem, editável na própria linha. Descartada pede o motivo. */
export function TriagemSelect({ id, status, resp, compacto }: { id: number; status: string; resp?: string | null; compacto?: boolean }) {
  const [valor, setValor] = useState(status);
  const [pedindoMotivo, setPedindoMotivo] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");
  const [pend, start] = useTransition();
  const router = useRouter();

  function salvar(s: string, m?: string) {
    start(async () => {
      const r = await mudarStatus(id, s, m);
      if (!r.ok) setErro(r.erro ?? "Não foi possível salvar.");
      else {
        setErro("");
        setPedindoMotivo(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="stack" style={{ minWidth: compacto ? undefined : 150 }}>
      <select
        className="field"
        aria-label="Status de triagem"
        value={pedindoMotivo ? "descartada" : valor}
        disabled={pend}
        onChange={(e) => {
          const s = e.target.value;
          if (s === "descartada") {
            setPedindoMotivo(true);
            return;
          }
          setPedindoMotivo(false);
          setValor(s);
          salvar(s);
        }}
      >
        {STATUS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nome}
          </option>
        ))}
      </select>
      {resp !== undefined && !pedindoMotivo && <div className="small muted">{resp || "sem responsável"}</div>}
      {pedindoMotivo && (
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input
            className="field"
            placeholder="Motivo do descarte"
            aria-label="Motivo do descarte"
            value={motivo}
            autoFocus
            onChange={(e) => setMotivo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                salvar("descartada", motivo);
              }
              if (e.key === "Escape") setPedindoMotivo(false);
            }}
            style={{ width: 150 }}
          />
          <button type="button" className="btn" disabled={pend || !motivo.trim()} onClick={() => salvar("descartada", motivo)}>
            Descartar
          </button>
        </div>
      )}
      {erro && <div className="small" style={{ color: "var(--urgent)" }}>{erro}</div>}
    </div>
  );
}

/** Formulário GET que se envia sozinho quando um filtro muda (texto e números esperam a digitação parar). */
export function FormFiltros({ id, children, className, ariaLabel }: { id: string; children: ReactNode; className?: string; ariaLabel?: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enviar = () => {
    const f = ref.current;
    if (!f) return;
    const pag = f.querySelector<HTMLInputElement>("input[name=pag]");
    if (pag) pag.value = "1";
    f.requestSubmit();
  };
  return (
    <form
      id={id}
      ref={ref}
      className={className}
      aria-label={ariaLabel}
      action="/licitacoes"
      method="get"
      onChange={(e) => {
        const alvo = e.target as unknown as HTMLInputElement;
        if (timer.current) clearTimeout(timer.current);
        const digitando = alvo.type === "text" || alvo.type === "search" || alvo.type === "number" || alvo.inputMode === "decimal";
        timer.current = setTimeout(enviar, digitando ? 700 : alvo.type === "range" ? 350 : 0);
      }}
      onSubmit={(e) => {
        // Remove campos vazios ou padrão para a URL ficar curta e copiável.
        const f = e.currentTarget;
        for (const el of Array.from(f.elements) as HTMLInputElement[]) {
          if (!el.name) continue;
          const padrao = el.dataset.padrao;
          // Campo oculto que só vale quando a caixa de mesmo nome está desmarcada (ex.: ni=0).
          const espelho = el.dataset.espelho;
          if (espelho && f.querySelector<HTMLInputElement>(`input[type=checkbox][name=${espelho}]`)?.checked) el.disabled = true;
          if (el.type === "checkbox" && !el.checked) continue;
          if (el.value === "" || (padrao !== undefined && el.value === padrao)) el.disabled = true;
        }
        setTimeout(() => (Array.from(f.elements) as HTMLInputElement[]).forEach((el) => (el.disabled = false)), 0);
      }}
    >
      {children}
    </form>
  );
}

export function RaioSlider({ valor, padrao, form }: { valor: number; padrao: number; form?: string }) {
  const [v, setV] = useState(valor);
  useEffect(() => setV(valor), [valor]);
  return (
    <label className="l">
      Raio: {v} km (linha reta)
      <input type="range" name="raio" min={25} max={500} step={25} value={v} data-padrao={String(padrao)} form={form} onChange={(e) => setV(Number(e.target.value))} />
    </label>
  );
}

// ---------- quadro de oportunidades ----------
export type Cartao = { id: number; status: string; conteudo: ReactNode };

export function Quadro({ lanes, cartoes }: { lanes: { id: string; nome: string }[]; cartoes: Cartao[] }) {
  const [over, setOver] = useState("");
  const [lista, setLista] = useState(cartoes);
  const [descartando, setDescartando] = useState<number | null>(null);
  const [motivo, setMotivo] = useState("");
  const [msg, setMsg] = useState("");
  const [pend, start] = useTransition();
  const router = useRouter();
  useEffect(() => setLista(cartoes), [cartoes]);

  function mover(id: number, para: string, m?: string) {
    if (para === "descartada" && !m) {
      setDescartando(id);
      setMotivo("");
      return;
    }
    const antes = lista;
    setLista(lista.map((c) => (c.id === id ? { ...c, status: para } : c)));
    start(async () => {
      const r = await mudarStatus(id, para, m);
      if (!r.ok) {
        setLista(antes);
        setMsg(r.erro ?? "Não foi possível mover.");
      } else {
        setMsg(para === "descartada" ? "Descartada." : "");
        setDescartando(null);
        router.refresh();
      }
    });
  }
  const dnd = (nome: string) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(nome);
    },
    onDragLeave: () => setOver(""),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setOver("");
      mover(Number(e.dataTransfer.getData("text")), nome);
    },
  });

  return (
    <>
      {msg && <div className="notice info" role="status">{msg}</div>}
      {descartando != null && (
        <div className="notice" role="dialog" aria-label="Motivo do descarte">
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (motivo.trim()) mover(descartando, "descartada", motivo.trim());
            }}
          >
            <span>Motivo do descarte:</span>
            <input className="field" autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-label="Motivo do descarte" style={{ width: 280 }} />
            <button className="btn" type="submit" disabled={!motivo.trim() || pend}>
              Descartar
            </button>
            <button className="btn ghost" type="button" onClick={() => setDescartando(null)}>
              Cancelar
            </button>
          </form>
        </div>
      )}
      <div className="board">
        {lanes.map((l) => {
          const cs = lista.filter((c) => c.status === l.id);
          return (
            <section key={l.id} className={`lane${over === l.id ? " over" : ""}`} aria-label={l.nome} {...dnd(l.id)}>
              <div className="head">
                <h2>{l.nome}</h2>
                <span className="small muted">{cs.length}</span>
              </div>
              {cs.map((c) => (
                <article key={c.id} className="kcard" draggable onDragStart={(e) => e.dataTransfer.setData("text", String(c.id))}>
                  {c.conteudo}
                  <select className="field" aria-label="Mover para" value={c.status} disabled={pend} onChange={(e) => mover(c.id, e.target.value)}>
                    {lanes.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.nome}
                      </option>
                    ))}
                    <option value="descartada">Descartada</option>
                    <option value="nova">Voltar para Nova</option>
                  </select>
                </article>
              ))}
            </section>
          );
        })}
      </div>
      <div className={`drop${over === "descartada" ? " over" : ""}`} {...dnd("descartada")}>
        Arraste aqui para descartar (pede o motivo)
      </div>
    </>
  );
}

// ---------- prévia ao vivo da regra de categoria ----------
export function EditorRegra({ incluir, excluir }: { incluir: string; excluir: string }) {
  const [inc, setInc] = useState(incluir);
  const [exc, setExc] = useState(excluir);
  const [r, setR] = useState<{ n: number; exemplos: string[] } | null>(null);
  const [carregando, setCarregando] = useState(false);
  useEffect(() => {
    setCarregando(true);
    const t = setTimeout(async () => {
      try {
        setR(await previaCategoria(inc, exc));
      } finally {
        setCarregando(false);
      }
    }, 500);
    return () => clearTimeout(t);
  }, [inc, exc]);
  return (
    <>
      <label className="col" style={{ gap: 4 }}>
        Termos que incluem <span className="small muted">Separados por vírgula. Casam palavras inteiras, sem acento.</span>
        <textarea className="field" name="incluir" rows={3} value={inc} onChange={(e) => setInc(e.target.value)} />
      </label>
      <label className="col" style={{ gap: 4 }}>
        Termos que excluem
        <textarea className="field" name="excluir" rows={2} value={exc} onChange={(e) => setExc(e.target.value)} />
      </label>
      <div className="notice info" role="status" aria-live="polite">
        {carregando || !r ? "Calculando a prévia…" : `Prévia ao vivo: esta regra pega ${r.n} ${r.n === 1 ? "licitação aberta" : "licitações abertas"} hoje.`}
        {r && !carregando && r.exemplos.length > 0 && (
          <ul className="small" style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {r.exemplos.map((e, i) => (
              <li key={i}>{e.length > 140 ? e.slice(0, 140) + "…" : e}</li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/** Marca/desmarca todas as caixas de seleção de um formulário. */
export function MarcarTodas({ form }: { form: string }) {
  return (
    <input
      type="checkbox"
      aria-label="Selecionar todas"
      onChange={(e) => {
        document.querySelectorAll<HTMLInputElement>(`#${form} input[name=ids]`).forEach((c) => (c.checked = e.target.checked));
      }}
    />
  );
}

/** Seletor de ordenação ligado ao formulário de filtros (fica fora dele no layout). */
export function Ordenar({ valor, form }: { valor: string; form: string }) {
  return (
    <select
      className="field"
      name="ord"
      form={form}
      defaultValue={valor}
      aria-label="Ordenar por"
      data-padrao="enc"
      onChange={() => document.querySelector<HTMLFormElement>(`#${form}`)?.requestSubmit()}
    >
      <option value="enc">Ordenar: encerramento (mais próximo)</option>
      <option value="dist">Ordenar: distância</option>
      <option value="valor">Ordenar: valor</option>
      <option value="pub">Ordenar: publicação (mais recente)</option>
    </select>
  );
}

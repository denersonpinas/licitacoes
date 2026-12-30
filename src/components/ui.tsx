// Componentes do design system (Radar SP) em versão servidor.
import Link from "next/link";
import type { ReactNode } from "react";
import { faixaPorte, km, moedaCurta, pessoas, prazo, type PrazoInfo } from "@/lib/format";

export function Prazo({ data, info, extra }: { data?: Date | null; info?: PrazoInfo; extra?: string }) {
  const p = info ?? prazo(data);
  return (
    <span className={`prazo ${p.nivel}`}>
      {p.nivel === "u" ? "! " : ""}
      {p.texto}
      <span>{extra ?? p.data}</span>
    </span>
  );
}

/** Município sempre com distância por estrada e porte. */
export function Municipio({ nome, estradaKm, populacao }: { nome: string; estradaKm: number | null; populacao: number | null }) {
  return (
    <div>
      <div>{nome}</div>
      <div className="small muted nowrap">
        {km(estradaKm)} · {pessoas(populacao)} hab.
      </div>
    </div>
  );
}

export function Valor({ v }: { v: number | null }) {
  return v ? <span className="nowrap">{moedaCurta(v)}</span> : <span className="muted small">Não informado</span>;
}

export function Kpi({ rotulo, valor, nota, href }: { rotulo: string; valor: ReactNode; nota?: string; href?: string }) {
  const corpo = (
    <>
      <span className="small muted">{rotulo}</span>
      <b>{valor}</b>
      {nota && <span className="small muted">{nota}</span>}
    </>
  );
  return href ? (
    <Link className="kpi" href={href}>
      {corpo}
    </Link>
  ) : (
    <div className="kpi" style={{ cursor: "default" }}>
      {corpo}
    </div>
  );
}

export function Card({ title, extra, flush, children, style }: { title?: ReactNode; extra?: ReactNode; flush?: boolean; children: ReactNode; style?: React.CSSProperties }) {
  return (
    <section className={`card${flush ? " flush" : ""}`} style={style}>
      {title && (
        <div className="ch">
          <h2>{title}</h2>
          {extra}
        </div>
      )}
      {children}
    </section>
  );
}

export function Head({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="head">
      <div>
        <h1>{title}</h1>
        {sub && <p className="muted small">{sub}</p>}
      </div>
      {children && <div className="row">{children}</div>}
    </div>
  );
}

export function DL({ d }: { d: [string, ReactNode][] }) {
  return (
    <dl>
      {d.map(([k, v]) => [<dt key={k}>{k}</dt>, <dd key={k + "v"}>{v}</dd>])}
    </dl>
  );
}

/** Link de saída: diz o destino, abre em nova aba. */
export function Saida({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children} ↗
    </a>
  );
}

/** Destaca o termo buscado no texto (sem acento e sem diferenciar maiúsculas). */
export function Destaque({ texto, termo }: { texto: string; termo?: string }) {
  if (!termo) return <>{texto}</>;
  // Um caractere de saída por caractere de entrada, para os índices valerem no texto original.
  const norm = (s: string) => s.split("").map((c) => c.normalize("NFD")[0].toLowerCase()).join("");
  const t = norm(termo.trim());
  if (!t) return <>{texto}</>;
  const i = norm(texto).indexOf(t);
  if (i < 0) return <>{texto}</>;
  return (
    <>
      {texto.slice(0, i)}
      <mark>{texto.slice(i, i + t.length)}</mark>
      {texto.slice(i + t.length)}
    </>
  );
}

export { faixaPorte };

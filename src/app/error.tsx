"use client";

// Erro inesperado numa página. Em produção o Next.js esconde a mensagem; o código (digest) liga o aviso ao log do servidor.
export default function Erro({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card" role="alert" style={{ maxWidth: 680, padding: 16 }}>
      <p style={{ fontWeight: 600 }}>Algo deu errado ao montar esta página.</p>
      <p className="small muted" style={{ marginTop: 8 }}>
        {error.message || "Veja o terminal do servidor para o detalhe."}
        {error.digest && <span className="mono"> · código {error.digest}</span>}
      </p>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn" onClick={reset} type="button">
          Tentar de novo
        </button>
      </div>
    </div>
  );
}

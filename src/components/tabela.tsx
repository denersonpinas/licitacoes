import Link from "next/link";
import type { LinhaLicitacao } from "@/lib/consultas";
import { MODALIDADE_CURTA } from "@/coletor/pncp";
import { Destaque, Municipio, Prazo, Valor } from "./ui";
import { MarcarTodas, TriagemSelect } from "./cliente";

/** Tabela de licitações: prazo, município, objeto, modalidade, valor, frete e triagem. */
export function TabelaLicitacoes({
  rows,
  q,
  compacto,
  form,
  fretePorKm,
  volta,
}: {
  rows: LinhaLicitacao[];
  q?: string;
  compacto?: boolean;
  form?: string; // id do formulário de seleção (ativa as caixas de seleção)
  fretePorKm?: number;
  volta?: string; // query da lista, para o detalhe voltar com os filtros
}) {
  const link = (id: number) => `/licitacoes/${id}${volta ? `?v=${encodeURIComponent(volta)}` : ""}`;
  return (
    <div style={{ overflowX: "auto" }}>
      <table>
        <thead>
          <tr>
            {form && (
              <th>
                <MarcarTodas form={form} />
              </th>
            )}
            <th>Encerra</th>
            <th>Município</th>
            <th>Objeto</th>
            {!compacto && <th>Modalidade</th>}
            <th className="num">Valor est.</th>
            {!compacto && <th className="num">Frete</th>}
            {!compacto && <th>Triagem</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.id}>
              {form && (
                <td>
                  <input type="checkbox" name="ids" value={l.id} form={form} aria-label={`Selecionar ${l.municipio}`} />
                </td>
              )}
              <td>
                <Prazo data={l.data_encerramento} />
              </td>
              <td>
                <Municipio nome={l.municipio} estradaKm={l.distancia_estrada_km} populacao={l.populacao} />
              </td>
              <td>
                <div style={{ minWidth: 190 }}>
                  <Link href={link(l.id)} className="link-ink obj" title={l.objeto}>
                    <Destaque texto={l.objeto} termo={q} />
                  </Link>
                  {(l.categorias.length > 0 || l.exclusiva_me) && (
                    <div className="row">
                      {l.categorias.map((c) => (
                        <span className="tag" key={c}>
                          {c}
                        </span>
                      ))}
                      {l.exclusiva_me && <span className="tag" title="Tem itens exclusivos para ME/EPP">ME/EPP</span>}
                    </div>
                  )}
                </div>
              </td>
              {!compacto && (
                <td className="nowrap">
                  {MODALIDADE_CURTA[l.modalidade_id] ?? l.modalidade_nome}
                  {l.srp && (
                    <div>
                      <span className="tag info" title="Registro de preços">
                        RP
                      </span>
                    </div>
                  )}
                </td>
              )}
              <td className="num">
                <Valor v={l.valor_estimado} />
              </td>
              {!compacto && (
                <td className="num" title="Ida e volta pela distância estimada por estrada">
                  {l.distancia_estrada_km != null && fretePorKm != null ? `R$ ${Math.round(l.distancia_estrada_km * 2 * fretePorKm).toLocaleString("pt-BR")}` : "—"}
                </td>
              )}
              {!compacto && (
                <td>
                  <TriagemSelect id={l.id} status={l.status} resp={l.responsavel} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

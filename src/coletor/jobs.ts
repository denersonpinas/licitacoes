// Jobs do coletor. Cada execução fica registrada em coleta_execucao (mostrada em /admin/coleta).
import { pool, q, q1, tx } from "../lib/db";
import { getParams, recalcularDistancias } from "../lib/params";
import { classificar } from "../lib/classificar";
import { destinatariosAdmin, enviarEmail, escapeHtml } from "../lib/email";
import { lerFiltros, resumoFiltros } from "../lib/filtros";
import { listarLicitacoes, type LinhaLicitacao } from "../lib/consultas";
import { km, moedaCurta, prazo, pessoas } from "../lib/format";
import * as pncp from "./pncp";

export type NomeJob =
  | "municipios_sync"
  | "varredura_abertas"
  | "detalhar_licitacao"
  | "classificar"
  | "fechar_encerradas"
  | "alertas_diarios"
  | "teste_contrato";

// ---------- registro de execuções ----------
async function iniciar(job: NomeJob, extra: { modalidade?: number; pagina?: number; mensagem?: string } = {}): Promise<number> {
  const r = await q1<{ id: number }>(
    `INSERT INTO coleta_execucao (job, modalidade, pagina, mensagem) VALUES ($1, $2, $3, $4) RETURNING id`,
    [job, extra.modalidade ?? null, extra.pagina ?? null, extra.mensagem ?? null],
  );
  return r!.id;
}
async function progresso(id: number, c: Partial<{ modalidade: number; pagina: number; total_paginas: number; novos: number; alterados: number; erros: number; mensagem: string }>) {
  const campos = Object.keys(c);
  if (!campos.length) return;
  await q(`UPDATE coleta_execucao SET ${campos.map((k, i) => `${k} = $${i + 2}`).join(", ")} WHERE id = $1`, [id, ...Object.values(c)]);
}
async function finalizar(id: number, status: "ok" | "erro" | "interrompida", mensagem?: string) {
  await q(`UPDATE coleta_execucao SET fim = now(), status = $2, mensagem = coalesce($3, mensagem) WHERE id = $1`, [id, status, mensagem ?? null]);
}

/** Na partida do coletor: execuções que ficaram "rodando" foram interrompidas por reinício. */
export async function marcarInterrompidas() {
  await q(`UPDATE coleta_execucao SET status = 'interrompida', fim = coalesce(fim, now()) WHERE status = 'rodando'`);
}

async function avisarFalha(assunto: string, detalhe: string) {
  const para = await destinatariosAdmin();
  if (!para.length) return console.warn(`[aviso] ${assunto}: ${detalhe}`);
  await enviarEmail({ para, assunto: `Radar SP: ${assunto}`, html: `<p>${escapeHtml(detalhe)}</p>`, texto: detalhe });
}

// ---------- municipios_sync ----------
const IBGE = "https://servicodados.ibge.gov.br/api";
const COORDS_CSV = "https://raw.githubusercontent.com/kelvins/municipios-brasileiros/main/csv/municipios.csv";

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} em ${url}`);
  return (await r.json()) as T;
}

type Agregado = { variavel: string; resultados: { series: { localidade: { id: string }; serie: Record<string, string> }[] }[] };
function serie(a: Agregado | undefined): Map<number, { ano: number; valor: number }> {
  const m = new Map<number, { ano: number; valor: number }>();
  for (const s of a?.resultados[0]?.series ?? []) {
    const anos = Object.keys(s.serie).sort();
    const ano = anos[anos.length - 1];
    const v = Number(s.serie[ano]);
    if (!isNaN(v)) m.set(Number(s.localidade.id), { ano: Number(ano), valor: v });
  }
  return m;
}

export async function municipiosSync(): Promise<string> {
  const id = await iniciar("municipios_sync");
  try {
    type Mun = { id: number; nome: string; "regiao-imediata"?: { nome: string } };
    const muns = await getJson<Mun[]>(`${IBGE}/v1/localidades/estados/SP/municipios`);
    const popArea = await getJson<Agregado[]>(`${IBGE}/v3/agregados/4714/periodos/2022/variaveis/93|6318?localidades=N6[N3[35]]`);
    const pib = await getJson<Agregado[]>(`${IBGE}/v3/agregados/5938/periodos/-1/variaveis/37?localidades=N6[N3[35]]`);
    const csv = await (await fetch(COORDS_CSV, { signal: AbortSignal.timeout(120000) })).text();
    const coords = new Map<number, [number, number]>();
    for (const linha of csv.split("\n").slice(1)) {
      const c = linha.split(",");
      if (c[5] === "35") coords.set(Number(c[0]), [Number(c[2]), Number(c[3])]);
    }
    const pop = serie(popArea.find((a) => a.variavel.startsWith("População")));
    const area = serie(popArea.find((a) => a.variavel.startsWith("Área")));
    const pibS = serie(pib[0]);
    let n = 0;
    await tx(async (c) => {
      for (const m of muns) {
        const co = coords.get(m.id);
        await c.query(
          `INSERT INTO municipio (ibge, nome, regiao_imediata, populacao, area_km2, pib_mil, pib_ano, lat, lon, atualizado_em)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
           ON CONFLICT (ibge) DO UPDATE SET nome = EXCLUDED.nome, regiao_imediata = EXCLUDED.regiao_imediata,
             populacao = coalesce(EXCLUDED.populacao, municipio.populacao), area_km2 = coalesce(EXCLUDED.area_km2, municipio.area_km2),
             pib_mil = coalesce(EXCLUDED.pib_mil, municipio.pib_mil), pib_ano = coalesce(EXCLUDED.pib_ano, municipio.pib_ano),
             lat = coalesce(EXCLUDED.lat, municipio.lat), lon = coalesce(EXCLUDED.lon, municipio.lon), atualizado_em = now()`,
          [m.id, m.nome, m["regiao-imediata"]?.nome ?? null, pop.get(m.id)?.valor ?? null, area.get(m.id)?.valor ?? null,
            pibS.get(m.id)?.valor ?? null, pibS.get(m.id)?.ano ?? null, co?.[0] ?? null, co?.[1] ?? null],
        );
        n++;
      }
    });
    await recalcularDistancias();
    const semCoord = muns.filter((m) => !coords.has(m.id)).length;
    const msg = `${n} municípios atualizados${semCoord ? `, ${semCoord} sem coordenadas` : ""}`;
    await progresso(id, { alterados: n });
    await finalizar(id, "ok", msg);
    return msg;
  } catch (e) {
    await finalizar(id, "erro", (e as Error).message);
    throw e;
  }
}

// ---------- varredura_abertas ----------
const ORDEM_MODALIDADES = [6, 8, 4, 5, 7, 12];

async function gravarContratacao(c: pncp.PncpContratacao, ibgesConhecidos: Set<number>): Promise<"novo" | "alterado" | "igual" | "ignorado"> {
  if (c.orgaoEntidade?.esferaId !== "M") return "ignorado";
  if (c.unidadeOrgao?.ufSigla && c.unidadeOrgao.ufSigla !== "SP") return "ignorado";
  const ibge = Number(c.unidadeOrgao?.codigoIbge);
  const hash = pncp.hashRegistro(c);
  const atual = await q1<{ id: number; hash: string }>(`SELECT id, hash FROM licitacao WHERE numero_controle = $1`, [c.numeroControlePNCP]);
  if (atual && atual.hash === hash) {
    await q(`UPDATE licitacao SET ultima_vez = now(), ausencias = 0, encerrada = false WHERE id = $1`, [atual.id]);
    return "igual";
  }
  const o = c.orgaoEntidade;
  await q(
    `INSERT INTO orgao (cnpj, razao_social, esfera, poder, ibge) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (cnpj) DO UPDATE SET razao_social = EXCLUDED.razao_social, esfera = EXCLUDED.esfera, poder = EXCLUDED.poder,
       ibge = coalesce(EXCLUDED.ibge, orgao.ibge), atualizado_em = now()`,
    [o.cnpj, o.razaoSocial, o.esferaId ?? null, o.poderId ?? null, ibgesConhecidos.has(ibge) ? ibge : null],
  );
  const valor = c.valorTotalEstimado && c.valorTotalEstimado > 0 ? c.valorTotalEstimado : null;
  const homolog = c.valorTotalHomologado && c.valorTotalHomologado > 0 ? c.valorTotalHomologado : null;
  const campos = [
    c.numeroControlePNCP, o.cnpj, c.anoCompra, c.sequencialCompra, c.numeroCompra ?? null, c.processo ?? null,
    ibgesConhecidos.has(ibge) ? ibge : null, c.unidadeOrgao?.codigoUnidade ?? null, c.unidadeOrgao?.nomeUnidade ?? null,
    c.modalidadeId, c.modalidadeNome ?? null, c.modoDisputaNome ?? null, c.tipoInstrumentoConvocatorioNome ?? null,
    (c.objetoCompra ?? "").trim(), c.informacaoComplementar?.trim() || null, valor, homolog, !!c.srp, c.situacaoCompraNome ?? null,
    c.amparoLegal?.nome ?? null, pncp.dataBrasilia(c.dataPublicacaoPncp), pncp.dataBrasilia(c.dataAberturaProposta),
    pncp.dataBrasilia(c.dataEncerramentoProposta), pncp.urlSistema(c.linkSistemaOrigem), hash, JSON.stringify(c),
  ];
  if (!atual) {
    await q(
      `INSERT INTO licitacao (numero_controle, cnpj, ano, sequencial, numero_compra, processo, ibge, unidade_codigo, unidade_nome,
         modalidade_id, modalidade_nome, modo_disputa, instrumento, objeto, informacao_complementar, valor_estimado, valor_homologado,
         srp, situacao, amparo_legal, data_publicacao, data_abertura, data_encerramento, link_sistema, hash, raw)
       VALUES (${campos.map((_, i) => `$${i + 1}`).join(", ")})`,
      campos,
    );
    return "novo";
  }
  await q(
    `UPDATE licitacao SET cnpj = $2, ano = $3, sequencial = $4, numero_compra = $5, processo = $6, ibge = $7, unidade_codigo = $8,
       unidade_nome = $9, modalidade_id = $10, modalidade_nome = $11, modo_disputa = $12, instrumento = $13, objeto = $14,
       informacao_complementar = $15, valor_estimado = $16, valor_homologado = $17, srp = $18, situacao = $19, amparo_legal = $20,
       data_publicacao = $21, data_abertura = $22, data_encerramento = $23, link_sistema = $24, hash = $25, raw = $26,
       ultima_vez = now(), ausencias = 0, encerrada = false, detalhado_em = NULL, detalhe_tentativas = 0
     WHERE numero_controle = $1`,
    campos,
  );
  return "alterado";
}

/** Varre as contratações abertas em SP por modalidade, retomando de onde uma execução interrompida parou. */
export async function varreduraAbertas(opts: { modalidades?: number[]; maxPaginas?: number; deveParar?: () => boolean } = {}): Promise<string> {
  const modalidades = opts.modalidades ?? ORDEM_MODALIDADES;
  const ibges = new Set((await q<{ ibge: number }>(`SELECT ibge FROM municipio`)).map((r) => r.ibge));
  if (!ibges.size) throw new Error("Tabela de municípios vazia: rode municipios_sync primeiro.");

  // Retomada: última varredura interrompida há menos de 6 h continua da modalidade e página onde parou.
  const anterior = await q1<{ id: number; inicio: Date; modalidade: number | null; pagina: number | null; mensagem: string | null }>(
    `SELECT id, inicio, modalidade, pagina, mensagem FROM coleta_execucao
      WHERE job = 'varredura_abertas' ORDER BY inicio DESC LIMIT 1`,
  );
  let iMod = 0;
  let pagIni = 1;
  let inicioCiclo = new Date();
  let retomada = "";
  const interrompida = await q1<{ id: number; inicio_ciclo: Date | null; inicio: Date; modalidade: number | null; pagina: number | null }>(
    `SELECT id, inicio, modalidade, pagina, (regexp_match(mensagem, 'ciclo:([0-9T:.\\-Z]+)'))[1]::timestamptz AS inicio_ciclo
       FROM coleta_execucao WHERE id = $1 AND status = 'interrompida' AND inicio > now() - interval '6 hours'`,
    [anterior?.id ?? 0],
  );
  if (!opts.modalidades && interrompida?.modalidade != null) {
    iMod = Math.max(0, modalidades.indexOf(interrompida.modalidade));
    pagIni = interrompida.pagina ?? 1;
    inicioCiclo = interrompida.inicio_ciclo ?? interrompida.inicio;
    retomada = ` (retomada da execução #${interrompida.id})`;
  }
  const id = await iniciar("varredura_abertas", { modalidade: modalidades[iMod], pagina: pagIni, mensagem: `ciclo:${inicioCiclo.toISOString()}${retomada}` });
  let novos = 0, alterados = 0, erros = 0, paginasComErro = 0;
  try {
    for (let i = iMod; i < modalidades.length; i++) {
      const mod = modalidades[i];
      let total = Infinity;
      for (let pag = i === iMod ? pagIni : 1; pag <= total; pag++) {
        if (opts.deveParar?.()) {
          await progresso(id, { modalidade: mod, pagina: pag, novos, alterados, erros });
          await finalizar(id, "interrompida", `ciclo:${inicioCiclo.toISOString()} parada para outro job`);
          return "interrompida";
        }
        if (opts.maxPaginas && pag > opts.maxPaginas) break;
        await progresso(id, { modalidade: mod, pagina: pag });
        let r: pncp.PncpPagina<pncp.PncpContratacao> | null;
        try {
          r = await pncp.propostasAbertas(mod, pag);
        } catch (e) {
          erros++;
          paginasComErro++;
          console.error(`[varredura] modalidade ${mod} página ${pag}: ${(e as Error).message}`);
          await progresso(id, { erros });
          if (total === Infinity) break; // sem saber o total, desiste desta modalidade
          continue;
        }
        if (!r || !r.data?.length) break;
        total = r.totalPaginas;
        for (const c of r.data) {
          try {
            const s = await gravarContratacao(c, ibges);
            if (s === "novo") novos++;
            else if (s === "alterado") alterados++;
          } catch (e) {
            erros++;
            console.error(`[varredura] ${c.numeroControlePNCP}: ${(e as Error).message}`);
          }
        }
        await progresso(id, { total_paginas: total, novos, alterados, erros });
        console.log(`[varredura] modalidade ${mod} página ${pag}/${total}: ${novos} novos, ${alterados} alterados`);
      }
    }
    // Ciclo completo e sem páginas perdidas: conta ausência de quem não apareceu.
    let msg = `${novos} novas, ${alterados} alteradas${retomada}`;
    if (!paginasComErro && !opts.maxPaginas && !opts.modalidades) {
      const r = await q1<{ n: number }>(
        `WITH u AS (UPDATE licitacao SET ausencias = ausencias + 1 WHERE NOT encerrada AND ultima_vez < $1 RETURNING 1)
         SELECT count(*)::int AS n FROM u`,
        [inicioCiclo],
      );
      msg += `; ${r?.n ?? 0} ausentes nesta varredura`;
    } else if (paginasComErro) msg += `; ${paginasComErro} páginas com erro (ausências não contadas)`;
    await finalizar(id, "ok", msg);
    return msg;
  } catch (e) {
    await progresso(id, { novos, alterados, erros });
    await finalizar(id, "erro", (e as Error).message);
    throw e;
  }
}

// ---------- detalhar_licitacao ----------
type Pendente = { id: number; cnpj: string; ano: number; sequencial: number; numero_controle: string };

export async function proximaParaDetalhar(): Promise<Pendente | undefined> {
  const p = await getParams();
  return q1<Pendente>(
    `SELECT l.id, l.cnpj, l.ano, l.sequencial, l.numero_controle FROM licitacao l JOIN municipio m ON m.ibge = l.ibge
      WHERE NOT l.encerrada AND l.detalhado_em IS NULL AND l.detalhe_tentativas < 5
        AND (l.data_encerramento IS NULL OR l.data_encerramento > now())
        AND m.distancia_reta_km <= $1
      ORDER BY l.data_encerramento ASC NULLS LAST, m.distancia_reta_km ASC LIMIT 1`,
    [p.raio_detalhamento_km],
  );
}

export async function filaDetalhamento(): Promise<number> {
  const p = await getParams();
  return (await q1<{ n: number }>(
    `SELECT count(*)::int AS n FROM licitacao l JOIN municipio m ON m.ibge = l.ibge
      WHERE NOT l.encerrada AND l.detalhado_em IS NULL AND l.detalhe_tentativas < 5
        AND (l.data_encerramento IS NULL OR l.data_encerramento > now()) AND m.distancia_reta_km <= $1`,
    [p.raio_detalhamento_km],
  ))!.n;
}

export async function detalhar(l: Pendente): Promise<void> {
  try {
    const its = await pncp.itens(l.cnpj, l.ano, l.sequencial);
    const arqs = await pncp.arquivos(l.cnpj, l.ano, l.sequencial);
    await tx(async (c) => {
      await c.query(`DELETE FROM item_licitacao WHERE licitacao_id = $1`, [l.id]);
      for (const i of its) {
        await c.query(
          `INSERT INTO item_licitacao (licitacao_id, numero, descricao, quantidade, unidade, valor_unitario, valor_total, material_servico,
             criterio_julgamento, beneficio, exclusivo_me, situacao)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) ON CONFLICT DO NOTHING`,
          [l.id, i.numeroItem, (i.descricao ?? "").trim(), i.quantidade ?? null, i.unidadeMedida ?? null,
            i.valorUnitarioEstimado || null, i.valorTotal || null, i.materialOuServico ?? null, i.criterioJulgamentoNome ?? null,
            i.tipoBeneficioNome ?? null, i.tipoBeneficio === 1, i.situacaoCompraItemNome ?? null],
        );
      }
      await c.query(`DELETE FROM arquivo WHERE licitacao_id = $1`, [l.id]);
      for (const a of arqs.filter((x) => x.statusAtivo !== false)) {
        await c.query(
          `INSERT INTO arquivo (licitacao_id, sequencial, titulo, tipo, url) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
          [l.id, a.sequencialDocumento, a.titulo ?? null, a.tipoDocumentoNome ?? null, a.url ?? a.uri ?? ""],
        );
      }
      await c.query(
        `UPDATE licitacao SET detalhado_em = now(), detalhe_erro = NULL, exclusiva_me = $2 WHERE id = $1`,
        [l.id, its.some((i) => i.tipoBeneficio === 1)],
      );
    });
    await classificar([l.id]);
  } catch (e) {
    await q(`UPDATE licitacao SET detalhe_tentativas = detalhe_tentativas + 1, detalhe_erro = $2 WHERE id = $1`, [l.id, (e as Error).message.slice(0, 500)]);
    throw e;
  }
}

/** Detalha licitações da fila até esvaziá-la, atingir o limite ou ser pedido para parar. */
export async function detalharLote(opts: { limite?: number; deveParar?: () => boolean } = {}): Promise<string> {
  let feitas = 0, erros = 0, id: number | null = null;
  try {
    for (;;) {
      if (opts.deveParar?.() || (opts.limite && feitas + erros >= opts.limite)) break;
      const l = await proximaParaDetalhar();
      if (!l) break;
      id ??= await iniciar("detalhar_licitacao");
      try {
        await detalhar(l);
        feitas++;
      } catch (e) {
        erros++;
        console.error(`[detalhar] ${l.numero_controle}: ${(e as Error).message}`);
      }
      await progresso(id, { novos: feitas, erros });
    }
    if (id) await finalizar(id, "ok", `${feitas} detalhadas${erros ? `, ${erros} com erro` : ""}`);
    return `${feitas} detalhadas, ${erros} erros`;
  } catch (e) {
    if (id) await finalizar(id, "erro", (e as Error).message);
    throw e;
  }
}

// ---------- classificar ----------
export async function classificarTudo(): Promise<string> {
  const id = await iniciar("classificar");
  try {
    const n = await classificar();
    await progresso(id, { novos: n });
    await finalizar(id, "ok", `${n} marcações de categoria`);
    return `${n} marcações`;
  } catch (e) {
    await finalizar(id, "erro", (e as Error).message);
    throw e;
  }
}

// ---------- fechar_encerradas ----------
export async function fecharEncerradas(): Promise<string> {
  const id = await iniciar("fechar_encerradas");
  try {
    const r = await q1<{ n: number }>(
      `WITH u AS (UPDATE licitacao SET encerrada = true
                   WHERE NOT encerrada AND ((data_encerramento IS NOT NULL AND data_encerramento < now()) OR ausencias >= 2)
                   RETURNING 1)
       SELECT count(*)::int AS n FROM u`,
    );
    await progresso(id, { alterados: r!.n });
    await finalizar(id, "ok", `${r!.n} marcadas como encerradas`);
    return `${r!.n} encerradas`;
  } catch (e) {
    await finalizar(id, "erro", (e as Error).message);
    throw e;
  }
}

// ---------- alertas_diarios ----------
function linhaEmail(l: LinhaLicitacao, appUrl: string): string {
  const p = prazo(l.data_encerramento);
  const cor = p.nivel === "u" ? "#a8201a" : p.nivel === "w" ? "#7a4d00" : "#17201c";
  return `<tr>
    <td style="padding:6px 8px;border-top:1px solid #d8dcd7;color:${cor};white-space:nowrap"><b>${p.nivel === "u" ? "! " : ""}${p.texto}</b><br><span style="font-size:12px">${p.data}</span></td>
    <td style="padding:6px 8px;border-top:1px solid #d8dcd7">${escapeHtml(l.municipio)}<br><span style="font-size:12px;color:#4b5751">${km(l.distancia_estrada_km)} · ${pessoas(l.populacao)} hab.</span></td>
    <td style="padding:6px 8px;border-top:1px solid #d8dcd7">${escapeHtml(l.objeto.slice(0, 220))}</td>
    <td style="padding:6px 8px;border-top:1px solid #d8dcd7;text-align:right;white-space:nowrap">${moedaCurta(l.valor_estimado)}</td>
    <td style="padding:6px 8px;border-top:1px solid #d8dcd7"><a href="${appUrl}/licitacoes/${l.id}" style="color:#0f5c63">Abrir</a></td></tr>`;
}

export async function alertasDiarios(): Promise<string> {
  const id = await iniciar("alertas_diarios");
  try {
    const p = await getParams();
    const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
    const cats = await q<{ id: number; nome: string }>(`SELECT id, nome FROM categoria`);
    const nomeCat = (c: string) => (c === "ativas" ? "Categorias ativas" : cats.find((x) => String(x.id) === c)?.nome ?? "Categoria");
    const filtros = await q<{ id: number; usuario_id: number; email: string; nome: string; query: string }>(
      `SELECT f.id, f.usuario_id, u.email, f.nome, f.query FROM filtro_salvo f JOIN usuario u ON u.id = f.usuario_id
        WHERE f.alerta ORDER BY f.usuario_id, f.id`,
    );
    const porUsuario = new Map<number, typeof filtros>();
    for (const f of filtros) porUsuario.set(f.usuario_id, [...(porUsuario.get(f.usuario_id) ?? []), f]);
    let enviados = 0, erros = 0;
    for (const [uid, fs] of porUsuario) {
      // Novas desde o último envio bem-sucedido (ou nas últimas 24 h) e ainda não enviadas a este usuário.
      const desde = (await q1<{ d: Date }>(
        `SELECT coalesce(max(enviado_em), now() - interval '1 day') AS d FROM alerta_envio WHERE usuario_id = $1 AND status IN ('enviado', 'sem novidades')`,
        [uid],
      ))!.d;
      const vistos = new Set<number>();
      const blocos: { nome: string; resumo: string; linhas: LinhaLicitacao[] }[] = [];
      for (const f of fs) {
        const fil = lerFiltros(new URLSearchParams(f.query), p.raio_padrao_km);
        fil.pag = 1;
        const linhas = (await listarLicitacoes(fil, {
          limite: 200,
          offset: 0,
          extraWhere: `l.primeira_vez > $X1 AND NOT EXISTS (SELECT 1 FROM alerta_enviada ae WHERE ae.usuario_id = $X2 AND ae.licitacao_id = l.id)`,
          extraParams: [desde, uid],
        })).filter((l) => !vistos.has(l.id));
        linhas.forEach((l) => vistos.add(l.id));
        if (linhas.length) blocos.push({ nome: f.nome, resumo: resumoFiltros(fil, nomeCat), linhas });
      }
      if (!vistos.size) {
        await q(`INSERT INTO alerta_envio (usuario_id, quantidade, status) VALUES ($1, 0, 'sem novidades')`, [uid]);
        continue;
      }
      const hoje = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }).format(new Date());
      const assunto = `${vistos.size} ${vistos.size === 1 ? "licitação nova" : "licitações novas"} nos seus filtros · ${hoje}`;
      const html = `<div style="font-family:'IBM Plex Sans','Segoe UI',sans-serif;font-size:14px;color:#17201c">
        ${blocos.map((b) => `<h2 style="font-size:15px;margin:16px 0 4px">${escapeHtml(b.nome)} (${b.linhas.length})</h2>
          <p style="font-size:12px;color:#4b5751;margin:0 0 8px">${escapeHtml(b.resumo)}</p>
          <table style="border-collapse:collapse;width:100%;font-size:13px"><tr style="background:#eceeeb;color:#4b5751;font-size:12px;text-align:left">
          <th style="padding:6px 8px">Encerra</th><th style="padding:6px 8px">Município</th><th style="padding:6px 8px">Objeto</th><th style="padding:6px 8px;text-align:right">Valor</th><th></th></tr>
          ${b.linhas.map((l) => linhaEmail(l, appUrl)).join("")}</table>`).join("")}
        <p style="font-size:12px;color:#4b5751;margin-top:16px">Para mudar o que recebe, abra <a href="${appUrl}/alertas" style="color:#0f5c63">Alertas e filtros salvos</a>.</p></div>`;
      const r = await enviarEmail({ para: [fs[0].email], assunto, html });
      const envio = await q1<{ id: number }>(
        `INSERT INTO alerta_envio (usuario_id, quantidade, status, erro) VALUES ($1, $2, $3, $4) RETURNING id`,
        [uid, vistos.size, r.ok ? "enviado" : "erro", r.erro ?? null],
      );
      if (r.ok) {
        enviados++;
        await q(
          `INSERT INTO alerta_enviada (usuario_id, licitacao_id, envio_id) SELECT $1, unnest($2::bigint[]), $3 ON CONFLICT DO NOTHING`,
          [uid, [...vistos], envio!.id],
        );
      } else erros++;
    }
    await progresso(id, { novos: enviados, erros });
    await finalizar(id, erros ? "erro" : "ok", `${enviados} e-mails enviados${erros ? `, ${erros} com erro` : ""}`);
    return `${enviados} e-mails`;
  } catch (e) {
    await finalizar(id, "erro", (e as Error).message);
    throw e;
  }
}

// ---------- teste_contrato ----------
function pegaCaminho(o: unknown, caminho: string): unknown {
  return caminho.split(".").reduce<unknown>((a, k) => (a && typeof a === "object" ? (a as Record<string, unknown>)[k] : undefined), o);
}

export async function testeContrato(): Promise<string> {
  const id = await iniciar("teste_contrato");
  try {
    const r = await pncp.propostasAbertas(6, 1, 10);
    if (!r?.data?.length) throw new Error("A consulta de propostas em aberto não devolveu registros.");
    if (typeof r.totalPaginas !== "number") throw new Error("Campo de paginação totalPaginas ausente.");
    const faltando = pncp.CAMPOS_CONTRATO.filter((c) => r.data.every((d) => pegaCaminho(d, c) === undefined));
    if (faltando.length) throw new Error(`Campos ausentes na resposta do PNCP: ${faltando.join(", ")}`);
    const x = r.data[0];
    const its = await pncp.itens(x.orgaoEntidade.cnpj, x.anoCompra, x.sequencialCompra);
    if (its.length && its[0].numeroItem === undefined) throw new Error("Campo numeroItem ausente nos itens.");
    await finalizar(id, "ok", `contrato conferido (${r.totalRegistros} pregões eletrônicos abertos em SP)`);
    return "ok";
  } catch (e) {
    await finalizar(id, "erro", (e as Error).message);
    await avisarFalha("o teste de contrato do PNCP falhou", (e as Error).message);
    throw e;
  }
}

export { avisarFalha };

export async function encerrarPool() {
  await pool().end();
}

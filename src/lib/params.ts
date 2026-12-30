import { q } from "./db";

export type Params = {
  origem: { nome: string; ibge: number; lat: number; lon: number };
  raio_padrao_km: number;
  raio_detalhamento_km: number;
  frete_por_km: number;
  fator_estrada: number;
  velocidade_media_kmh: number;
};

export const PARAMS_PADRAO: Params = {
  origem: { nome: "São Carlos", ibge: 3548906, lat: -22.0175, lon: -47.8908 },
  raio_padrao_km: 200,
  raio_detalhamento_km: 300,
  frete_por_km: 2.25,
  fator_estrada: 1.25,
  velocidade_media_kmh: 70,
};

export async function getParams(): Promise<Params> {
  const rows = await q<{ chave: string; valor: unknown }>(`SELECT chave, valor FROM parametro`);
  const p: Record<string, unknown> = { ...PARAMS_PADRAO };
  for (const r of rows) p[r.chave] = r.valor;
  return p as Params;
}

export async function setParam(chave: keyof Params, valor: unknown): Promise<void> {
  await q(
    `INSERT INTO parametro (chave, valor, atualizado_em) VALUES ($1, $2::jsonb, now())
     ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor, atualizado_em = now()`,
    [chave, JSON.stringify(valor)],
  );
}

/** Recalcula distâncias de todos os municípios a partir da origem e do fator de estrada atuais. */
export async function recalcularDistancias(p?: Params): Promise<void> {
  const par = p ?? (await getParams());
  // Origem ligada a um município: usa as coordenadas da sede do cadastro (assim a origem fica a 0 km).
  if (par.origem.ibge) {
    const [m] = await q<{ lat: number; lon: number; nome: string }>(`SELECT lat, lon, nome FROM municipio WHERE ibge = $1 AND lat IS NOT NULL`, [par.origem.ibge]);
    if (m && (m.lat !== par.origem.lat || m.lon !== par.origem.lon)) {
      par.origem = { ...par.origem, lat: m.lat, lon: m.lon, nome: m.nome };
      await setParam("origem", par.origem);
    }
  }
  await q(
    `UPDATE municipio SET
       distancia_reta_km = round(f_haversine_km($1, $2, lat, lon)::numeric, 1),
       distancia_estrada_km = round((f_haversine_km($1, $2, lat, lon) * $3)::numeric, 1)
     WHERE lat IS NOT NULL AND lon IS NOT NULL`,
    [par.origem.lat, par.origem.lon, par.fator_estrada],
  );
}

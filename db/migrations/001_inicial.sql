-- Radar SP: esquema inicial.
-- Três camadas: dados públicos (só o coletor escreve), dados internos (só as telas escrevem) e controle da coleta.

CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- unaccent não é IMMUTABLE; este invólucro permite usá-lo em índices e colunas geradas.
CREATE OR REPLACE FUNCTION f_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;

-- Texto normalizado para comparação de termos: minúsculo e sem acento.
CREATE OR REPLACE FUNCTION f_norm(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT lower(public.f_unaccent($1)) $$;

-- Distância em linha reta (km) pela fórmula de haversine.
CREATE OR REPLACE FUNCTION f_haversine_km(lat1 double precision, lon1 double precision, lat2 double precision, lon2 double precision)
  RETURNS double precision LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$
    SELECT 2 * 6371 * asin(sqrt(
      power(sin(radians(lat2 - lat1) / 2), 2) +
      cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lon2 - lon1) / 2), 2)))
  $$;

------------------------------------------------------------------
-- Camada pública
------------------------------------------------------------------
CREATE TABLE municipio (
  ibge                 integer PRIMARY KEY,
  nome                 text NOT NULL,
  regiao_imediata      text,
  populacao            integer,
  area_km2             numeric(12, 3),
  pib_mil              numeric(16, 0),     -- PIB a preços correntes, em mil reais
  pib_ano              integer,
  receita_prevista     numeric(16, 2),     -- SICONFI (fase 2 / carga anual)
  receita_ano          integer,
  lat                  double precision,
  lon                  double precision,
  distancia_reta_km    numeric(8, 1),
  distancia_estrada_km numeric(8, 1),      -- linha reta × fator de estrada até haver cálculo por rota
  atualizado_em        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX municipio_distancia_idx ON municipio (distancia_estrada_km);
CREATE INDEX municipio_nome_idx ON municipio USING gin (f_norm(nome) gin_trgm_ops);

CREATE TABLE orgao (
  cnpj          text PRIMARY KEY,
  razao_social  text NOT NULL,
  esfera        text,
  poder         text,
  ibge          integer REFERENCES municipio (ibge),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE licitacao (
  id                      bigserial PRIMARY KEY,
  numero_controle         text NOT NULL UNIQUE,      -- número de controle PNCP
  cnpj                    text NOT NULL REFERENCES orgao (cnpj),
  ano                     integer NOT NULL,
  sequencial              integer NOT NULL,
  numero_compra           text,
  processo                text,
  ibge                    integer REFERENCES municipio (ibge),
  unidade_codigo          text,
  unidade_nome            text,
  modalidade_id           integer NOT NULL,
  modalidade_nome         text,
  modo_disputa            text,
  instrumento             text,
  objeto                  text NOT NULL DEFAULT '',
  informacao_complementar text,
  valor_estimado          numeric(18, 2),            -- zero do PNCP vira nulo ("Não informado")
  valor_homologado        numeric(18, 2),
  srp                     boolean NOT NULL DEFAULT false,
  situacao                text,
  amparo_legal            text,
  data_publicacao         timestamptz,
  data_abertura           timestamptz,
  data_encerramento       timestamptz,
  link_sistema            text,
  exclusiva_me            boolean NOT NULL DEFAULT false, -- algum item exclusivo ME/EPP (após detalhar)
  primeira_vez            timestamptz NOT NULL DEFAULT now(),
  ultima_vez              timestamptz NOT NULL DEFAULT now(),
  ausencias               integer NOT NULL DEFAULT 0,  -- varreduras completas seguidas sem aparecer
  encerrada               boolean NOT NULL DEFAULT false,
  hash                    text NOT NULL,
  raw                     jsonb NOT NULL,
  detalhado_em            timestamptz,
  detalhe_tentativas      integer NOT NULL DEFAULT 0,
  detalhe_erro            text,
  busca                   tsvector GENERATED ALWAYS AS (
                            to_tsvector('portuguese', f_unaccent(coalesce(objeto, '') || ' ' || coalesce(informacao_complementar, '')))
                          ) STORED
);
CREATE INDEX licitacao_encerramento_idx ON licitacao (data_encerramento) WHERE NOT encerrada;
CREATE INDEX licitacao_modalidade_idx ON licitacao (modalidade_id);
CREATE INDEX licitacao_ibge_idx ON licitacao (ibge);
CREATE INDEX licitacao_primeira_vez_idx ON licitacao (primeira_vez);
CREATE INDEX licitacao_busca_idx ON licitacao USING gin (busca);
CREATE INDEX licitacao_objeto_trgm_idx ON licitacao USING gin (f_norm(objeto) gin_trgm_ops);
CREATE INDEX licitacao_fila_idx ON licitacao (data_encerramento) WHERE detalhado_em IS NULL AND NOT encerrada;

CREATE TABLE item_licitacao (
  licitacao_id        bigint NOT NULL REFERENCES licitacao (id) ON DELETE CASCADE,
  numero              integer NOT NULL,
  descricao           text NOT NULL DEFAULT '',
  quantidade          numeric(18, 4),
  unidade             text,
  valor_unitario      numeric(18, 4),
  valor_total         numeric(18, 2),
  material_servico    text,               -- M ou S
  criterio_julgamento text,
  beneficio           text,
  exclusivo_me        boolean NOT NULL DEFAULT false,
  situacao            text,
  PRIMARY KEY (licitacao_id, numero)
);
CREATE INDEX item_descricao_trgm_idx ON item_licitacao USING gin (f_norm(descricao) gin_trgm_ops);

CREATE TABLE arquivo (
  licitacao_id bigint NOT NULL REFERENCES licitacao (id) ON DELETE CASCADE,
  sequencial   integer NOT NULL,
  titulo       text,
  tipo         text,
  url          text NOT NULL,
  PRIMARY KEY (licitacao_id, sequencial)
);

------------------------------------------------------------------
-- Camada interna
------------------------------------------------------------------
CREATE TABLE usuario (
  id        serial PRIMARY KEY,
  email     text NOT NULL UNIQUE,
  nome      text NOT NULL,
  papel     text NOT NULL DEFAULT 'equipe' CHECK (papel IN ('admin', 'equipe')),
  criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE categoria (
  id        serial PRIMARY KEY,
  nome      text NOT NULL UNIQUE,
  incluir   text[] NOT NULL DEFAULT '{}',
  excluir   text[] NOT NULL DEFAULT '{}',
  ativa     boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE licitacao_categoria (
  licitacao_id bigint NOT NULL REFERENCES licitacao (id) ON DELETE CASCADE,
  categoria_id integer NOT NULL REFERENCES categoria (id) ON DELETE CASCADE,
  origem       text NOT NULL DEFAULT 'regra' CHECK (origem IN ('regra', 'manual', 'modelo')),
  confianca    numeric(4, 3) NOT NULL DEFAULT 1,
  PRIMARY KEY (licitacao_id, categoria_id)
);
CREATE INDEX licitacao_categoria_cat_idx ON licitacao_categoria (categoria_id);

CREATE TABLE triagem (
  licitacao_id    bigint PRIMARY KEY REFERENCES licitacao (id) ON DELETE CASCADE,
  status          text NOT NULL DEFAULT 'nova'
                    CHECK (status IN ('nova', 'interessante', 'em_analise', 'proposta_enviada', 'ganha', 'perdida', 'descartada')),
  responsavel_id  integer REFERENCES usuario (id),
  motivo_descarte text,
  valor_proposta  numeric(18, 2),
  notas           text,
  atualizado_em   timestamptz NOT NULL DEFAULT now(),
  atualizado_por  integer REFERENCES usuario (id)
);
CREATE INDEX triagem_status_idx ON triagem (status);

CREATE TABLE triagem_historico (
  id           bigserial PRIMARY KEY,
  licitacao_id bigint NOT NULL REFERENCES licitacao (id) ON DELETE CASCADE,
  usuario_id   integer REFERENCES usuario (id),
  campo        text NOT NULL,
  de           text,
  para         text,
  em           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX triagem_historico_lic_idx ON triagem_historico (licitacao_id, em DESC);

CREATE TABLE filtro_salvo (
  id         serial PRIMARY KEY,
  usuario_id integer NOT NULL REFERENCES usuario (id) ON DELETE CASCADE,
  nome       text NOT NULL,
  query      text NOT NULL,              -- a mesma query string da URL de /licitacoes
  alerta     boolean NOT NULL DEFAULT false,
  criado_em  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE parametro (
  chave         text PRIMARY KEY,
  valor         jsonb NOT NULL,
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

------------------------------------------------------------------
-- Controle da coleta
------------------------------------------------------------------
CREATE TABLE coleta_execucao (
  id            bigserial PRIMARY KEY,
  job           text NOT NULL,
  inicio        timestamptz NOT NULL DEFAULT now(),
  fim           timestamptz,
  status        text NOT NULL DEFAULT 'rodando' CHECK (status IN ('rodando', 'ok', 'erro', 'interrompida')),
  modalidade    integer,
  pagina        integer,
  total_paginas integer,
  novos         integer NOT NULL DEFAULT 0,
  alterados     integer NOT NULL DEFAULT 0,
  erros         integer NOT NULL DEFAULT 0,
  mensagem      text
);
CREATE INDEX coleta_execucao_job_idx ON coleta_execucao (job, inicio DESC);

CREATE TABLE alerta_envio (
  id          bigserial PRIMARY KEY,
  usuario_id  integer NOT NULL REFERENCES usuario (id) ON DELETE CASCADE,
  enviado_em  timestamptz NOT NULL DEFAULT now(),
  quantidade  integer NOT NULL DEFAULT 0,
  status      text NOT NULL,
  erro        text
);

-- Evita enviar a mesma licitação duas vezes ao mesmo usuário.
CREATE TABLE alerta_enviada (
  usuario_id   integer NOT NULL REFERENCES usuario (id) ON DELETE CASCADE,
  licitacao_id bigint NOT NULL REFERENCES licitacao (id) ON DELETE CASCADE,
  envio_id     bigint REFERENCES alerta_envio (id) ON DELETE SET NULL,
  PRIMARY KEY (usuario_id, licitacao_id)
);

------------------------------------------------------------------
-- Padrões (ajustáveis em /admin/config)
------------------------------------------------------------------
INSERT INTO parametro (chave, valor) VALUES
  ('origem', '{"nome": "São Carlos", "ibge": 3548906, "lat": -22.0175, "lon": -47.8908}'),
  ('raio_padrao_km', '200'),
  ('raio_detalhamento_km', '300'),
  ('frete_por_km', '2.25'),
  ('fator_estrada', '1.25'),
  ('velocidade_media_kmh', '70');

-- Categorias iniciais: as do estudo de viabilidade. Ainda não decididas pela empresa; edite em /admin/config.
-- Cada termo casa com palavras inteiras, sem acento e sem diferenciar maiúsculas (ex.: "fralda" não casa "fraldario").
INSERT INTO categoria (nome, incluir, excluir) VALUES
  ('Limpeza e higiene', ARRAY['material de limpeza','materiais de limpeza','produtos de limpeza','saneantes','higiene','higienico','papel higienico','papel toalha','sabonete','detergente','desinfetante','agua sanitaria','alcool em gel','fralda','fraldas'], ARRAY['servico de limpeza','servicos de limpeza','limpeza urbana','limpeza de fossa']),
  ('Expediente e papelaria', ARRAY['material de expediente','materiais de expediente','papelaria','papel sulfite','papel a4','toner','toners','cartucho','cartuchos'], ARRAY['locacao de impressora','locacao de impressoras','outsourcing']),
  ('Escolar e didático', ARRAY['material escolar','materiais escolares','material didatico','materiais didaticos','kit escolar','kits escolares','material pedagogico','materiais pedagogicos'], ARRAY[]::text[]),
  ('Descartáveis e copa', ARRAY['descartavel','descartaveis','copo descartavel','copos descartaveis','saco de lixo','sacos de lixo','sacos para lixo','copa e cozinha','luvas de procedimento'], ARRAY[]::text[]),
  ('Gêneros alimentícios', ARRAY['genero alimenticio','generos alimenticios','alimentacao escolar','hortifruti','hortifrutigranjeiros','merenda','cesta basica','cestas basicas'], ARRAY['fornecimento de refeicoes','refeicoes prontas']),
  ('Construção, elétrica e hidráulica', ARRAY['material de construcao','materiais de construcao','material eletrico','materiais eletricos','material hidraulico','materiais hidraulicos','cimento','tubos e conexoes'], ARRAY['execucao de obra','pavimentacao','empreitada']),
  ('Uniformes e EPI', ARRAY['uniforme','uniformes','epi','epis','equipamento de protecao individual','equipamentos de protecao individual','calcado de seguranca','calcados de seguranca'], ARRAY[]::text[]),
  ('Informática e suprimentos', ARRAY['material de informatica','materiais de informatica','equipamentos de informatica','computador','computadores','notebook','notebooks','suprimentos de informatica'], ARRAY['locacao','software','licenca','licencas']),
  ('Mobiliário', ARRAY['mobiliario','moveis','mobiliarios','cadeiras','mesas de escritorio','armarios'], ARRAY[]::text[]),
  ('Saúde (medicamentos e hospitalar)', ARRAY['medicamento','medicamentos','material hospitalar','materiais hospitalares','insumos hospitalares','material medico','materiais medicos','material odontologico','materiais odontologicos'], ARRAY[]::text[]),
  ('Veículos (peças, pneus, combustível)', ARRAY['pecas automotivas','pecas para veiculos','pneu','pneus','combustivel','combustiveis','lubrificante','lubrificantes'], ARRAY['locacao de veiculo','locacao de veiculos','transporte escolar']);

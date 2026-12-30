# Radar SP

Ferramenta interna que mapeia licitações abertas de municípios de São Paulo publicadas no PNCP, a partir de São Carlos. Implementa o MVP da arquitetura (7 das 11 páginas): Painel, Licitações, Detalhe, Oportunidades, Alertas, Coleta e cobertura, Configurações.

Stack: Next.js 16 (App Router) + TypeScript, Postgres, coletor PNCP em processo separado. O visual segue o design system em `design-system/` (convertido em `src/app/ds.css`).

## Rodar localmente

Requer Node 22. Não precisa de Docker: o Postgres de desenvolvimento é embutido.

```powershell
npm install
copy .env.example .env
npm run dev
```

`npm run dev` sobe o Postgres embutido (porta 5433, dados em `.data/pg`, migrações aplicadas) e o app na porta 3100, juntos. Abra http://localhost:3100. Sem Cloudflare configurado, você entra como `DEV_USER_EMAIL` (o primeiro usuário vira admin).

Com o app rodando, carregue dados em outro terminal (o banco já está no ar):

```powershell
npm run job -- municipios_sync
```

```powershell
npm run job -- varredura_abertas --modalidade=8,6 --paginas=3
```

Para coletar de verdade, rode o coletor contínuo, que agenda tudo sozinho:

```powershell
npm run coletor
```

### Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Banco local + app em modo desenvolvimento (porta 3100) |
| `npm run dev:app` | Só o app, para quando o banco já estiver no ar |
| `npm run db:local` | Só o Postgres embutido + migrações (para rodar coletor ou jobs sem o app) |
| `npm run db:migrate` | Aplica migrações em `DATABASE_URL` |
| `npm run coletor` | Coletor com agenda (varredura a cada 3 h das 6h às 21h, detalhamento contínuo, alertas 7h em dias úteis) |
| `npm run job -- <nome> [opções]` | Roda um job uma vez: `municipios_sync`, `varredura_abertas`, `detalhar_licitacao`, `classificar`, `fechar_encerradas`, `alertas_diarios`, `teste_contrato` |
| `npm run typecheck` / `npm run build` | Verificação de tipos e build de produção |
| `node scripts/gerar-css-ds.cjs` | Regera `src/app/ds.css` quando o design system mudar |

## Produção na Vercel

Todas as variáveis ficam nas configurações do projeto na Vercel; nada de segredo no repositório.

- **Banco:** Postgres hospedado (ex.: Neon pela aba Storage da Vercel, região São Paulo). A integração cria `DATABASE_URL`. As migrações rodam no build (`vercel-build`).
- **Coletor:** `vercel.json` agenda `/api/coletor` a cada 15 minutos (limite do plano Hobby). Cada chamada trabalha cerca de 2 minutos e para; a seguinte continua de onde parou (varredura retomável, depois detalhamento). Alertas às 7h em dias úteis, teste de contrato às 5h, municípios no dia 1. A rota exige `CRON_SECRET`.
- **Funções em `gru1` (São Paulo)**, perto do PNCP e do banco.
- **Acesso:** sem Cloudflare, a ferramenta fica atrás da proteção de deploy da Vercel (Vercel Authentication). `PERMITIR_SEM_LOGIN=1` faz o app usar `DEV_USER_EMAIL` como usuário. No plano Hobby só o dono da conta entra; para liberar a equipe é preciso plano Pro ou voltar ao Cloudflare Access.
- **Variáveis:** `DATABASE_URL`, `CRON_SECRET`, `PERMITIR_SEM_LOGIN`, `DEV_USER_EMAIL`, `APP_URL`, `EMAIL_FROM`, `RESEND_API_KEY` (opcional), `PNCP_TIMEOUT_MS=75000`, `PNCP_ESPERAS_MS=10000`.

## Produção alternativa (VPS no Brasil)

1. Instale Docker no VPS e copie o projeto.
2. Crie `.env` a partir de `.env.example` e preencha `DB_PASSWORD`, `CF_TUNNEL_TOKEN`, `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, `ADMIN_EMAILS`, `RESEND_API_KEY`, `EMAIL_FROM` e `APP_URL`.
3. No Cloudflare Zero Trust: crie um Tunnel apontando o hostname público para `http://app:3000` e uma aplicação Access nesse hostname, liberando os e-mails da equipe. Copie a AUD tag para `CF_ACCESS_AUD`.
4. `docker compose up -d --build`. Na primeira subida o coletor carrega os 645 municípios e faz a primeira varredura (leva algumas horas: a consulta do PNCP é lenta, cerca de 40 s por página).

Nenhuma porta fica aberta na internet: o app escuta só em `127.0.0.1` e o acesso passa pelo Tunnel.

**Backup.** Agende no VPS um dump diário e copie a pasta `backups/` para fora da máquina:

```bash
docker compose exec -T db pg_dump -U radar -Fc radar > backups/radar-$(date +%F).dump
```

## Suposições e desvios da arquitetura

Itens ainda não definidos pela empresa, deixados configuráveis em **Configurações**:

- **Categorias de material:** as 11 categorias sugeridas no estudo de viabilidade, com termos de palavra inteira, sem acento. Podem ser editadas com prévia ao vivo; salvar reclassifica as licitações abertas.
- **Raio de atuação:** 200 km em linha reta a partir de São Carlos (cobre 301 municípios). Itens e arquivos são coletados até 300 km.
- **Frete:** R$ 2,25/km é valor de exemplo. Distância por estrada = linha reta × 1,25 até haver cálculo por rota.

Desvios técnicos, todos para simplificar o MVP:

- **Sem PostGIS:** as distâncias são pré-calculadas (haversine) na tabela de municípios. O compose usa `postgres:17-alpine`.
- **Sem Drizzle nem pg-boss:** SQL puro com `pg` e migrações em `db/migrations`; agenda com `croner` num laço único que respeita o limite de uma chamada por vez ao PNCP.
- **Ficou para depois:** mapa na lista (P1), data da sessão pública, receita prevista do município (SICONFI).
- **Cobertura:** a página Coleta conta só o que o coletor já viu; o histórico de 90 dias se completa com o tempo.

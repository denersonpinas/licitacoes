// Executa um job avulso: npm run job -- <nome> [opções]
//   municipios_sync
//   varredura_abertas [--modalidade=8] [--paginas=2]
//   detalhar_licitacao [--limite=20]
//   classificar | fechar_encerradas | alertas_diarios | teste_contrato
import "dotenv/config";
import * as jobs from "./jobs";

const [nome, ...resto] = process.argv.slice(2);
const opt = Object.fromEntries(resto.map((a) => a.replace(/^--/, "").split("=")).map(([k, v]) => [k, v ?? "1"]));

const tabela: Record<string, () => Promise<string>> = {
  municipios_sync: jobs.municipiosSync,
  varredura_abertas: () =>
    jobs.varreduraAbertas({
      modalidades: opt.modalidade ? String(opt.modalidade).split(",").map(Number) : undefined,
      maxPaginas: opt.paginas ? Number(opt.paginas) : undefined,
    }),
  detalhar_licitacao: () => jobs.detalharLote({ limite: opt.limite ? Number(opt.limite) : undefined }),
  classificar: jobs.classificarTudo,
  fechar_encerradas: jobs.fecharEncerradas,
  alertas_diarios: jobs.alertasDiarios,
  teste_contrato: jobs.testeContrato,
};

if (!tabela[nome]) {
  console.error(`Job desconhecido: ${nome ?? "(nenhum)"}. Opções: ${Object.keys(tabela).join(", ")}`);
  process.exit(1);
}
tabela[nome]()
  .then((r) => console.log(`${nome}: ${r}`))
  .catch((e) => {
    console.error(`${nome} falhou: ${(e as Error).message}`);
    process.exitCode = 1;
  })
  .finally(() => jobs.encerrarPool());

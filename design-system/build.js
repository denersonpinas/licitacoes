// Gera previews, guias, capa, índice e um harness local (preview-local.html) para conferência.
const fs = require('fs');
const path = require('path');
const root = __dirname;
const out = (p, s) => { const f = path.join(root, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };

const pages = [
  ['Prototipo', 'Protótipo', 'Protótipo navegável: comece aqui. O menu superior percorre as 11 páginas.'],
  ['PagPainel', 'Páginas P0', 'Painel (/). O que exige minha atenção hoje?'],
  ['PagLicitacoes', 'Páginas P0', 'Licitações (/licitacoes). Tela de trabalho, com filtros, tabela e alternância para mapa.'],
  ['PagDetalhe', 'Páginas P0', 'Detalhe da licitação (/licitacoes/[id]). Esta vale a pena?'],
  ['PagOportunidades', 'Páginas P0', 'Oportunidades (/oportunidades). Quadro de triagem com arrastar e soltar.'],
  ['PagAlertas', 'Páginas P0', 'Alertas e filtros salvos (/alertas). O que recebo por e-mail?'],
  ['PagColeta', 'Páginas P0', 'Coleta e cobertura (/admin/coleta). Os dados estão atualizados?'],
  ['PagConfig', 'Páginas P0', 'Configurações (/admin/config). Categorias, raio, frete e usuários.'],
  ['PagMapa', 'Páginas P1 e P2', 'Mapa (/mapa), P1. Onde estão as oportunidades?'],
  ['PagMunicipios', 'Páginas P1 e P2', 'Municípios (/municipios), P1. Onde prospectar?'],
  ['PagMunicipio', 'Páginas P1 e P2', 'Detalhe do município (/municipios/[ibge]), P1. Como esta prefeitura compra?'],
  ['PagPrecos', 'Páginas P1 e P2', 'Preços e concorrência (/precos), P2. Quanto se paga e quem ganha?'],
];
const doc = (marker, body) => `${marker}\n<!doctype html>\n<html lang="pt-BR"><head><meta charset="utf-8"></head><body>\n<div id="root"></div>\n<script>\n${body}\n</script>\n</body></html>\n`;
const mount = (expr) => `var h=React.createElement,D=window.RadarSP;ReactDOM.createRoot(document.getElementById('root')).render(${expr});`;
for (const [n, g, d] of pages) {
  out(`project/components/${n}/preview.html`, doc(`<!-- @dsCard group="${g}" height=820 width=1280 page -->`, mount(`h(D.${n})`)));
  out(`project/components/${n}/README.md`, `${d}\n`);
}
const box = (c) => `h('div',{className:'rl',style:{padding:16,display:'flex',gap:16,flexWrap:'wrap',alignItems:'flex-start'}},${c})`;
const comps = [
  ['Button', 'Ações', 72, box(`h(D.Button,{variant:'primary'},'Abrir edital ↗'),h(D.Button,null,'Salvar filtro'),h(D.Button,{variant:'on'},'Lista'),h(D.Button,{variant:'ghost'},'Excluir'),h(D.Button,{disabled:true},'Desabilitado')`),
    'Botão de ação, nas variantes padrão, primary, on (alternância ativa) e ghost.\n\nUse no máximo um `primary` por bloco. Link de saída leva o nome do destino e a seta ↗, e abre em nova aba. Recebe `variant`, `onClick`, `disabled`, `children`.\n'],
  ['Prazo', 'Dados', 80, box(`h(D.Prazo,{dias:0,data:'hoje 17h'}),h(D.Prazo,{dias:2,data:'06/12'}),h(D.Prazo,{dias:5,data:'09/12'}),h(D.Prazo,{dias:15,data:'19/12'})`),
    'Prazo de encerramento em texto relativo mais data, com urgência.\n\nAté 2 dias usa `urgent` e o sinal "!", até 7 dias usa `warn`, depois fica sem cor. É sempre a primeira coluna. Recebe `dias` e `data`; no último dia, passe a hora.\n'],
  ['Municipio', 'Dados', 72, box(`h(D.Municipio,{id:'araraquara'}),h(D.Municipio,{id:'ribeirao'}),h(D.Municipio,{id:'dourado'})`),
    'Nome do município sempre com distância por estrada e porte.\n\nNunca mostre o nome sozinho em listas. Recebe `id` (chave dos dados de exemplo) e `go` para navegar.\n'],
  ['Triagem', 'Ações', 110, box(`h(D.Triagem,{status:'Em análise',resp:'Denner'}),h(D.Triagem,{status:'Nova',resp:''}),h(D.Triagem,{status:'Descartada',resp:'Ana'})`),
    'Seletor de status de triagem, editável na própria linha.\n\nStatus: Nova, Interessante, Em análise, Proposta enviada, Ganha, Perdida, Descartada. Descartada pede o motivo. Recebe `status`, `resp`, `onChange`.\n'],
  ['Kpi', 'Dados', 120, box(`h(D.Kpi,{rotulo:'Abertas agora',valor:'312',nota:'87 municípios'}),h(D.Kpi,{rotulo:'Valor estimado das abertas',valor:'R$ 148 mi',nota:'+ 53 sem valor informado'})`),
    'Indicador clicável que leva à lista já filtrada.\n\nQuando a soma ignora valores não informados, diga quantos em `nota`. Recebe `rotulo`, `valor`, `nota`, `onClick`.\n'],
  ['TabelaLicitacoes', 'Dados', 360, box(`h('div',{className:'card flush',style:{width:'100%'}},h(D.TabelaLicitacoes,{q:'higien'}))`),
    'Tabela de licitações: prazo, município, objeto, modalidade, valor, frete e triagem.\n\nObjeto em duas linhas com texto inteiro no hover e termo buscado destacado. Valor abreviado ou "Não informado". Recebe `rows`, `q`, `compact`, `selectable`, `sel`, `toggle`, `go`.\n'],
  ['RodapeAtualizacao', 'Retorno', 90, `h('div',{className:'rl'},h(D.RodapeAtualizacao,{minutos:47}),h('div',{style:{height:8}}),h(D.RodapeAtualizacao,{minutos:430}))`,
    'Rodapé fixo com a idade dos dados do PNCP.\n\nAcima de 6 h fica âmbar e começa com "Atenção". Recebe `minutos`.\n'],
  ['GraficoDiario', 'Dados', 200, box(`h('div',{style:{width:'100%'}},h(D.GraficoDiario))`),
    'Barras empilhadas de novas licitações por dia e categoria, em 30 dias.\n\nUsa `scale-4`, `scale-3` e `scale-2`, nunca vermelho ou âmbar, que significam urgência.\n'],
];
for (const [n, g, ht, expr, md] of comps) {
  out(`project/components/${n}/preview.html`, doc(`<!-- @dsCard group="${g}" height=${ht}${n === 'TabelaLicitacoes' ? ' width=1100' : ''} -->`, mount(expr)));
  out(`project/components/${n}/README.md`, md);
}

out('project/components/Cover/preview.html', `<!-- @dsCard height=288 -->
<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
body{margin:0;background:var(--bg);width:960px;height:288px;overflow:hidden;position:relative}
svg{position:absolute;left:480px;top:0}
.t{position:absolute;left:32px;bottom:32px;width:420px;color:var(--ink);font-family:var(--font-sans)}
.t h1{margin:0 0 12px;font-size:64px;line-height:.95;font-weight:600}
.t p{margin:0;font-size:13px;line-height:18px;color:var(--ink-muted)}
.a{fill:var(--scale-4)}.b{fill:var(--scale-3)}.c{fill:var(--scale-2)}.d{fill:var(--scale-1)}.u{fill:var(--urgent)}.w{fill:var(--warn)}
.ring{fill:none;stroke:var(--ink);stroke-width:1.5}
rect{rx:var(--radius-lg)}
</style></head><body>
<!-- blocos: scale-4, scale-3, scale-2, scale-1, urgent, warn · arranjo: grade colada, sangrando à direita
     padrão: anéis concêntricos (o raio a partir da origem é a regra do produto)
     escalas: space-2 de vão, radius-lg -->
<svg width="480" height="288" viewBox="0 0 480 288" aria-hidden="true">
<rect class="a" x="0" y="0" width="232" height="288"/><rect class="b" x="240" y="0" width="240" height="140"/>
<rect class="c" x="240" y="148" width="112" height="140"/><rect class="d" x="360" y="148" width="120" height="92"/>
<rect class="u" x="360" y="248" width="56" height="40"/><rect class="w" x="424" y="248" width="56" height="40"/>
<circle class="ring" cx="236" cy="144" r="48"/><circle class="ring" cx="236" cy="144" r="96"/><circle class="ring" cx="236" cy="144" r="136"/>
<circle class="d" cx="236" cy="144" r="10"/>
</svg>
<div class="t"><h1>Radar de<br>Licitações SP</h1><p>Vale a pena participar desta?</p></div>
</body></html>
`);

const bundle = fs.readFileSync(path.join(root, 'project/components/bundle.js'), 'utf8');
out('project/design-system.json', JSON.stringify({
  v: 3, layout: 'files', createdOnFiles: { v: 1, at: new Date().toISOString() },
  title: 'Radar de Licitações SP', namespace: 'RadarSP',
  libraries: [{ name: 'react', version: '18' }, { name: 'react-dom', version: '18' }],
  sections: {}, groups: [], assetGroups: {}, blobs: {}, docs: { readme: 'project/README.md', sections: [] },
  lastChange: { by: 'Claude', at: new Date().toISOString(), via: 'Claude Code', note: 'Primeira versão: tokens, componentes e mockup das 11 páginas' },
}, null, 1));

// harness local, não publicado
const t = JSON.parse(fs.readFileSync(path.join(root, 'project/tokens.json'), 'utf8'));
const vars = (th) => t.color.tokens.map((c) => `--${c.name}:${c.value[th]}`).join(';');
const rest = [...t.spacing.tokens, ...t.radius.tokens].map((x) => `--${x.name}:${x.value}`).join(';');
out('preview-local.html', `<!doctype html><html data-theme="light"><head><meta charset="utf-8"><title>Protótipo local</title>
<style>:root{${vars('light')};${rest};--font-sans:${t.type.families.sans};--font-mono:${t.type.families.mono}}[data-theme=dark]{${vars('dark')}}</style>
<link rel="stylesheet" href="project/components/bundle.css">
<script src="https://cdn.jsdelivr.net/npm/react@18.3.1/umd/react.production.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/react-dom@18.3.1/umd/react-dom.production.min.js"></script></head><body><div id="root"></div>
<script src="project/components/bundle.js"></script>
<script>var p=location.hash.slice(1)||'painel';ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(RadarSP.Prototipo,{start:p}));</script></body></html>`);
if (/<\/script|<!--/i.test(bundle)) throw new Error('bundle contém sequência proibida');
console.log('ok');

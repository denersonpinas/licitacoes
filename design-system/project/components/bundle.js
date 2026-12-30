/* @ds-bundle: {"format":4,"namespace":"RadarSP","components":[{"name":"Prototipo"},{"name":"PagPainel"},{"name":"PagLicitacoes"},{"name":"PagDetalhe"},{"name":"PagOportunidades"},{"name":"PagAlertas"},{"name":"PagColeta"},{"name":"PagConfig"},{"name":"PagMapa"},{"name":"PagMunicipios"},{"name":"PagMunicipio"},{"name":"PagPrecos"},{"name":"Button"},{"name":"Prazo"},{"name":"Municipio"},{"name":"Triagem"},{"name":"Kpi"},{"name":"TabelaLicitacoes"},{"name":"RodapeAtualizacao"},{"name":"GraficoDiario"}]} */
(function () {
var R = window.React;
var useState = R.useState;
function h(t, p) { return R.createElement.apply(R, [t, p || null].concat([].slice.call(arguments, 2))); }

/* ---------- dados ilustrativos (fictícios) ---------- */
var CIDADES = {
  araraquara: ['Araraquara', 40, '242 mil', -21.79, -48.18, 14],
  saocarlos: ['São Carlos', 0, '255 mil', -22.02, -47.89, 11],
  rioclaro: ['Rio Claro', 62, '201 mil', -22.41, -47.56, 9],
  ribeirao: ['Ribeirão Preto', 100, '699 mil', -21.18, -47.81, 31],
  descalvado: ['Descalvado', 38, '31 mil', -21.90, -47.62, 4],
  matao: ['Matão', 78, '79 mil', -21.60, -48.37, 6],
  piracicaba: ['Piracicaba', 112, '423 mil', -22.73, -47.65, 22],
  jau: ['Jaú', 96, '133 mil', -22.30, -48.56, 8],
  brotas: ['Brotas', 70, '23 mil', -22.28, -48.13, 2],
  bauru: ['Bauru', 156, '379 mil', -22.31, -49.06, 27],
  limeira: ['Limeira', 105, '292 mil', -22.56, -47.40, 12],
  ibate: ['Ibaté', 17, '32 mil', -21.95, -48.00, 3],
  campinas: ['Campinas', 148, '1,14 mi', -22.91, -47.06, 58],
  franca: ['Franca', 190, '353 mil', -20.54, -47.40, 16],
  riopreto: ['São José do Rio Preto', 232, '480 mil', -20.81, -49.38, 24],
  sorocaba: ['Sorocaba', 218, '724 mil', -23.50, -47.46, 29],
  marilia: ['Marília', 262, '237 mil', -22.22, -49.95, 9],
  dourado: ['Dourado', 55, '8 mil', -22.10, -48.32, 0]
};
var LIC = [
  { id: 1, d: 0, data: 'hoje 17h', c: 'ibate', obj: 'Dispensa para aquisição de papel toalha interfolhado e dispensers para as unidades de saúde', cat: ['Limpeza'], mod: 'Dispensa', rp: false, v: 'R$ 38,5 mil', st: 'Em análise', resp: 'Ana' },
  { id: 2, d: 2, data: '06/12', c: 'descalvado', obj: 'Aquisição de material de limpeza e saneantes para manutenção dos prédios da rede municipal de ensino', cat: ['Limpeza'], mod: 'Pregão eletr.', rp: false, v: 'R$ 214 mil', st: 'Interessante', resp: 'Denner' },
  { id: 3, d: 3, data: '07/12', c: 'araraquara', obj: 'Registro de preços para futura e eventual aquisição de material de higiene pessoal destinado às secretarias municipais', cat: ['Higiene', 'Limpeza'], mod: 'Pregão eletr.', rp: true, v: 'R$ 2,07 mi', st: 'Em análise', resp: 'Denner' },
  { id: 4, d: 5, data: '09/12', c: 'rioclaro', obj: 'Registro de preços de sacos para lixo, luvas e descartáveis para a Fundação Municipal de Saúde', cat: ['Descartáveis'], mod: 'Pregão eletr.', rp: true, v: null, st: 'Nova', resp: '' },
  { id: 5, d: 7, data: '11/12', c: 'matao', obj: 'Fornecimento parcelado de produtos de higiene e fraldas para o fundo municipal de assistência social', cat: ['Higiene'], mod: 'Pregão eletr.', rp: false, v: 'R$ 486 mil', st: 'Nova', resp: '' },
  { id: 6, d: 9, data: '13/12', c: 'ribeirao', obj: 'Registro de preços para aquisição de papel higiênico, sabonete líquido e álcool em gel', cat: ['Higiene'], mod: 'Pregão eletr.', rp: true, v: 'R$ 3,41 mi', st: 'Proposta enviada', resp: 'Rafael' },
  { id: 7, d: 12, data: '16/12', c: 'jau', obj: 'Aquisição de copos descartáveis e material de copa e cozinha', cat: ['Descartáveis'], mod: 'Pregão pres.', rp: false, v: 'R$ 97,2 mil', st: 'Nova', resp: '' },
  { id: 8, d: 15, data: '19/12', c: 'piracicaba', obj: 'Credenciamento de fornecedores de material de limpeza para atendimento às unidades escolares', cat: ['Limpeza'], mod: 'Credenc.', rp: false, v: null, st: 'Nova', resp: '' }
];
var STATUS = ['Nova', 'Interessante', 'Em análise', 'Proposta enviada', 'Ganha', 'Perdida', 'Descartada'];

/* ---------- primitivos ---------- */
function Button(p) { return h('button', { type: 'button', className: 'btn ' + (p.variant || ''), onClick: p.onClick, disabled: p.disabled, 'aria-pressed': p.pressed, title: p.title }, p.children); }
function Prazo(p) {
  var d = p.dias, cls = d <= 2 ? 'u' : d <= 7 ? 'w' : '';
  var txt = d === 0 ? 'encerra hoje' : d === 1 ? 'amanhã' : 'em ' + d + ' dias';
  return h('span', { className: 'prazo ' + cls }, (d <= 2 ? '! ' : '') + txt, h('span', null, p.data));
}
function Municipio(p) {
  var c = CIDADES[p.id];
  return h('div', null, h('button', { type: 'button', className: 'link', onClick: function () { p.go && p.go('municipio'); } }, c[0]), h('div', { className: 'small muted nowrap' }, c[1] + ' km · ' + c[2] + ' hab.'));
}
function Triagem(p) {
  var s = useState(p.status || 'Nova');
  return h('div', null,
    h('select', { className: 'field', 'aria-label': 'Status de triagem', value: s[0], onChange: function (e) { s[1](e.target.value); p.onChange && p.onChange(e.target.value); } }, STATUS.map(function (x) { return h('option', { key: x }, x); })),
    p.resp !== undefined && h('div', { className: 'small muted' }, p.resp || 'sem responsável'),
    s[0] === 'Descartada' && h('input', { className: 'field', placeholder: 'Motivo do descarte', 'aria-label': 'Motivo do descarte', style: { width: 150, marginTop: 4 } }));
}
function Kpi(p) { return h('button', { type: 'button', className: 'kpi', onClick: p.onClick }, h('span', { className: 'small muted' }, p.rotulo), h('b', null, p.valor), p.nota && h('span', { className: 'small muted' }, p.nota)); }
function Card(p) { return h('section', { className: 'card' + (p.flush ? ' flush' : ''), style: p.style }, p.title && h('div', { className: 'ch' }, h('h2', null, p.title), p.extra), p.children); }
function Table(p) {
  return h('div', { style: { overflowX: 'auto' } }, h('table', null,
    h('thead', null, h('tr', null, p.cols.map(function (c, i) { var n = c.charAt(0) === '#'; return h('th', { key: i, className: n ? 'num' : '' }, n ? c.slice(1) : c); }))),
    h('tbody', null, p.rows.map(function (r, i) { return h('tr', { key: i, className: p.hit && p.hit(i) ? 'hit' : '' }, r.map(function (v, j) { return h('td', { key: j, className: p.cols[j].charAt(0) === '#' ? 'num' : '' }, v); })); })),
    p.foot && h('tfoot', null, h('tr', null, p.foot.map(function (v, j) { return h('td', { key: j, className: p.cols[j].charAt(0) === '#' ? 'num' : '' }, v); })))));
}
function destaque(t, q) {
  if (!q) return t;
  var i = t.toLowerCase().indexOf(q.toLowerCase());
  return i < 0 ? t : [t.slice(0, i), h('mark', { key: 'm' }, t.slice(i, i + q.length)), t.slice(i + q.length)];
}
function frete(km) { return 'R$ ' + Math.round(km * 2 * 2.25); }
function TabelaLicitacoes(p) {
  var rows = p.rows || LIC;
  var cols = ['Encerra', 'Município', 'Objeto'];
  if (!p.compact) cols.push('Modalidade');
  cols.push('#Valor est.');
  if (!p.compact) { cols.push('#Frete'); cols.push('Triagem'); }
  if (p.selectable) cols.unshift('');
  return h(Table, { cols: cols, rows: rows.map(function (l) {
    var r = [h(Prazo, { dias: l.d, data: l.data }), h(Municipio, { id: l.c, go: p.go }),
      h('div', { style: { minWidth: 190 } }, h('button', { type: 'button', className: 'link obj', style: { color: 'var(--ink)' }, title: l.obj, onClick: function () { p.go && p.go('detalhe'); } }, destaque(l.obj, p.q)), h('div', { className: 'row' }, l.cat.map(function (c) { return h('span', { className: 'tag', key: c }, c); })))];
    if (!p.compact) r.push(h('div', { className: 'nowrap' }, l.mod, l.rp && h('div', null, h('span', { className: 'tag info', title: 'Registro de preços' }, 'RP'))));
    r.push(l.v ? h('span', { className: 'nowrap' }, l.v) : h('span', { className: 'muted small' }, 'Não informado'));
    if (!p.compact) { r.push(frete(CIDADES[l.c][1])); r.push(h(Triagem, { status: l.st, resp: l.resp })); }
    if (p.selectable) r.unshift(h('input', { type: 'checkbox', 'aria-label': 'Selecionar ' + CIDADES[l.c][0], checked: !!p.sel[l.id], onChange: function () { p.toggle(l.id); } }));
    return r;
  }) });
}
function RodapeAtualizacao(p) {
  var stale = p.minutos > 360;
  var t = p.minutos < 60 ? p.minutos + ' min' : Math.floor(p.minutos / 60) + ' h';
  return h('div', { className: 'foot' + (stale ? ' stale' : ''), role: 'status' }, h('span', null, (stale ? 'Atenção: ' : '') + 'Dados do PNCP atualizados há ' + t), h('span', null, 'Protótipo · dados ilustrativos'));
}
function GraficoDiario() {
  var series = [['Limpeza', 'var(--scale-4)'], ['Higiene', 'var(--scale-3)'], ['Descartáveis', 'var(--scale-2)']];
  var days = []; for (var i = 0; i < 30; i++) { var w = i % 7 > 4 ? 0.2 : 1; days.push([Math.round((5 + i * 3 % 7) * w), Math.round((3 + i * 5 % 6) * w), Math.round((2 + i * 2 % 4) * w)]); }
  return h('div', { className: 'col' },
    h('div', { className: 'legend' }, series.map(function (s) { return h('span', { key: s[0] }, h('i', { style: { background: s[1] } }), s[0]); })),
    h('div', { className: 'bars', role: 'img', 'aria-label': 'Novas licitações por dia, últimos 30 dias, por categoria' }, days.map(function (d, i) { return h('div', { key: i, title: d[0] + ' limpeza, ' + d[1] + ' higiene, ' + d[2] + ' descartáveis' }, d.map(function (v, j) { return h('span', { key: j, style: { height: v * 4, background: series[j][1], borderTop: '1px solid var(--surface)' } }); })); })),
    h('div', { className: 'head small muted' }, h('span', null, '05/11'), h('span', null, '04/12')));
}

/* ---------- casca ---------- */
var NAV = [['painel', 'Painel'], ['licitacoes', 'Licitações'], ['oportunidades', 'Oportunidades'], ['mapa', 'Mapa'], ['municipios', 'Municípios'], ['precos', 'Preços'], ['alertas', 'Alertas'], ['coleta', 'Coleta'], ['config', 'Configurações']];
function Shell(p) {
  var cur = p.route === 'detalhe' ? 'licitacoes' : p.route === 'municipio' ? 'municipios' : p.route;
  return h('div', { className: 'rl app' },
    h('header', { className: 'top' }, h('span', { className: 'brand' }, 'Radar SP'),
      h('nav', { className: 'nav', 'aria-label': 'Principal' }, NAV.map(function (n) { return h('button', { key: n[0], type: 'button', 'aria-current': cur === n[0] ? 'page' : undefined, onClick: function () { p.go(n[0]); } }, n[1]); })),
      h('input', { className: 'field', style: { width: 250 }, placeholder: 'Nº PNCP, município ou objeto', 'aria-label': 'Busca global', onKeyDown: function (e) { if (e.key === 'Enter') p.go('licitacoes'); } })),
    h('main', { className: 'page' }, p.children),
    h(RodapeAtualizacao, { minutos: 47 }));
}
function Head(p) { return h('div', { className: 'head' }, h('div', null, h('h1', null, p.title), p.sub && h('p', { className: 'muted small' }, p.sub)), h('div', { className: 'row' }, p.children)); }

/* ---------- páginas ---------- */
function Painel(p) {
  var go = function (r) { return function () { p.go(r); }; };
  return h(R.Fragment, null,
    h(Head, { title: 'Hoje, 04/12', sub: 'Raio de 200 km a partir de São Carlos · categorias ativas' }),
    h('div', { className: 'kpis' },
      h(Kpi, { rotulo: 'Abertas agora', valor: '312', nota: '87 municípios', onClick: go('licitacoes') }),
      h(Kpi, { rotulo: 'Novas desde ontem', valor: '28', onClick: go('licitacoes') }),
      h(Kpi, { rotulo: 'Encerram em 7 dias', valor: '119', onClick: go('licitacoes') }),
      h(Kpi, { rotulo: 'Valor estimado das abertas', valor: 'R$ 148 mi', nota: '+ 53 sem valor informado', onClick: go('licitacoes') }),
      h(Kpi, { rotulo: 'Em análise pela equipe', valor: '9', onClick: go('oportunidades') })),
    h('div', { className: 'main-side' },
      h('div', { className: 'col' },
        h(Card, { flush: true, title: 'Encerram nos próximos 3 dias', extra: h('button', { className: 'link small', onClick: go('licitacoes') }, 'Ver todas (14)') }, h(TabelaLicitacoes, { rows: LIC.slice(0, 3), compact: true, go: p.go })),
        h(Card, { title: 'Novas por dia nos últimos 30 dias' }, h(GraficoDiario))),
      h('div', { className: 'col' },
        h(Card, { title: 'Novas que batem nos seus filtros' }, [['Limpeza até 150 km', 11, 'Descalvado, Matão, Jaú'], ['Higiene · registro de preços', 6, 'Araraquara, Ribeirão Preto'], ['Descartáveis urgentes', 2, 'Ibaté, Rio Claro']].map(function (f) {
          return h('div', { key: f[0], style: { marginBottom: 8 } }, h('div', { className: 'head' }, h('button', { className: 'link', onClick: go('licitacoes') }, f[0]), h('b', null, f[1])), h('div', { className: 'small muted' }, f[2]));
        })),
        h(Card, { title: 'Minhas oportunidades' }, [LIC[1], LIC[2]].map(function (l) {
          return h('div', { key: l.id, className: 'row', style: { flexWrap: 'nowrap', marginBottom: 8, alignItems: 'flex-start' } }, h(Prazo, { dias: l.d, data: l.data }), h('div', null, h('button', { className: 'link', onClick: go('detalhe') }, CIDADES[l.c][0]), h('div', { className: 'small muted' }, l.st + ' · ' + (l.v || 'Não informado'))));
        })))));
}

function Licitacoes(p) {
  var raio = useState(200), q = useState(''), view = useState(p.view || 'lista'), sel = useState({}), hide = useState(true), cat = useState('Todas'), saved = useState('');
  var rows = LIC.filter(function (l) { return CIDADES[l.c][1] <= raio[0] && (cat[0] === 'Todas' || l.cat.indexOf(cat[0]) >= 0) && !(hide[0] && l.st === 'Descartada') && !sel[0]['x' + l.id] && (l.obj + ' ' + l.cat.join(' ')).toLowerCase().indexOf(q[0].toLowerCase()) >= 0; });
  var n = Object.keys(sel[0]).filter(function (k) { return k.charAt(0) !== 'x' && sel[0][k]; }).length;
  function toggle(id) { var o = Object.assign({}, sel[0]); o[id] = !o[id]; sel[1](o); }
  function discard() { var o = Object.assign({}, sel[0]); Object.keys(o).forEach(function (k) { if (k.charAt(0) !== 'x' && o[k]) { o['x' + k] = true; o[k] = false; } }); sel[1](o); }
  function L(t, c) { return h('label', { className: 'l' }, t, c); }
  function S(label, opts) { return L(label, h('select', { className: 'field', 'aria-label': label }, opts.map(function (o) { return h('option', { key: o }, o); }))); }
  function C(t, on, f) { return h('label', { className: 'check' }, h('input', f ? { type: 'checkbox', checked: on, onChange: f } : { type: 'checkbox', defaultChecked: on }), t); }
  return h(R.Fragment, null,
    h(Head, { title: 'Licitações' },
      h(Button, { variant: view[0] === 'lista' ? 'on' : '', pressed: view[0] === 'lista', onClick: function () { view[1]('lista'); } }, 'Lista'),
      h(Button, { variant: view[0] === 'mapa' ? 'on' : '', pressed: view[0] === 'mapa', onClick: function () { view[1]('mapa'); } }, 'Mapa'),
      h(Button, { onClick: function () { saved[1]('Filtro salvo. Ele guarda esta mesma URL.'); } }, 'Salvar filtro'),
      h(Button, { onClick: function () { saved[1]('Alerta diário ligado para este filtro (7h, dias úteis).'); } }, 'Ligar alerta'),
      h(Button, null, 'Exportar CSV')),
    saved[0] && h('div', { className: 'notice info', role: 'status' }, saved[0]),
    h('div', { className: 'split' },
      h('aside', { className: 'card filters', 'aria-label': 'Filtros' },
        L('Raio: ' + raio[0] + ' km', h('input', { type: 'range', min: 25, max: 300, step: 25, value: raio[0], onChange: function (e) { raio[1](+e.target.value); } })),
        L('Categoria de material', h('select', { className: 'field', value: cat[0], onChange: function (e) { cat[1](e.target.value); } }, ['Todas', 'Limpeza', 'Higiene', 'Descartáveis'].map(function (o) { return h('option', { key: o }, o); }))),
        L('Palavras no objeto ou nos itens', h('input', { className: 'field', value: q[0], placeholder: 'ex.: higien', onChange: function (e) { q[1](e.target.value); } })),
        S('Encerramento', ['Qualquer data', 'Hoje', '3 dias', '7 dias', '30 dias', 'Intervalo…']),
        S('Modalidade', ['Todas', 'Pregão eletrônico', 'Dispensa', 'Concorrência eletrônica', 'Concorrência presencial', 'Pregão presencial', 'Credenciamento']),
        L('Valor estimado (R$)', h('div', { className: 'row', style: { flexWrap: 'nowrap' } }, h('input', { className: 'field', placeholder: 'mín.', style: { width: '50%' } }), h('input', { className: 'field', placeholder: 'máx.', style: { width: '50%' } }))),
        C('Incluir não informado', true),
        S('Porte do município', ['Todos', 'até 20 mil', '20 a 50 mil', '50 a 100 mil', '100 a 500 mil', 'acima de 500 mil']),
        C('Só registro de preços', false), C('Só exclusivas ME/EPP', false),
        S('Status de triagem', ['Todos'].concat(STATUS)),
        C('Esconder descartadas', hide[0], function () { hide[1](!hide[0]); })),
      h('div', { className: 'col' },
        h('div', { className: 'head' }, h('b', null, '312 licitações · 87 municípios · R$ 148 mi estimados'),
          h('div', { className: 'row' }, n > 0 && h(Button, { onClick: discard }, 'Descartar ' + n + ' selecionada(s)'), h('select', { className: 'field', 'aria-label': 'Ordenar por' }, ['Encerramento (mais próximo)', 'Distância', 'Valor', 'Publicação'].map(function (o) { return h('option', { key: o }, 'Ordenar: ' + o); })))),
        view[0] === 'mapa' ? h(Card, null, h(MapaSP, { raio: raio[0] })) :
          h(Card, { flush: true }, rows.length ? h(TabelaLicitacoes, { rows: rows, q: q[0], selectable: true, sel: sel[0], toggle: toggle, go: p.go }) : h('div', { style: { padding: 24 } }, 'Nenhuma licitação com estes filtros. Aumente o raio ou limpe a categoria.')),
        h('p', { className: 'small muted' }, 'Amostra de ' + rows.length + ' linhas. A paginação real é feita no servidor.'))));
}

function Detalhe(p) {
  var datas = [['Publicação', '25/11', 1], ['Início das propostas', '26/11 08h', 1], ['Fim das propostas', '07/12 09h', 0], ['Sessão de disputa', '07/12 09h30', 0]];
  return h(R.Fragment, null,
    h('div', null, h('button', { className: 'link small', onClick: function () { p.go('licitacoes'); } }, '← Voltar à lista (filtros mantidos)')),
    h(Card, null, h('div', { className: 'col' },
      h('h1', null, 'Registro de preços para futura e eventual aquisição de material de higiene pessoal destinado às secretarias municipais'),
      h('div', { className: 'row', style: { gap: 24, alignItems: 'flex-start' } },
        h(Prazo, { dias: 3, data: '2 d 18 h · 07/12 09h' }),
        h(Municipio, { id: 'araraquara', go: p.go }),
        h('div', null, h('div', { className: 'small muted' }, 'Valor estimado'), h('b', null, 'R$ 2.066.126,00')),
        h('div', null, h('div', { className: 'small muted' }, 'Modalidade'), 'Pregão eletrônico · RP'),
        h('div', null, h('div', { className: 'small muted' }, 'Triagem'), h(Triagem, { status: 'Em análise' }))),
      h('div', { className: 'row' }, h(Button, { variant: 'primary' }, 'Abrir edital (PDF no PNCP) ↗'), h(Button, null, 'Ir ao sistema de disputa ↗'), h(Button, null, 'Ver no PNCP ↗')))),
    h(Card, { title: 'Prazos' }, h('div', { className: 'timeline' }, datas.map(function (d) { return h('div', { key: d[0], className: d[2] ? 'done' : '' }, h('div', { className: 'small muted' }, d[0]), h('b', null, d[1])); }))),
    h(Card, { flush: true, title: 'Itens', extra: h('span', { className: 'small muted' }, 'Destacados: casam com categorias ativas') }, h(Table, {
      cols: ['#Nº', 'Descrição', '#Qtd.', 'Unid.', '#Unitário est.', '#Total', 'ME/EPP'], hit: function (i) { return i < 3; },
      rows: [[1, 'Papel higiênico folha dupla, rolo 30 m', '48.000', 'rolo', 'R$ 1,42', 'R$ 68.160,00', 'Não'], [2, 'Sabonete líquido, galão 5 L', '3.200', 'galão', 'R$ 24,90', 'R$ 79.680,00', 'Sim'], [3, 'Álcool em gel 70%, frasco 500 ml', '12.500', 'frasco', 'R$ 6,18', 'R$ 77.250,00', 'Sim'], [4, 'Demais itens do lote (exemplo agrupado)', '1', 'lote', 'R$ 1.841.036,00', 'R$ 1.841.036,00', 'Não']],
      foot: ['', 'Total', '', '', '', 'R$ 2.066.126,00', ''] })),
    h('div', { className: 'two' },
      h(Card, { title: 'Dados da contratação' }, h(DL, { d: [['Órgão', 'Prefeitura Municipal de Araraquara'], ['CNPJ', '00.000.000/0001-00'], ['Unidade compradora', 'Secretaria de Administração'], ['Modo de disputa', 'Aberto'], ['Julgamento', 'Menor preço por item'], ['Registro de preços', 'Sim'], ['Amparo legal', 'Lei 14.133/2021, art. 28, I'], ['Nº controle PNCP', h('span', { className: 'mono' }, '00000000000100-1-000123/2026')]] })),
      h('div', { className: 'col' },
        h(Card, { title: 'Logística' }, h(DL, { d: [['Distância em linha reta', '32 km'], ['Por estrada (estimada)', '40 km'], ['Frete ida e volta', 'R$ 180'], ['Viagem aproximada', '35 min (só ida)']] })),
        h(Card, { title: 'Município', extra: h('button', { className: 'link small', onClick: function () { p.go('municipio'); } }, 'Ver município') }, h(DL, { d: [['População', '242 mil'], ['PIB 2023', 'R$ 11,8 bi'], ['Receita prevista', 'R$ 1,4 bi'], ['Abertas agora', '14']] })))),
    h('div', { className: 'two' },
      h(Card, { title: 'Arquivos' }, [['Edital', 'edital-pregao.pdf'], ['Termo de referência', 'termo-de-referencia.pdf'], ['Anexo', 'modelo-de-proposta.docx']].map(function (a) { return h('div', { key: a[1], className: 'row', style: { marginBottom: 6 } }, h('span', { className: 'tag' }, a[0]), h('a', null, a[1] + ' (PNCP) ↗')); })),
      h(Card, { title: 'Triagem e notas' }, h('div', { className: 'col' },
        h('div', { className: 'two' }, h('select', { className: 'field', 'aria-label': 'Responsável', defaultValue: 'Denner' }, ['Denner', 'Ana', 'Rafael'].map(function (x) { return h('option', { key: x }, x); })), h('input', { className: 'field', 'aria-label': 'Valor de proposta pretendido', defaultValue: 'R$ 1.890.000,00' })),
        h('textarea', { className: 'field', rows: 3, 'aria-label': 'Notas', defaultValue: 'Confirmar prazo de entrega parcelada e exigência de amostra.' }),
        h('div', { className: 'row' }, h(Button, { variant: 'primary' }, 'Salvar')),
        h('div', { className: 'small muted' }, '03/12 14:10 · Denner mudou Interessante → Em análise', h('br'), '02/12 09:02 · Ana marcou como Interessante')))),
    h('div', { className: 'phase' }, h('h2', null, 'Histórico de preços · fase 2'), h('p', { className: 'muted small' }, 'Preços homologados de itens parecidos na região nos últimos 12 meses e quem venceu. Oculto até haver dados.')));
}
function DL(p) { return h('dl', null, p.d.reduce(function (a, x) { a.push(h('dt', { key: x[0] }, x[0])); a.push(h('dd', { key: x[0] + 'v' }, x[1])); return a; }, [])); }

function Oportunidades(p) {
  var lanes = ['Interessante', 'Em análise', 'Proposta enviada', 'Ganha', 'Perdida'];
  var init = [[2, 'Interessante'], [4, 'Interessante'], [1, 'Em análise'], [3, 'Em análise'], [6, 'Proposta enviada'], [7, 'Ganha'], [8, 'Perdida']];
  var st = useState(init), over = useState(''), view = useState('quadro'), msg = useState('');
  function move(id, to) { st[1](st[0].map(function (c) { return c[0] === id ? [id, to] : c; })); msg[1](to === 'Descartada' ? 'Descartada. Informe o motivo no detalhe da licitação.' : ''); }
  function dnd(name) { return { onDragOver: function (e) { e.preventDefault(); over[1](name); }, onDragLeave: function () { over[1](''); }, onDrop: function (e) { e.preventDefault(); over[1](''); move(+e.dataTransfer.getData('text'), name); } }; }
  function lic(id) { return LIC.filter(function (l) { return l.id === id; })[0]; }
  var visible = st[0].filter(function (c) { return c[1] !== 'Descartada'; });
  return h(R.Fragment, null,
    h(Head, { title: 'Oportunidades' },
      h(Button, { variant: view[0] === 'quadro' ? 'on' : '', onClick: function () { view[1]('quadro'); } }, 'Quadro'),
      h(Button, { variant: view[0] === 'tabela' ? 'on' : '', onClick: function () { view[1]('tabela'); } }, 'Tabela'),
      h(Button, null, 'Exportar CSV')),
    h('div', { className: 'kpis', style: { maxWidth: 520 } }, h(Kpi, { rotulo: 'Taxa de vitória · 90 dias', valor: '38%', nota: 'ganhas ÷ (ganhas + perdidas)' }), h(Kpi, { rotulo: 'Valor ganho · 90 dias', valor: 'R$ 612 mil', nota: 'pelo valor da proposta' })),
    msg[0] && h('div', { className: 'notice info', role: 'status' }, msg[0]),
    view[0] === 'tabela' ? h(Card, { flush: true }, h(Table, { cols: ['Encerra', 'Município', 'Objeto', '#Valor', 'Status', 'Responsável'], rows: visible.map(function (c) { var l = lic(c[0]); return [h(Prazo, { dias: l.d, data: l.data }), h(Municipio, { id: l.c, go: p.go }), h('div', { className: 'obj' }, l.obj), l.v || 'Não informado', c[1], l.resp || '—']; }) })) :
      h(R.Fragment, null,
        h('div', { className: 'board' }, lanes.map(function (name) {
          var cs = visible.filter(function (c) { return c[1] === name; });
          return h('section', Object.assign({ key: name, className: 'lane' + (over[0] === name ? ' over' : ''), 'aria-label': name }, dnd(name)), h('div', { className: 'head' }, h('h2', null, name), h('span', { className: 'small muted' }, cs.length)),
            cs.map(function (c) {
              var l = lic(c[0]), closed = name === 'Ganha' || name === 'Perdida';
              return h('article', { key: l.id, className: 'kcard', draggable: true, onDragStart: function (e) { e.dataTransfer.setData('text', String(l.id)); } },
                h('div', null, closed ? h('span', { className: 'small muted' }, 'encerrada em 21/11') : h(Prazo, { dias: l.d, data: l.data })),
                h(Municipio, { id: l.c, go: p.go }),
                h('button', { className: 'link obj small', style: { color: 'var(--ink)' }, onClick: function () { p.go('detalhe'); } }, l.obj),
                h('div', { className: 'head small' }, h('b', null, l.v || 'Não informado'), h('span', { className: 'tag' }, l.resp || 'sem resp.')),
                h('select', { className: 'field', 'aria-label': 'Mover para', value: name, onChange: function (e) { move(l.id, e.target.value); } }, lanes.concat('Descartada').map(function (x) { return h('option', { key: x }, x); })));
            }));
        })),
        h('div', Object.assign({ className: 'drop' + (over[0] === 'Descartada' ? ' over' : '') }, dnd('Descartada')), 'Arraste aqui para descartar (pede o motivo)')));
}

function Alertas(p) {
  var on = useState([true, true, false]);
  var f = [['Limpeza até 150 km', 'Limpeza · até 150 km · encerra em mais de 3 dias', 34], ['Higiene · registro de preços', 'Higiene · até 200 km · só registro de preços', 19], ['Descartáveis urgentes', 'Descartáveis · até 100 km · encerra em até 7 dias', 5]];
  return h(R.Fragment, null,
    h(Head, { title: 'Alertas e filtros salvos', sub: 'E-mail diário às 7h, em dias úteis, para denner@exemplo.com.br' }, h(Button, { variant: 'primary', onClick: function () { p.go('licitacoes'); } }, 'Novo filtro a partir da lista')),
    h(Card, { flush: true }, h(Table, { cols: ['Nome', 'Filtros', 'Alerta diário', '#Bateram em 7 dias', ''], rows: f.map(function (x, i) {
      return [h('b', null, x[0]), x[1], h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: on[0][i], onChange: function () { var a = on[0].slice(); a[i] = !a[i]; on[1](a); } }), on[0][i] ? 'Ligado' : 'Desligado'), x[2], h('div', { className: 'row' }, h(Button, { onClick: function () { p.go('licitacoes'); } }, 'Abrir lista'), h(Button, { variant: 'ghost' }, 'Renomear'), h(Button, { variant: 'ghost' }, 'Excluir'))];
    }) })),
    h('div', { className: 'main-side' },
      h(Card, { title: 'Prévia do e-mail de hoje' }, h('p', { className: 'small muted', style: { marginBottom: 8 } }, 'Assunto: 17 licitações novas nos seus filtros · 04/12'), h(Table, { cols: ['Encerra', 'Município', 'Objeto', '#Valor', 'Link'], rows: LIC.slice(1, 4).map(function (l) { return [h(Prazo, { dias: l.d, data: l.data }), h(Municipio, { id: l.c }), h('div', { className: 'obj' }, l.obj), l.v || 'Não informado', h('a', null, 'Abrir')]; }) })),
      h(Card, { flush: true, title: 'Últimos envios' }, h(Table, { cols: ['Data', '#Licitações', 'Situação'], rows: [['04/12 07:00', 17, 'Entregue'], ['03/12 07:00', 9, 'Entregue'], ['02/12 07:00', 22, 'Entregue'], ['01/12 07:00', 14, 'Entregue']] }))));
}

function Coleta() {
  var ok = h('span', { className: 'tag info' }, 'OK');
  return h(R.Fragment, null,
    h(Head, { title: 'Coleta e cobertura', sub: 'Os dados estão atualizados? Quais municípios não aparecem?' }),
    h('div', { className: 'main-side' },
      h(Card, { flush: true, title: 'Estado dos jobs' }, h(Table, { cols: ['Job', 'Última execução', '#Duração', '#Novos', '#Alterados', '#Erros', 'Estado'], rows: [['varredura_abertas', '04/12 15:00', '58 min', 41, 87, 2, ok], ['detalhar_licitacao', 'contínuo', '—', 36, 12, 0, ok], ['classificar', '04/12 16:02', '4 s', 36, 0, 0, ok], ['fechar_encerradas', '04/12 16:01', '9 s', 0, 53, 0, ok], ['alertas_diarios', '04/12 07:00', '12 s', 3, 0, 0, ok], ['teste_contrato', '04/12 05:00', '31 s', 0, 0, 0, ok], ['municipios_sync', '01/12 02:00', '6 min', 0, 645, 0, ok]].map(function (r) { r[0] = h('span', { className: 'mono' }, r[0]); return r; }) })),
      h(Card, { title: 'Fila de detalhamento' }, h('div', { style: { fontSize: 26, fontWeight: 600, lineHeight: '32px' } }, '64'), h('p', null, 'licitações aguardando itens'), h('p', { className: 'small muted' }, 'Estimativa: cerca de 35 min. Prioridade: prazo mais próximo, depois menor distância.'), h('p', { className: 'small muted', style: { marginTop: 8 } }, 'Varredura em andamento: modalidade 6, página 31 de 72.'))),
    h(Card, { flush: true, title: 'Cobertura no raio · publicações no PNCP em 90 dias (menor primeiro)' }, h(Table, { cols: ['Município', '#Distância', '#População', '#Publicadas 90 d', 'Diagnóstico'], rows: [
      ['Município exemplo A', '88 km', '46 mil', 0, h('span', { className: 'tag warn' }, '! Verificar: obrigado e sem publicação')],
      ['Dourado', '55 km', '8 mil', 0, h('span', { className: 'tag' }, 'Obrigado a partir de abril/2027')],
      ['Município exemplo B', '121 km', '14 mil', 0, h('span', { className: 'tag' }, 'Obrigado a partir de abril/2027')],
      ['Brotas', '70 km', '23 mil', 7, '—'], ['Descalvado', '38 km', '31 mil', 19, '—'], ['Ibaté', '17 km', '32 mil', 24, '—']] })));
}

function Config() {
  var inc = useState('higiene, papel higiênico, sabonete, fralda'), exc = useState('hospitalar, odontológico');
  var n = Math.max(0, inc[0].split(',').filter(function (x) { return x.trim(); }).length * 23 - exc[0].split(',').filter(function (x) { return x.trim(); }).length * 7);
  function F(t, v, hint) { return h('label', { className: 'col', style: { gap: 4 } }, h('span', { className: 'small' }, t), h('input', { className: 'field', defaultValue: v }), hint && h('span', { className: 'small muted' }, hint)); }
  return h(R.Fragment, null,
    h(Head, { title: 'Configurações', sub: 'Somente administradores editam' }, h(Button, { variant: 'primary' }, 'Salvar alterações')),
    h('div', { className: 'main-side' },
      h('div', { className: 'col' },
        h(Card, { title: 'Categorias de material', extra: h(Button, null, 'Nova categoria') },
          h('div', { className: 'col' },
            h('div', { className: 'row' }, h(Button, { variant: 'on' }, 'Higiene'), h(Button, null, 'Limpeza'), h(Button, null, 'Descartáveis')),
            h('label', { className: 'col', style: { gap: 4 } }, 'Termos que incluem', h('textarea', { className: 'field', rows: 2, value: inc[0], onChange: function (e) { inc[1](e.target.value); } })),
            h('label', { className: 'col', style: { gap: 4 } }, 'Termos que excluem', h('textarea', { className: 'field', rows: 2, value: exc[0], onChange: function (e) { exc[1](e.target.value); } })),
            h('label', { className: 'check' }, h('input', { type: 'checkbox', defaultChecked: true }), 'Categoria ativa'),
            h('div', { className: 'notice info', role: 'status' }, 'Prévia ao vivo: esta regra pega ' + n + ' licitações abertas (número simulado).'))),
        h(Card, { flush: true, title: 'Usuários e papéis', extra: h('span', { className: 'small muted' }, 'Acesso liberado no Cloudflare Access') }, h(Table, { cols: ['Nome', 'E-mail', 'Papel'], rows: [['Denner', 'denner@exemplo.com.br', 'admin'], ['Ana', 'ana@exemplo.com.br', 'equipe'], ['Rafael', 'rafael@exemplo.com.br', 'equipe']].map(function (u) { u[2] = h('select', { className: 'field', 'aria-label': 'Papel de ' + u[0], defaultValue: u[2] }, h('option', null, 'admin'), h('option', null, 'equipe')); return u; }) }))),
      h(Card, { title: 'Parâmetros' }, h('div', { className: 'col' },
        F('Origem', 'São Carlos (-22,02, -47,89)'), F('Raio padrão (km)', '200', 'Valor inicial dos filtros. Cobre 302 municípios.'), F('Raio de detalhamento (km)', '300', 'Só dentro dele itens e arquivos são coletados.'), F('Custo de frete (R$/km)', '2,25', 'Valor de exemplo, a definir.')))));
}

/* mapa esquemático: projeção simples em km a partir de São Carlos */
function MapaSP(p) {
  var sel = p.sel, set = p.onSelect;
  var S = 1.55, W = 760, H = 585, cx = 400, cy = 292;
  function xy(c) { return [cx + (c[4] + 47.89) * 102.8 * S, cy - (c[3] + 22.02) * 111 * S]; }
  function fill(n) { return n >= 25 ? 'var(--scale-4)' : n >= 10 ? 'var(--scale-3)' : n >= 3 ? 'var(--scale-2)' : n > 0 ? 'var(--scale-1)' : 'var(--surface)'; }
  return h('div', { className: 'col' },
    h('div', { className: 'legend' }, [['0', 'var(--surface)'], ['1–2', 'var(--scale-1)'], ['3–9', 'var(--scale-2)'], ['10–24', 'var(--scale-3)'], ['25+', 'var(--scale-4)']].map(function (l) { return h('span', { key: l[0] }, h('i', { style: { background: l[1], border: '1px solid var(--line-strong)' } }), l[0] + ' abertas'); })),
    h('svg', { viewBox: '0 0 ' + W + ' ' + H, style: { width: '100%', maxHeight: 580, background: 'var(--surface-2)', borderRadius: 6 }, role: 'group', 'aria-label': 'Mapa esquemático das licitações abertas' },
      [100, 200, 300].map(function (r) { return h('g', { key: r }, h('circle', { cx: cx, cy: cy, r: r * S, fill: 'none', stroke: 'var(--line-strong)', strokeDasharray: p.raio === r ? '' : '4 4' }), h('text', { x: cx + r * S * 0.707 + 4, y: cy + r * S * 0.707 + 10, fontSize: 11, fill: 'var(--ink-muted)' }, r + ' km')); }),
      Object.keys(CIDADES).map(function (k) {
        var c = CIDADES[k], q = xy(c), out = p.raio && c[1] > p.raio;
        return h('g', { key: k, opacity: out ? 0.3 : 1, style: { cursor: 'pointer' }, tabIndex: 0, role: 'button', 'aria-label': c[0] + ': ' + c[5] + ' abertas', onClick: function () { set && set(k); }, onKeyDown: function (e) { if (e.key === 'Enter') set && set(k); } },
          h('circle', { cx: q[0], cy: q[1], r: 7 + Math.sqrt(c[5]), fill: fill(c[5]), stroke: sel === k ? 'var(--ink)' : 'var(--line-strong)', strokeWidth: sel === k ? 3 : 1 }));
      }),
      Object.keys(CIDADES).filter(function (k) { return CIDADES[k][5] >= 10 || k === 'saocarlos' || sel === k; }).map(function (k) {
        var c = CIDADES[k], q = xy(c), below = k === 'saocarlos';
        return h('text', { key: 't' + k, x: q[0], y: below ? q[1] + 22 + Math.sqrt(c[5]) : q[1] - 11 - Math.sqrt(c[5]), fontSize: 12, textAnchor: 'middle', fill: 'var(--ink)', stroke: 'var(--surface-2)', strokeWidth: 3, paintOrder: 'stroke', pointerEvents: 'none' }, k === 'saocarlos' ? 'São Carlos (origem)' : c[0]);
      })),
    h('p', { className: 'small muted' }, 'Esquema para validar a interação. A versão final usa MapLibre com os contornos municipais do IBGE.'));
}
function Mapa(p) {
  var sel = useState('araraquara'), c = CIDADES[sel[0]];
  var list = LIC.filter(function (l) { return l.c === sel[0]; });
  return h(R.Fragment, null,
    h(Head, { title: 'Mapa', sub: 'Mesmos filtros da lista: Todas as categorias · até 300 km' }, h(Button, { onClick: function () { p.go('licitacoes'); } }, 'Editar filtros na lista')),
    h('div', { className: 'main-side' },
      h(Card, null, h(MapaSP, { sel: sel[0], onSelect: sel[1] })),
      h(Card, { title: c[0] }, h('p', { className: 'small muted' }, c[1] + ' km · ' + c[2] + ' hab. · ' + c[5] + ' abertas'),
        list.length ? list.map(function (l) { return h('div', { key: l.id, className: 'col', style: { gap: 4, marginTop: 12 } }, h('div', null, h(Prazo, { dias: l.d, data: l.data })), h('button', { className: 'link', onClick: function () { p.go('detalhe'); } }, l.obj), h('b', { className: 'small' }, l.v || 'Não informado')); }) : h('p', { style: { marginTop: 12 } }, 'Sem linhas de exemplo para este município.'),
        h('div', { style: { marginTop: 12 } }, h(Button, { onClick: function () { p.go('municipio'); } }, 'Ver município')))));
}

function Municipios(p) {
  var rows = [['ribeirao', 'R$ 16,2 bi', 'R$ 4,6 bi', 31, 74, 'R$ 28,4 mi'], ['campinas', '—', '—', 58, 66, 'R$ 24,9 mi'], ['piracicaba', '—', '—', 22, 41, 'R$ 12,7 mi'], ['araraquara', 'R$ 11,8 bi', 'R$ 1,4 bi', 14, 38, 'R$ 9,8 mi'], ['bauru', '—', '—', 27, 33, 'R$ 8,1 mi'], ['rioclaro', '—', '—', 9, 21, 'R$ 4,3 mi'], ['descalvado', '—', '—', 4, 9, 'R$ 1,1 mi'], ['dourado', '—', '—', 0, 0, '—']];
  return h(R.Fragment, null,
    h(Head, { title: 'Municípios', sub: 'Onde prospectar · ordenado por valor em 90 dias dentro do raio de 200 km' }, h(Button, null, 'Exportar CSV')),
    h(Card, { flush: true }, h(Table, { cols: ['Município', '#Distância', '#População', '#PIB', '#Receita prev.', '#Abertas', '#Nossas cat. 90 d', '#Valor 90 d ▼', 'Cobertura PNCP'], rows: rows.map(function (r) {
      var c = CIDADES[r[0]];
      return [h('button', { className: 'link', onClick: function () { p.go('municipio'); } }, c[0]), c[1] + ' km', c[2], r[1], r[2], r[3], r[4], r[5], r[0] === 'dourado' ? h('span', { className: 'tag' }, 'a partir de abril/2027') : h('span', { className: 'tag info' }, 'Publica')];
    }) })),
    h('p', { className: 'small muted' }, 'Valores ilustrativos. “—” = ainda não preenchido no protótipo.'));
}
function HBars(p) { return h('div', { className: 'col', style: { gap: 6 } }, p.d.map(function (x) { return h('div', { className: 'hbar', key: x[0] }, h('span', null, x[0]), h('span', null, h('i', { style: { width: x[1] + '%' } })), h('span', { className: 'num' }, x[2])); })); }
function MunicipioPag(p) {
  return h(R.Fragment, null,
    h('div', null, h('button', { className: 'link small', onClick: function () { p.go('municipios'); } }, '← Municípios')),
    h(Head, { title: 'Araraquara', sub: '40 km por estrada · 242 mil hab. · faixa 100 a 500 mil' }, h(Button, { variant: 'primary', onClick: function () { p.go('licitacoes'); } }, 'Ver licitações abertas')),
    h('div', { className: 'kpis' }, [['População 2022', '242 mil'], ['Área', '1.004 km²'], ['PIB 2023', 'R$ 11,8 bi'], ['Receita prevista', 'R$ 1,4 bi'], ['Distância', '40 km']].map(function (k) { return h(Kpi, { key: k[0], rotulo: k[0], valor: k[1] }); })),
    h('div', { className: 'two' },
      h(Card, { title: 'Compras por categoria · 12 meses' }, h(HBars, { d: [['Higiene', 100, 'R$ 5,2 mi'], ['Limpeza', 62, 'R$ 3,2 mi'], ['Descartáveis', 27, 'R$ 1,4 mi']] })),
      h(Card, { flush: true, title: 'Órgãos compradores' }, h(Table, { cols: ['Órgão', '#Abertas'], rows: [['Prefeitura Municipal', 9], ['Autarquia de água e esgoto (exemplo)', 3], ['Fundo Municipal de Saúde (exemplo)', 2]] }))),
    h(Card, { flush: true, title: 'Licitações abertas' }, h(TabelaLicitacoes, { rows: [LIC[2]], go: p.go })),
    h('div', { className: 'phase' }, h('h2', null, 'Fornecedores que mais vencem aqui · fase 2'), h('p', { className: 'muted small' }, 'Aparece depois do job de resultados.')));
}
function Precos() {
  var q = useState('papel higiênico folha dupla');
  return h(R.Fragment, null,
    h(Head, { title: 'Preços e concorrência', sub: 'Fase 2 · disponível após 30 dias de resultados coletados' }, h('input', { className: 'field', style: { width: 320 }, value: q[0], 'aria-label': 'Descrição do item', onChange: function (e) { q[1](e.target.value); } }), h(Button, { variant: 'primary' }, 'Buscar')),
    h('div', { className: 'kpis' }, h(Kpi, { rotulo: 'Mínimo por rolo', valor: 'R$ 1,09' }), h(Kpi, { rotulo: 'Mediana por rolo', valor: 'R$ 1,38', nota: 'base: 42 resultados' }), h(Kpi, { rotulo: 'Máximo por rolo', valor: 'R$ 1,96' })),
    h('div', { className: 'main-side' },
      h(Card, { flush: true, title: 'Resultados recentes' }, h(Table, { cols: ['Data', 'Município', '#Quantidade', '#Preço unit.', 'Vencedor'], rows: [['28/11', h(Municipio, { id: 'matao' }), '20.000', 'R$ 1,31', 'Fornecedor Exemplo A'], ['21/11', h(Municipio, { id: 'jau' }), '12.400', 'R$ 1,44', 'Fornecedor Exemplo B'], ['14/11', h(Municipio, { id: 'rioclaro' }), '36.000', 'R$ 1,19', 'Fornecedor Exemplo A'], ['07/11', h(Municipio, { id: 'limeira' }), '8.000', 'R$ 1,62', 'Fornecedor Exemplo C']] })),
      h(Card, { title: 'Quem mais vence na região' }, h(HBars, { d: [['Fornecedor Exemplo A', 100, '14'], ['Fornecedor Exemplo B', 64, '9'], ['Fornecedor Exemplo C', 36, '5']] }))));
}

var PAGES = { painel: Painel, licitacoes: Licitacoes, detalhe: Detalhe, oportunidades: Oportunidades, alertas: Alertas, coleta: Coleta, config: Config, mapa: Mapa, municipios: Municipios, municipio: MunicipioPag, precos: Precos };
function Prototipo(p) {
  var r = useState(p.start || 'painel');
  function go(x) { r[1](x); window.scrollTo(0, 0); }
  return h(Shell, { route: r[0], go: go }, h(PAGES[r[0]], { go: go, key: r[0] }));
}
function page(name) { return function () { return h(Prototipo, { start: name }); }; }

window.RadarSP = {
  Prototipo: Prototipo, PagPainel: page('painel'), PagLicitacoes: page('licitacoes'), PagDetalhe: page('detalhe'), PagOportunidades: page('oportunidades'), PagAlertas: page('alertas'), PagColeta: page('coleta'), PagConfig: page('config'), PagMapa: page('mapa'), PagMunicipios: page('municipios'), PagMunicipio: page('municipio'), PagPrecos: page('precos'),
  Button: Button, Prazo: Prazo, Municipio: Municipio, Triagem: Triagem, Kpi: Kpi, TabelaLicitacoes: TabelaLicitacoes, RodapeAtualizacao: RodapeAtualizacao, GraficoDiario: GraficoDiario
};
})();

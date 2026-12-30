// Regera src/app/ds.css a partir do design system (tokens.json + bundle.css): node scripts/gerar-css-ds.cjs
const fs = require('fs');
const t = JSON.parse(fs.readFileSync('design-system/project/tokens.json', 'utf8'));
const light = [], dark = [];
for (const k of t.color.tokens) { light.push(`--${k.name}:${k.value.light}`); dark.push(`--${k.name}:${k.value.dark}`); }
for (const k of t.spacing.tokens) light.push(`--${k.name}:${k.value}`);
for (const k of t.radius.tokens) light.push(`--${k.name}:${k.value}`);
light.push(`--font-sans:var(--font-plex-sans), ${t.type.families.sans}`);
light.push(`--font-mono:var(--font-plex-mono), ${t.type.families.mono}`);
const css = fs.readFileSync('design-system/project/components/bundle.css', 'utf8').replace(/^@import[^\n]*\n/m, '');
fs.writeFileSync('src/app/ds.css', `/* Gerado a partir de design-system/project (tokens.json + components/bundle.css). Não edite à mão: rode node scripts/gerar-css-ds.cjs */
/* ---------- tokens ---------- */
:root{${light.join(';')}}
[data-theme=dark]{${dark.join(';')}}
@media (prefers-color-scheme: dark){:root:not([data-theme=light]){${dark.join(';')}}}

/* ---------- componentes do design system ---------- */
${css}
`);
console.log('src/app/ds.css atualizado');

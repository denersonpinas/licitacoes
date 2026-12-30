Ferramenta interna para decidir, a partir de São Carlos, **"vale a pena participar desta?"**. A lista de licitações é a tela central; as outras alimentam a decisão que acontece nela. Os mockups estão em **Componentes**: abra *Protótipo* para navegar entre as 11 páginas. Todos os dados exibidos são fictícios.

## Texto

- Português do Brasil, direto, sem emoji. Botões começam com verbo: "Salvar filtro", "Abrir edital".
- Prazo: relativo mais data, "em 3 dias · 07/12". No último dia, mostre a hora.
- Município nunca aparece sozinho: "Araraquara · 40 km · 242 mil hab.".
- Dinheiro: abreviado em listas (R$ 2,07 mi), completo no detalhe (R$ 2.066.126,00). Zero vira "Não informado".
- Link externo: diga o destino, abra em nova aba.

## Cor

- `urgent` e `warn` significam atenção com tempo ou com os dados: prazo, coleta atrasada, município sem publicação. Nunca decoração.
- Gráficos e mapa usam a escala de um só matiz `scale-1` a `scale-4`.
- `primary` para ação, link e foco; `primary-soft` para seleção e termo buscado.
- Cor nunca é o único sinal: o selo de prazo tem texto e "!" no nível vermelho.
- Texto em `ink` e `ink-muted` sobre `bg`, `surface` e `surface-2`; campos com borda `line-strong`.

## Tipografia e forma

- IBM Plex Sans com números tabulares; IBM Plex Mono só para números de controle e nomes de job.
- `titulo-pagina`, `titulo-bloco`, `corpo`, `apoio`, `indicador`.
- Densidade de ferramenta de trabalho: células com `space-2`, cartões com `space-4`.
- Raios `radius-sm` (selos), `radius-md` (controles), `radius-lg` (cartões). Bordas em vez de sombras.

## Layout

- Desktop primeiro, base de 1280 px.
- Barra superior com navegação e busca global; rodapé fixo com a idade dos dados.
- Listas com filtros à esquerda e tabela à direita. Filtros vão para a URL.
- Foco visível: contorno de 2 px em `primary`.
- Toda ação por arraste tem alternativa por teclado (no quadro, o seletor "Mover para").

## Ícones

Não há logotipo nem biblioteca de ícones definidos nas fontes. A marca é o texto "Radar SP" (nome provisório) e os sinais são texto: "!", "↗", "←". Na implementação com shadcn/ui, `lucide` é a escolha natural.

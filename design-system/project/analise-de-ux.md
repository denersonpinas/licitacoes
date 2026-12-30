# Análise de design da documentação

A documentação está sólida para desenhar: cada página responde a uma pergunta e as regras de leitura são claras. Os pontos abaixo precisam de decisão antes do desenvolvimento.

## Inconsistências

| Ponto | O que o documento diz | Proposta usada no mockup |
|---|---|---|
| Escopo do MVP | "7 páginas no MVP" (P0), mas o plano de 6 semanas também entrega as 3 páginas P1 | Combinar com o stakeholder se o MVP são 7 ou 10 páginas |
| Mapa na lista | A alternância lista/mapa está na página P0, na semana 3; o mapa é P1, semana 6 | Esconder a alternância até a semana 6 |
| Painel | É P0 e rota `/`, mas só chega na semana 5 | Até lá, `/` redireciona para `/licitacoes` |
| Data da sessão | A linha do tempo pede; o modelo de dados não tem o campo | Conferir se o PNCP informa; senão, retirar |
| Tempo de viagem | Aparece em Logística sem campo nem fórmula | Definir velocidade média em Configurações |
| Critério de julgamento | Pedido nos dados da contratação, mas é campo do item | Mostrar o valor comum, ou "varia por item" |
| Uso de cor | "Só para urgência", mas há rodapé âmbar, mapa colorido e gráfico por categoria | Vermelho e âmbar para atenção; gráficos e mapa em um só matiz |
| Dois raios | Filtro padrão de 200 km e detalhamento de 300 km | Manter, e avisar quando o filtro passar do raio de detalhamento, pois não há itens |

## Lacunas

- Estados vazio, carregando e erro não foram descritos.
- Não está claro o que o papel `equipe` pode ver em `/admin`. Sugestão: todos veem Coleta; só `admin` edita Configurações.
- Descarte pede motivo, também no descarte em massa.
- O quadro não tem colunas "nova" e "descartada". Foi criada uma área de descarte abaixo dele.
- Taxa de vitória sem fórmula. Assumido: ganhas ÷ (ganhas + perdidas).
- A soma de valor estimado ignora os 17% sem valor. O indicador mostra quantas ficaram de fora.
- Filtros salvos precisam de renomear e excluir.
- "Encerra em 0 dias" é ruim de ler: mostrar "encerra hoje" e a hora.
- Painel "numa tela": cinco blocos com até 10 linhas não cabem em 1366 × 768. Usadas duas colunas e menos linhas, com "Ver todas".
- Uso em celular não foi mencionado. O mockup é desktop.

## Não desenhado

Versão móvel, estados de carregamento e erro, mapa com contornos reais do IBGE e a ordem das colunas com ordenação por clique.

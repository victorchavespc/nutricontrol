# NutriControl

PWA em português do Brasil para registrar o fornecimento de suplementos a lotes de gado e calcular o consumo. Quem usa é o funcionário da fazenda, no celular, sob sol e sem internet.

Converse com o dono do projeto em português e em linguagem simples.

## Comandos

- Testes: `node --test` (Node 22 ou mais novo). Rode antes de cada commit.
- Abrir no computador: `python3 -m http.server 8000` e acessar `http://localhost:8000/`. Abrir o `index.html` direto do disco não funciona.

## Tecnologia

- HTML, CSS e JavaScript puros, com módulos ES. Sem framework, sem etapa de build, sem dependências externas e sem CDN.
- Roda no GitHub Pages em subpasta: só caminhos relativos, inclusive em `manifest.webmanifest` e `sw.js`.
- Dados só no aparelho, em IndexedDB. Sem servidor e sem login.
- Prioridade para iPhone (Safari, Tela de Início), sem perder Android e computador. Campos com fonte de 16px ou mais, teclado decimal e vírgula como separador.
- **Mudou qualquer arquivo do aplicativo? Aumente a versão em `sw.js` e em `js/versao.js`.** Sem isso, quem já instalou continua com a versão antiga. Arquivo novo entra na lista `ARQUIVOS` de `sw.js`. O `testes/pwa.test.js` confere se as versões são iguais e se a lista está completa, mas não percebe se você esqueceu de aumentar a versão.

## Onde fica cada coisa

| Arquivo | Função |
|---|---|
| `js/calculo.js` | Regras de cálculo. Só funções puras |
| `js/dados.js` | Único módulo que lê e grava dados |
| `js/backup.js` | Formato, validação e lembrete do backup. Funções puras |
| `js/resumo.js` | Texto para compartilhar. Funções puras |
| `js/formatos.js` | Números e datas no padrão brasileiro. Funções puras |
| `js/constantes.js` | Listas de opções e textos de aviso |
| `js/exemplo.js` | Dados de demonstração |
| `js/ui.js`, `js/grafico.js` | Peças de tela e gráfico |
| `js/telas/` | Uma tela ou grupo de telas por arquivo |
| `js/app.js` | Navegação, moldura e versão nova |

## Dados

- Telas nunca acessam o IndexedDB: tudo passa por `js/dados.js`, para um dia ligar um servidor sem mexer nelas.
- Todo registro tem `id` (UUID), `fazendaId`, `dataHora` (do evento), `criadoEm`, `atualizadoEm`, `responsavel` e `situacaoSync: "local"`.
- Editar ou excluir nunca apaga. Cada mudança grava, na mesma transação, uma linha em `alteracoes` com o registro anterior inteiro, a data e o responsável. Excluir só preenche `excluidoEm`.
- Única exceção: apagar a demonstração remove de verdade tudo o que tem `exemplo: true`.
- Mudou o formato dos dados? Aumente `VERSAO_BANCO` em `js/dados.js` e `VERSAO_FORMATO` em `js/backup.js`, e continue aceitando backups antigos.

## Regras de cálculo

- Um cocho por lote.
- Desaparecimento (kg) = saldo inicial após abastecer + fornecimentos no intervalo - sobra final - perdas. O intervalo vai de uma leitura de sobra até a seguinte.
- Animais-dia = soma de animais x fração de dia, respeitando as movimentações dentro do intervalo.
- Kg-dia = soma de animais x peso médio vigente x fração de dia.
- g/cabeça/dia = kg x 1000 / animais-dia.
- g/100 kg PV/dia = kg x 1000 x 100 / kg-dia.
- % PV/dia = kg / kg-dia x 100.
- Desvio (%) = (consumo - meta) / meta x 100, com a meta que valia na data do registro.
- Sem leitura de sobra: "consumo aparente (estimativa)".
- Faltando dados: "dados incompletos". Falta de lançamento nunca é consumo zero.
- Sobra maior que o saldo possível: avisar inconsistência e não calcular.
- Troca de produto encerra o intervalo. Nunca somar produtos diferentes. Se a sobra do produto antigo ficou no cocho, o intervalo seguinte é incompleto.
- O resultado se chama "consumo estimado", nunca ingestão real.

### Como os casos não descritos acima foram resolvidos

Mude só com o acordo do dono do projeto.

- **Meta do intervalo**: a que valia no lançamento que fecha o intervalo. Se ela mudou no meio, aparece um aviso.
- **Primeira meta do produto** vale desde sempre (`vigenteDesde: null`), para lançamentos retroativos anteriores ao cadastro.
- **Ordem dentro do lançamento**: ler a sobra, descontar perdas "antes", abastecer, descontar perdas "depois". A perda "antes" fecha o intervalo anterior e a "depois" entra no seguinte.
- **Consumo aparente**: sem leitura no fim, supõe cocho vazio no abastecimento seguinte. Sem leitura no início, supõe cocho vazio antes do primeiro abastecimento. Quando chega uma leitura, os trechos aparentes desde a leitura anterior viram um só intervalo estimado.
- **Cocho vazio nas duas leituras e nada fornecido**: dados incompletos, e não zero. Já sobra igual ao saldo é zero medido.
- **Inspeção** vale para o produto que está no cocho naquela data.
- **Troca sem informação sobre a sobra antiga**: supõe que ela ficou.
- **Depois do intervalo com mistura**, o seguinte volta a ser calculado, com aviso se ainda havia sobra na leitura.
- **Sem peso médio**: calcula por cabeça e mostra "dados incompletos" nas unidades por peso vivo.

## Limites que não podem ser ultrapassados

- Não inventar limites nutricionais nem orientação sobre ureia. Só mostrar o que foi cadastrado.
- Nunca dizer que o consumo está "seguro". Só dentro ou fora da faixa cadastrada.
- Demonstração sempre marcada "EXEMPLO - NÃO USAR".
- Repositório público: nenhum dado real de fazenda, pessoa ou backup em código, teste, commit ou imagem. Manter o meta `noindex`.
- Texto digitado pela pessoa entra na tela como texto puro. Nunca usar `innerHTML`.

## Visual

Botões grandes, alto contraste, legível ao sol e uma ação principal por tela. Não criar logotipo da empresa.

## Fora do escopo agora

Login, estoque, custos, alertas, fotos, PDF e servidor. Não criar telas vazias para isso.

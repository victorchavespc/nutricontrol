// Painel do lote e resumo para compartilhar.

import { calcularIntervalos, produtoNoCocho, resumirConsumo, situacaoDoLoteEm, temConsumo } from '../calculo.js';
import { MOTIVOS, NOME_SITUACAO, TIPOS_MOVIMENTACAO, TIPOS_SOBRA } from '../constantes.js';
import { dados } from '../dados.js';
import { dataHora, diaEMes, duracao, haQuantoTempo, kg, numero, percentualComSinal } from '../formatos.js';
import { graficoDoConsumo } from '../grafico.js';
import { descreverFaixa, linkDoWhatsApp, montarResumo, valoresDoConsumo } from '../resumo.js';
import { avisar, botao, caixa, campoSelecao, cartao, el, linkBotao, listaCurta, nota } from '../ui.js';
import { avisoDoProduto, avisosDoIntervalo, contaDoIntervalo, porqueNaoCalculou, seloDePosicao } from './comum.js';

const dobra = (titulo, ...filhos) => el('details', { class: 'dobra' }, el('summary', {}, titulo), ...filhos);

function destaqueDoConsumo(i, produto) {
  const [principal, ...demais] = valoresDoConsumo(i);
  return [
    el('p', { class: 'rotulo-valor' }, NOME_SITUACAO[i.situacao]),
    principal.valor === null
      ? el('p', { class: 'situacao' }, `Dados incompletos para ${principal.rotulo}`)
      : el('p', { class: 'valor-grande' }, principal.texto, el('small', {}, principal.rotulo)),
    i.desvioPct === null ? null : el('p', { class: 'desvio-grande' }, `${percentualComSinal(i.desvioPct)} em relação à meta`),
    seloDePosicao(i.posicao),
    el('ul', { class: 'valores-menores' }, demais.filter((v) => v.valor !== null).map((v) => el('li', {}, v.completo))),
    nota(`De ${dataHora(i.inicio)} a ${dataHora(i.fim)} (${duracao(i.dias)})`),
    nota(`Produto: ${produto?.nome ?? '-'}`),
    nota(`Meta: ${descreverFaixa(i.faixa)}`),
    avisosDoIntervalo(i),
    dobra('Ver a conta', contaDoIntervalo(i, produto)),
  ];
}

function linhaDoPeriodo(i, produto) {
  const [principal] = valoresDoConsumo(i);
  const calculado = temConsumo(i);
  return el('details', { class: 'item' },
    el('summary', {},
      el('span', { class: 'item-data' }, `${diaEMes(i.inicio)} a ${diaEMes(i.fim)}`),
      el('strong', {}, calculado && principal.valor !== null ? principal.completo : NOME_SITUACAO[calculado ? 'incompleto' : i.situacao]),
      el('small', {}, calculado
        ? [i.situacao === 'aparente' ? 'aparente (estimativa)' : null, i.desvioPct === null ? null : `desvio ${percentualComSinal(i.desvioPct)}`].filter(Boolean).join(' · ')
        : MOTIVOS[i.motivo])),
    seloDePosicao(i.posicao), avisosDoIntervalo(i), contaDoIntervalo(i, produto));
}

function linhaDoLancamento(l, produto) {
  const abasteceu = l.tipo === 'abastecimento';
  const sacos = l.unidade === 'saco' ? ` (${numero(l.quantidade, 2)} ${l.quantidade === 1 ? 'saco' : 'sacos'})` : '';
  const sobra = l.sobraTipo === 'nao_verificada' ? 'Sobra não verificada' : `Sobra ${kg(l.sobraKg)} (${TIPOS_SOBRA[l.sobraTipo].toLowerCase()})`;
  return [
    el('span', { class: 'item-data' }, dataHora(l.dataHora)),
    el('strong', {}, abasteceu ? `Forneceu ${kg(l.fornecidoKg)}${sacos}` : 'Só inspeção'),
    el('small', {}, [
      abasteceu ? produto?.nome : null, sobra, l.perdaKg > 0 ? `Perda ${kg(l.perdaKg)}` : null,
      l.condicaoCocho ? `Cocho ${l.condicaoCocho.toLowerCase()}` : null, l.observacao || null,
    ].filter(Boolean).join(' · ')),
  ];
}

function linhaDaMovimentacao(m) {
  const texto = m.tipo === 'peso' ? `${TIPOS_MOVIMENTACAO.peso}: ${numero(m.pesoMedioKg)} kg` : `${TIPOS_MOVIMENTACAO[m.tipo]} de ${numero(m.quantidade, 0)} animais`;
  return [
    el('span', { class: 'item-data' }, dataHora(m.dataHora)),
    el('strong', {}, texto),
    el('small', {}, [m.tipo !== 'peso' && m.pesoMedioKg ? `Peso médio ${numero(m.pesoMedioKg)} kg` : null, m.observacao || null].filter(Boolean).join(' · ')),
  ];
}

export async function telaPainel({ params: [loteId], agora }) {
  const pacote = await dados.carregarLote(loteId);
  if (!pacote) return null;
  const { lote, pasto, produtos, movimentacoes, lancamentos, lancamentosExcluidos } = pacote;
  const intervalos = calcularIntervalos(pacote);
  const { ultimo, ultimoCalculado, motivo } = resumirConsumo(intervalos, lancamentos);
  const situacao = situacaoDoLoteEm(lote, movimentacoes, agora);
  const achar = (id) => produtos.find((p) => p.id === id) ?? null;
  const recente = [...lancamentos].sort((a, b) => a.dataHora.localeCompare(b.dataHora)).pop();
  const produtoAtual = achar(produtoNoCocho(lancamentos, agora));

  const usados = [...new Set(intervalos.map((i) => i.produtoId))].reverse();
  const areaDoGrafico = el('div');
  const desenhar = (id) => areaDoGrafico.replaceChildren(graficoDoConsumo(intervalos.filter((i) => i.produtoId === id), achar(id)));
  const escolha = usados.length > 1
    ? campoSelecao({ rotulo: 'Produto no gráfico', opcoes: usados.map((id) => ({ valor: id, texto: achar(id)?.nome ?? '-' })), valor: usados[0], aoMudar: () => desenhar(escolha.valor()) })
    : null;
  if (usados.length) desenhar(usados[0]);

  const registros = [
    ...lancamentos.map((l) => ({ quando: l.dataHora, no: () => el('a', { class: 'item', href: `#/lancamento/${l.id}` }, linhaDoLancamento(l, achar(l.produtoId))) })),
    ...movimentacoes.map((m) => ({ quando: m.dataHora, no: () => el('a', { class: 'item', href: `#/movimentacao/${m.id}` }, linhaDaMovimentacao(m)) })),
  ].sort((a, b) => b.quando.localeCompare(a.quando));

  return {
    titulo: lote.nome,
    voltar: '#/',
    corpo: [
      el('p', { class: 'nota' }, [
        lote.categoria, pasto?.nome, `${numero(situacao?.animais ?? null, 0)} animais`,
        situacao?.pesoMedioKg ? `${numero(situacao.pesoMedioKg)} kg em média` : 'peso médio não informado',
      ].filter(Boolean).join(' · ')),
      cartao(
        el('h2', {}, 'Último consumo'),
        ultimo
          ? temConsumo(ultimo)
            ? destaqueDoConsumo(ultimo, achar(ultimo.produtoId))
            : [
                porqueNaoCalculou(ultimo),
                nota(`Período de ${dataHora(ultimo.inicio)} a ${dataHora(ultimo.fim)}`),
                dobra('Ver os dados', contaDoIntervalo(ultimo, achar(ultimo.produtoId))),
                ultimoCalculado ? [el('h3', {}, 'Último período calculado'), destaqueDoConsumo(ultimoCalculado, achar(ultimoCalculado.produtoId))] : null,
              ]
          : caixa('atencao', NOME_SITUACAO.incompleto, el('p', {}, MOTIVOS[motivo])),
        recente ? nota(`Último lançamento: ${haQuantoTempo(recente.dataHora, agora)}`) : null),
      avisoDoProduto(produtoAtual),
      el('div', { class: 'dupla' },
        linkBotao('Movimentar animais', `#/lote/${lote.id}/movimentar`, 'secundario'),
        linkBotao('Compartilhar resumo', `#/lote/${lote.id}/resumo`, 'secundario')),
      usados.length ? cartao(el('h2', {}, 'Consumo ao longo do tempo'), escolha?.no, areaDoGrafico) : null,
      intervalos.length ? cartao(el('h2', {}, 'Períodos'), nota('Toque para ver a conta.'),
        listaCurta([...intervalos].reverse().map((i) => linhaDoPeriodo(i, achar(i.produtoId))), { limite: 8 })) : null,
      cartao(
        el('h2', {}, 'Lançamentos e movimentações'),
        registros.length ? [nota('Toque para ver ou corrigir.'), listaCurta(registros.map((r) => r.no()), { limite: 12 })] : nota('Nada lançado ainda.'),
        lancamentosExcluidos.length
          ? dobra(`Lançamentos excluídos (${lancamentosExcluidos.length})`, listaCurta(
              [...lancamentosExcluidos].sort((a, b) => b.dataHora.localeCompare(a.dataHora)).map((l) =>
                el('div', { class: 'item' }, linhaDoLancamento(l, achar(l.produtoId)), nota(`Excluído em ${dataHora(l.excluidoEm)}`)))))
          : null),
    ],
    acao: linkBotao('Novo lançamento', `#/lancar/${lote.id}`, 'principal'),
  };
}

export async function telaResumo({ params: [loteId], agora }) {
  const pacote = await dados.carregarLote(loteId);
  if (!pacote) return null;
  const texto = montarResumo({ ...pacote, intervalos: calcularIntervalos(pacote), agora });
  const whatsapp = (classe) => linkBotao('Abrir no WhatsApp', linkDoWhatsApp(texto), classe, { target: '_blank', rel: 'noopener noreferrer' });
  const copiar = botao('Copiar texto', async () => {
    try {
      await navigator.clipboard.writeText(texto);
      avisar('Texto copiado.');
    } catch {
      avisar('Não foi possível copiar. Segure o dedo sobre o texto para selecionar.');
    }
  }, 'secundario');
  const compartilhar = botao('Compartilhar', async () => {
    try {
      await navigator.share({ text: texto });
    } catch (erro) {
      if (erro.name !== 'AbortError') avisar('Não foi possível compartilhar. Use o botão do WhatsApp.');
    }
  }, 'principal');
  const temCompartilhar = Boolean(navigator.share);
  return {
    titulo: 'Resumo do lote',
    voltar: `#/lote/${loteId}`,
    corpo: [el('pre', { class: 'resumo' }, texto), temCompartilhar ? whatsapp('secundario') : null, copiar],
    acao: temCompartilhar ? compartilhar : whatsapp('principal'),
  };
}

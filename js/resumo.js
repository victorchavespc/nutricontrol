// Texto do lote para compartilhar. Função pura.

import { UNIDADES, resumirConsumo, situacaoDoLoteEm, temConsumo } from './calculo.js';
import { AVISOS, MARCA_EXEMPLO, MOTIVOS, NOME_POSICAO, NOME_SITUACAO } from './constantes.js';
import { dataHora, duracao, numero, percentualComSinal } from './formatos.js';

/** "285 g/cabeça/dia" ou "0,095% PV/dia" */
export function comUnidade(valor, unidade) {
  const { rotulo, casas } = UNIDADES[unidade];
  return `${numero(valor, casas)}${rotulo.startsWith('%') ? '' : ' '}${rotulo}`;
}

/** "300 g/cabeça/dia (faixa de 240 a 360)" */
export function descreverFaixa(faixa) {
  if (!faixa) return 'não cadastrada';
  const { rotulo, casas } = UNIDADES[faixa.unidade];
  const n = (v) => numero(v, casas);
  const partes = [];
  if (faixa.meta !== null) partes.push(comUnidade(faixa.meta, faixa.unidade));
  if (faixa.minimo !== null && faixa.maximo !== null) partes.push(`faixa de ${n(faixa.minimo)} a ${n(faixa.maximo)}`);
  else if (faixa.minimo !== null) partes.push(`mínimo ${n(faixa.minimo)}`);
  else if (faixa.maximo !== null) partes.push(`máximo ${n(faixa.maximo)}`);
  if (!partes.length) return 'não cadastrada';
  if (partes.length === 1) return faixa.meta !== null ? partes[0] : `${partes[0]} ${rotulo}`;
  return `${partes[0]} (${partes[1]})`;
}

/** Os três valores do intervalo, com o da unidade da meta em primeiro lugar. */
export function valoresDoConsumo(intervalo) {
  const principal = intervalo.faixa?.unidade ?? 'g_cab_dia';
  return [principal, ...Object.keys(UNIDADES).filter((u) => u !== principal)].map((u) => {
    const { campo, rotulo, casas } = UNIDADES[u];
    const valor = intervalo[campo];
    return { unidade: u, rotulo, valor, texto: numero(valor, casas), completo: comUnidade(valor, u) };
  });
}

function linhasDoIntervalo(intervalo, produtos) {
  const produto = produtos.find((p) => p.id === intervalo.produtoId);
  const linhas = [
    `Produto: ${produto?.nome ?? 'não encontrado'}`,
    `Período: ${dataHora(intervalo.inicio)} a ${dataHora(intervalo.fim)} (${duracao(intervalo.dias)})`,
  ];
  if (!temConsumo(intervalo)) {
    linhas.push(`${NOME_SITUACAO[intervalo.situacao]}: ${MOTIVOS[intervalo.motivo] ?? ''}`.trim());
    return linhas;
  }
  linhas.push(`${NOME_SITUACAO[intervalo.situacao]}:`);
  for (const v of valoresDoConsumo(intervalo)) {
    linhas.push(`- ${v.valor === null ? `dados incompletos para ${v.rotulo}` : v.completo}`);
  }
  linhas.push(`Meta cadastrada: ${descreverFaixa(intervalo.faixa)}`);
  if (intervalo.desvioPct !== null) linhas.push(`Desvio da meta: ${percentualComSinal(intervalo.desvioPct)}`);
  if (intervalo.posicao) linhas.push(NOME_POSICAO[intervalo.posicao]);
  for (const aviso of intervalo.avisos) linhas.push(`Obs.: ${AVISOS[aviso]}`);
  return linhas;
}

export function montarResumo({ lote, pasto, produtos, movimentacoes, lancamentos, intervalos, agora }) {
  const situacao = situacaoDoLoteEm(lote, movimentacoes, agora);
  const { ultimo, ultimoCalculado, motivo } = resumirConsumo(intervalos, lancamentos);
  const linhas = [];
  if (lote.exemplo) linhas.push(MARCA_EXEMPLO, '');
  linhas.push('NutriControl - resumo do lote');
  linhas.push(`Lote: ${lote.nome}${lote.categoria ? ` (${lote.categoria})` : ''}`);
  if (pasto) linhas.push(`Pasto: ${pasto.nome}`);
  linhas.push(`Animais: ${numero(situacao?.animais ?? null, 0)} | Peso médio: ${
    situacao?.pesoMedioKg ? `${numero(situacao.pesoMedioKg)} kg` : 'não informado'
  }`);
  linhas.push('');
  if (ultimo) {
    linhas.push(...linhasDoIntervalo(ultimo, produtos));
    if (!temConsumo(ultimo) && ultimoCalculado) {
      linhas.push('', 'Último período calculado', ...linhasDoIntervalo(ultimoCalculado, produtos));
    }
  } else {
    linhas.push(`Dados incompletos: ${MOTIVOS[motivo]}`);
  }
  linhas.push('');
  linhas.push(`Resumo feito em ${dataHora(agora)}. Média do lote, calculada pelo que sumiu do cocho.`);
  if (lote.exemplo) linhas.push('', MARCA_EXEMPLO);
  return linhas.join('\n');
}

export const linkDoWhatsApp = (texto) => `https://wa.me/?text=${encodeURIComponent(texto)}`;

// Gráfico do consumo ao longo do tempo, com a faixa e a meta que valiam em cada data.

import { UNIDADES, faixaMaisRecente, temConsumo } from './calculo.js';
import { diaEMes, numero, percentualComSinal } from './formatos.js';
import { comUnidade } from './resumo.js';
import { el, svg } from './ui.js';

const LARGURA = 360;
const ALTURA = 250;
const MARGEM = { topo: 12, direita: 70, baixo: 26, esquerda: 42 };
const MAXIMO_DE_PONTOS = 30;

function marcasDoEixo(maximo) {
  const bruto = maximo / 4;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * potencia).find((p) => p >= bruto);
  const marcas = [];
  for (let i = 0; i * passo < maximo + passo * 0.999; i++) marcas.push(i * passo);
  return marcas;
}

/**
 * Recebe os intervalos de UM produto. Períodos incompletos ou inconsistentes
 * interrompem a linha: nunca aparecem como zero.
 */
export function graficoDoConsumo(intervalos, produto) {
  const unidade = faixaMaisRecente(produto)?.unidade ?? 'g_cab_dia';
  const { campo, rotulo, casas } = UNIDADES[unidade];
  const recentes = intervalos.slice(-MAXIMO_DE_PONTOS);
  const comValor = (i) => temConsumo(i) && i[campo] !== null;
  const pontos = recentes.filter(comValor);
  if (!pontos.length) return el('p', { class: 'nota' }, 'O gráfico aparece quando houver um período calculado.');

  const t = (iso) => new Date(iso).getTime();
  const x0 = t(recentes[0].inicio);
  const x1 = t(recentes[recentes.length - 1].fim);
  const faixas = (produto?.faixas ?? [])
    .map((f, i, todas) => ({
      ...f,
      de: Math.max(x0, f.vigenteDesde ? t(f.vigenteDesde) : x0),
      ate: Math.min(x1, todas[i + 1] ? t(todas[i + 1].vigenteDesde) : x1),
    }))
    .filter((f) => f.unidade === unidade && f.ate > f.de);

  const maiores = [...pontos.map((p) => p[campo]), ...faixas.flatMap((f) => [f.maximo ?? 0, f.meta ?? 0])];
  const marcas = marcasDoEixo(Math.max(...maiores, 1e-6) * 1.05);
  const topoDoEixo = marcas[marcas.length - 1];
  const x = (v) => MARGEM.esquerda + ((v - x0) / (x1 - x0)) * (LARGURA - MARGEM.esquerda - MARGEM.direita);
  const y = (v) => ALTURA - MARGEM.baixo - (v / topoDoEixo) * (ALTURA - MARGEM.topo - MARGEM.baixo);

  const desenho = svg('svg', {
    viewBox: `0 0 ${LARGURA} ${ALTURA}`,
    class: 'grafico',
    role: 'img',
    tabindex: 0,
    'aria-label': `Consumo de ${pontos.length} períodos, em ${rotulo}. Os mesmos valores estão na lista de períodos.`,
  });

  for (const m of marcas) {
    desenho.append(
      svg('line', { x1: MARGEM.esquerda, x2: LARGURA - MARGEM.direita, y1: y(m), y2: y(m), class: 'g-grade' }),
      svg('text', { x: MARGEM.esquerda - 6, y: y(m) + 4, class: 'g-eixo', 'text-anchor': 'end' }, numero(m, 3)));
  }

  for (const f of faixas) {
    const [de, ate] = [x(f.de), x(f.ate)];
    if (f.minimo !== null && f.maximo !== null) {
      desenho.append(svg('rect', { x: de, width: ate - de, y: y(f.maximo), height: y(f.minimo) - y(f.maximo), class: 'g-faixa' }));
    }
    for (const [valor, classe] of [[f.maximo, 'g-limite'], [f.minimo, 'g-limite'], [f.meta, 'g-meta']]) {
      if (valor !== null) desenho.append(svg('line', { x1: de, x2: ate, y1: y(valor), y2: y(valor), class: classe }));
    }
  }
  // Nomes na margem direita, para não cobrir nenhum ponto. Só da faixa mais
  // recente, e com a meta tendo preferência quando não há espaço para os três.
  const recente = faixas[faixas.length - 1];
  const ocupados = [];
  for (const [nome, valor] of recente ? [['Meta', recente.meta], ['Máx.', recente.maximo], ['Mín.', recente.minimo]] : []) {
    if (valor === null || ocupados.some((o) => Math.abs(o - y(valor)) < 14)) continue;
    ocupados.push(y(valor));
    desenho.append(svg('text', { x: LARGURA - MARGEM.direita + 10, y: y(valor) + 4, class: 'g-rotulo' }, `${nome} ${numero(valor, casas)}`));
  }

  // Uma linha por trecho contínuo de períodos calculados.
  let trecho = [];
  const fecharTrecho = () => {
    if (trecho.length > 1) desenho.append(svg('polyline', { points: trecho.join(' '), class: 'g-linha' }));
    trecho = [];
  };
  recentes.forEach((i, n) => {
    if (n > 0 && recentes[n - 1].fim !== i.inicio) fecharTrecho();
    if (comValor(i)) trecho.push(`${x(t(i.fim))},${y(i[campo])}`);
    else fecharTrecho();
  });
  fecharTrecho();

  for (const p of pontos) {
    desenho.append(svg('circle', { cx: x(t(p.fim)), cy: y(p[campo]), r: 5, class: p.situacao === 'aparente' ? 'g-ponto g-aparente' : 'g-ponto' }));
  }

  const datas = [recentes[0].inicio, recentes[recentes.length - 1].fim];
  desenho.append(
    svg('text', { x: MARGEM.esquerda, y: ALTURA - 8, class: 'g-eixo' }, diaEMes(datas[0])),
    svg('text', { x: LARGURA - MARGEM.direita, y: ALTURA - 8, class: 'g-eixo', 'text-anchor': 'end' }, diaEMes(datas[1])));

  // Toque ou setas do teclado escolhem um ponto e mostram o valor abaixo.
  const guia = svg('line', { y1: MARGEM.topo, y2: ALTURA - MARGEM.baixo, class: 'g-guia' });
  const destaque = svg('circle', { r: 8, class: 'g-destaque' });
  desenho.append(guia, destaque);
  const valor = el('strong');
  const detalhe = el('span');
  let escolhido = pontos.length - 1;
  const escolher = (n) => {
    escolhido = Math.min(pontos.length - 1, Math.max(0, n));
    const p = pontos[escolhido];
    guia.setAttribute('x1', x(t(p.fim)));
    guia.setAttribute('x2', x(t(p.fim)));
    destaque.setAttribute('cx', x(t(p.fim)));
    destaque.setAttribute('cy', y(p[campo]));
    valor.textContent = comUnidade(p[campo], unidade);
    detalhe.textContent = ` de ${diaEMes(p.inicio)} a ${diaEMes(p.fim)}${p.situacao === 'aparente' ? ', aparente' : ''}${
      p.desvioPct === null ? '' : ` (${percentualComSinal(p.desvioPct)} em relação à meta de ${numero(p.faixa.meta, casas)})`}`;
  };
  const apontar = (evento) => {
    const area = desenho.getBoundingClientRect();
    const posicao = ((evento.clientX - area.left) / area.width) * LARGURA;
    const distancias = pontos.map((p) => Math.abs(x(t(p.fim)) - posicao));
    escolher(distancias.indexOf(Math.min(...distancias)));
  };
  desenho.addEventListener('pointerdown', apontar);
  desenho.addEventListener('pointermove', apontar);
  desenho.addEventListener('keydown', (evento) => {
    const passo = { ArrowLeft: -1, ArrowRight: 1 }[evento.key];
    if (!passo) return;
    evento.preventDefault();
    escolher(escolhido + passo);
  });
  escolher(escolhido);

  const chave = (classe, texto) => el('li', {}, el('span', { class: `chave ${classe}` }), texto);
  return el('figure', { class: 'figura' },
    el('figcaption', {}, `Em ${rotulo}, na data final de cada período`),
    desenho,
    el('p', { class: 'leitura-grafico', 'aria-live': 'polite' }, valor, detalhe),
    el('ul', { class: 'legenda' },
      pontos.some((p) => p.situacao === 'estimado') ? chave('chave-estimado', 'Consumo estimado') : null,
      pontos.some((p) => p.situacao === 'aparente') ? chave('chave-aparente', 'Consumo aparente') : null,
      faixas.some((f) => f.minimo !== null && f.maximo !== null) ? chave('chave-faixa', 'Faixa cadastrada') : null,
      faixas.some((f) => f.meta !== null) ? chave('chave-meta', 'Meta') : null),
    intervalos.length > recentes.length ? el('p', { class: 'nota' }, `Mostrando os últimos ${MAXIMO_DE_PONTOS} períodos.`) : null);
}

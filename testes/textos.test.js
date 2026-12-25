import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { duracao, haQuantoTempo, lerDecimal, lerInteiro, numero, numeroParaCampo, percentualComSinal } from '../js/formatos.js';
import { calcularIntervalos } from '../js/calculo.js';
import { descreverFaixa, linkDoWhatsApp, montarResumo } from '../js/resumo.js';
import { MARCA_EXEMPLO } from '../js/constantes.js';
import { dia, faixa, inspecao, lancamento, lote, produto } from './apoio.js';

describe('Números com vírgula', () => {
  test('lê o que a pessoa digita', () => {
    const casos = { '4,5': 4.5, 90: 90, '1.234,5': 1234.5, 1500: 1500, '4.5': 4.5, '0,095': 0.095, ' 12 ': 12, '0': 0 };
    for (const [texto, valor] of Object.entries(casos)) assert.equal(lerDecimal(texto), valor, texto);
    assert.equal(lerDecimal(''), null);
  });

  test('recusa o que é ambíguo ou inválido', () => {
    for (const texto of ['1.500', 'abc', '1,2,3', '-5', '4,', ',5', '1.2.3', '1e5']) {
      assert.ok(Number.isNaN(lerDecimal(texto)), texto);
    }
    assert.equal(lerInteiro('1.500'), 1500);
    assert.ok(Number.isNaN(lerInteiro('1,5')));
  });

  test('escreve no padrão brasileiro', () => {
    assert.equal(numero(0.095, 3), '0,095');
    assert.equal(numero(1234.56, 1), '1.234,6');
    assert.equal(numero(-0.01, 1), '0');
    assert.equal(numero(null), '-');
    assert.equal(numeroParaCampo(1234.5), '1234,5');
    assert.equal(lerDecimal(numeroParaCampo(4.75)), 4.75);
    assert.equal(percentualComSinal(-5), '-5%');
    assert.equal(percentualComSinal(7.25), '+7,3%');
    assert.equal(percentualComSinal(0.001), '0%');
  });

  test('durações e tempo passado', () => {
    assert.equal(duracao(2), '2 dias');
    assert.equal(duracao(1.5), '1 dia e 12 h');
    assert.equal(duracao(0.01), 'menos de 1 h');
    assert.equal(haQuantoTempo(dia(0), dia(0)), 'hoje');
    assert.equal(haQuantoTempo(dia(0), dia(1)), 'ontem');
    assert.equal(haQuantoTempo(dia(0), dia(5)), 'há 5 dias');
  });
});

describe('Resumo para compartilhar', () => {
  const montar = (l, p, lancamentos, extra = {}) =>
    montarResumo({
      lote: l,
      pasto: null,
      produtos: [p],
      movimentacoes: [],
      lancamentos,
      intervalos: calcularIntervalos({ lote: l, produtos: [p], movimentacoes: [], lancamentos }),
      agora: dia(3),
      ...extra,
    });

  test('caso A completo', () => {
    const l = lote({ nome: 'Lote 7' });
    const p = produto();
    const texto = montar(l, p, [lancamento(l, p, 0, { fornecidoKg: 90 }), inspecao(l, p, 2, 4.5)]);
    for (const trecho of [
      'Lote: Lote 7 (Garrotes)', 'Animais: 150', 'Consumo estimado', '285 g/cabeça/dia', '95 g/100 kg PV/dia',
      '0,095% PV/dia', '300 g/cabeça/dia (faixa de 240 a 360)', 'Desvio da meta: -5%', 'Dentro da faixa cadastrada',
    ]) assert.ok(texto.includes(trecho), `faltou: ${trecho}\n${texto}`);
    assert.ok(!texto.includes(MARCA_EXEMPLO));
  });

  test('sem dados diz que está incompleto, sem mostrar zero', () => {
    const texto = montar(lote({ nome: 'L' }), produto(), []);
    assert.ok(texto.includes('Dados incompletos'));
    assert.ok(!/\b0 g/.test(texto));
  });

  test('período recente sem cálculo mostra também o último calculado', () => {
    const l = lote({ nome: 'L' });
    const p = produto();
    const texto = montar(l, p, [
      lancamento(l, p, 0, { fornecidoKg: 90 }), inspecao(l, p, 2, 4.5), inspecao(l, p, 2.5, 80),
    ]);
    assert.ok(texto.includes('Dados inconsistentes'));
    assert.ok(texto.includes('Último período calculado'));
  });

  test('lote de exemplo sai marcado no começo e no fim', () => {
    const texto = montar(lote({ nome: 'L', exemplo: true }), produto(), []);
    assert.ok(texto.startsWith(MARCA_EXEMPLO) && texto.endsWith(MARCA_EXEMPLO));
  });

  test('faixa parcial e link do WhatsApp', () => {
    assert.equal(descreverFaixa(null), 'não cadastrada');
    assert.equal(descreverFaixa(faixa(300, { minimo: null, maximo: null })), '300 g/cabeça/dia');
    assert.equal(descreverFaixa(faixa(300, { meta: null, minimo: null })), 'máximo 360 g/cabeça/dia');
    assert.equal(linkDoWhatsApp('a b\nç'), 'https://wa.me/?text=a%20b%0A%C3%A7');
  });
});

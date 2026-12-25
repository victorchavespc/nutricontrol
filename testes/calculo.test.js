import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  animaisDiaEKgDia,
  calcularIntervalos,
  desvioPercentual,
  faixaVigente,
  mudarFaixa,
  posicaoNaFaixa,
  produtoNoCocho,
  resumirConsumo,
  situacaoDoLoteEm,
} from '../js/calculo.js';
import { dia, faixa, inspecao, lancamento, lote, movimentacao, produto } from './apoio.js';

const perto = (real, esperado, tolerancia = 1e-6) =>
  assert.ok(Math.abs(real - esperado) <= tolerancia, `esperado ${esperado}, veio ${real}`);

const calcular = (l, p, lancamentos, movimentacoes = []) =>
  calcularIntervalos({ lote: l, produtos: [p].flat(), lancamentos, movimentacoes });

const semNumeros = (intervalo) => {
  for (const campo of ['desaparecimentoKg', 'gCabDia', 'g100kgDia', 'pctPvDia', 'desvioPct', 'posicao']) {
    assert.equal(intervalo[campo], null, `${campo} deveria ser null`);
  }
};

test('A) 150 animais de 300 kg, 90 kg fornecidos, sobra 4,5 kg em 2 dias', () => {
  const l = lote();
  const p = produto();
  const [i, ...resto] = calcular(l, p, [
    lancamento(l, p, 0, { fornecidoKg: 90 }),
    inspecao(l, p, 2, 4.5),
  ]);
  assert.equal(resto.length, 0);
  assert.equal(i.situacao, 'estimado');
  perto(i.desaparecimentoKg, 85.5);
  perto(i.animaisDia, 300);
  perto(i.kgDia, 90000);
  perto(i.gCabDia, 285);
  perto(i.g100kgDia, 95);
  perto(i.pctPvDia, 0.095);
  perto(i.desvioPct, -5);
  assert.equal(i.posicao, 'dentro');
});

describe('B) igual ao A, com 3 kg de perda', () => {
  const l = lote();
  const p = produto();
  const perda = { perdaKg: 3, perdaMotivo: 'Molhou' };

  test('perda anotada na leitura final', () => {
    const [i] = calcular(l, p, [
      lancamento(l, p, 0, { fornecidoKg: 90 }),
      inspecao(l, p, 2, 4.5, { ...perda, perdaMomento: 'antes' }),
    ]);
    perto(i.perdasKg, 3);
    perto(i.gCabDia, 275);
  });

  test('perda anotada ao abastecer', () => {
    const [i] = calcular(l, p, [
      lancamento(l, p, 0, { fornecidoKg: 90, ...perda, perdaMomento: 'depois' }),
      inspecao(l, p, 2, 4.5),
    ]);
    perto(i.gCabDia, 275);
  });

  test('cada perda é descontada uma única vez entre intervalos vizinhos', () => {
    const intervalos = calcular(l, p, [
      lancamento(l, p, 0, { fornecidoKg: 90 }),
      lancamento(l, p, 2, { sobraKg: 4.5, fornecidoKg: 90, ...perda, perdaMomento: 'antes' }),
      inspecao(l, p, 4, 4.5),
    ]);
    assert.deepEqual(intervalos.map((i) => i.perdasKg), [3, 0]);
    perto(intervalos[1].saldoInicialKg, 94.5);
    perto(intervalos[1].gCabDia, 300);
  });
});

test('C) saída de 30 animais no meio do intervalo', () => {
  const l = lote();
  const p = produto();
  const [i] = calcular(
    l,
    p,
    [lancamento(l, p, 0, { fornecidoKg: 90 }), inspecao(l, p, 4, 9)],
    [movimentacao(l, 'saida', 2, { quantidade: 30 })],
  );
  perto(i.animaisDia, 540);
  perto(i.gCabDia, 150);
});

describe('Animais-dia e kg-dia', () => {
  test('frações de dia, entrada e novo peso', () => {
    const l = lote({ animais: 100, pesoMedioKg: 200 });
    const movs = [
      movimentacao(l, 'entrada', 0.5, { quantidade: 20 }),
      movimentacao(l, 'peso', 1, { pesoMedioKg: 210 }),
    ];
    const r = animaisDiaEKgDia(l, movs, dia(0), dia(2));
    perto(r.animaisDia, 100 * 0.5 + 120 * 1.5);
    perto(r.kgDia, 100 * 200 * 0.5 + 120 * 200 * 0.5 + 120 * 210 * 1);
  });

  test('movimentação excluída, de outro lote ou fora do período não conta', () => {
    const l = lote();
    const movs = [
      movimentacao(l, 'saida', 1, { quantidade: 30, excluidoEm: dia(1) }),
      movimentacao(lote(), 'saida', 1, { quantidade: 30 }),
      movimentacao(l, 'saida', 5, { quantidade: 30 }),
    ];
    perto(animaisDiaEKgDia(l, movs, dia(0), dia(2)).animaisDia, 300);
  });

  test('sem peso médio: calcula por cabeça e deixa o resto sem valor', () => {
    const l = lote({ pesoMedioKg: null });
    const p = produto({ faixas: [faixa(100, { unidade: 'g_100kg_dia' })] });
    const [i] = calcular(l, p, [lancamento(l, p, 0, { fornecidoKg: 90 }), inspecao(l, p, 2, 4.5)]);
    perto(i.gCabDia, 285);
    assert.equal(i.g100kgDia, null);
    assert.equal(i.pctPvDia, null);
    assert.equal(i.desvioPct, null);
    assert.ok(i.avisos.includes('sem_peso'));
  });

  test('lançamento anterior ao início do lote fica incompleto', () => {
    const l = lote({ dataHora: dia(1) });
    const p = produto();
    const [i] = calcular(l, p, [lancamento(l, p, 0, { fornecidoKg: 90 }), inspecao(l, p, 2, 4.5)]);
    assert.equal(i.situacao, 'incompleto');
    assert.equal(i.motivo, 'antes_do_lote');
    semNumeros(i);
  });

  test('saída maior que o lote é inconsistência', () => {
    const l = lote();
    const p = produto();
    const [i] = calcular(
      l,
      p,
      [lancamento(l, p, 0, { fornecidoKg: 90 }), inspecao(l, p, 2, 4.5)],
      [movimentacao(l, 'saida', 1, { quantidade: 200 })],
    );
    assert.equal(i.situacao, 'inconsistente');
    assert.equal(i.motivo, 'animais_negativos');
    semNumeros(i);
  });

  test('situação do lote em uma data', () => {
    const l = lote();
    const movs = [movimentacao(l, 'saida', 2, { quantidade: 30, pesoMedioKg: 310 })];
    assert.equal(situacaoDoLoteEm(l, movs, dia(1)).animais, 150);
    assert.equal(situacaoDoLoteEm(l, movs, dia(2)).animais, 120);
    assert.equal(situacaoDoLoteEm(l, movs, dia(2)).pesoMedioKg, 310);
    assert.equal(situacaoDoLoteEm(l, movs, dia(-1)), null);
  });
});

describe('D) sem leitura de sobra', () => {
  const l = lote();
  const p = produto();
  const naoVerificada = { sobraTipo: 'nao_verificada', sobraKg: null };

  test('dois abastecimentos sem leitura dão consumo aparente', () => {
    const [i, ...resto] = calcular(l, p, [
      lancamento(l, p, 0, { fornecidoKg: 90, ...naoVerificada }),
      lancamento(l, p, 2, { fornecidoKg: 60, ...naoVerificada }),
    ]);
    assert.equal(resto.length, 0);
    assert.equal(i.situacao, 'aparente');
    perto(i.gCabDia, 300); // só os 90 kg: os 60 kg acabaram de ser colocados
  });

  test('a leitura seguinte junta tudo em um intervalo estimado', () => {
    const intervalos = calcular(l, p, [
      lancamento(l, p, 0, { fornecidoKg: 90 }),
      lancamento(l, p, 2, { fornecidoKg: 60, ...naoVerificada }),
      inspecao(l, p, 3, 15),
    ]);
    assert.equal(intervalos.length, 1);
    assert.equal(intervalos[0].situacao, 'estimado');
    perto(intervalos[0].fornecidoNoIntervaloKg, 60);
    perto(intervalos[0].gCabDia, (135 * 1000) / 450);
  });

  test('inspeção sem leitura e sem fornecimento não corta o período', () => {
    const intervalos = calcular(l, p, [
      lancamento(l, p, 0, { fornecidoKg: 90 }),
      inspecao(l, p, 1, null),
      lancamento(l, p, 2, { fornecidoKg: 90, ...naoVerificada }),
    ]);
    assert.equal(intervalos.length, 1);
    assert.equal(intervalos[0].situacao, 'aparente');
    perto(intervalos[0].dias, 2);
  });

  test('início sem leitura e final com leitura também é aparente', () => {
    const [i] = calcular(l, p, [
      lancamento(l, p, 0, { fornecidoKg: 90, ...naoVerificada }),
      inspecao(l, p, 2, 4.5),
    ]);
    assert.equal(i.situacao, 'aparente');
    perto(i.gCabDia, 285);
  });

  test('sobra acima do fornecido, sem leitura no início, fica incompleto', () => {
    const [i] = calcular(l, p, [
      lancamento(l, p, 0, { fornecidoKg: 30, ...naoVerificada }),
      inspecao(l, p, 2, 50),
    ]);
    assert.equal(i.situacao, 'incompleto');
    assert.equal(i.motivo, 'sobra_inicial_desconhecida');
    semNumeros(i);
  });
});

describe('D) faltando lançamentos', () => {
  const l = lote();
  const p = produto();

  test('nenhum lançamento: sem intervalo, sem zero', () => {
    const intervalos = calcular(l, p, []);
    assert.deepEqual(intervalos, []);
    const r = resumirConsumo(intervalos, []);
    assert.equal(r.ultimo, null);
    assert.equal(r.motivo, 'sem_lancamentos');
  });

  test('um lançamento só: falta a próxima leitura', () => {
    const lancs = [lancamento(l, p, 0, { fornecidoKg: 90 })];
    const intervalos = calcular(l, p, lancs);
    assert.deepEqual(intervalos, []);
    assert.equal(resumirConsumo(intervalos, lancs).motivo, 'falta_proxima_leitura');
  });

  test('cocho vazio e nada fornecido não vira consumo zero', () => {
    const [i] = calcular(l, p, [inspecao(l, p, 0, 0), inspecao(l, p, 2, 0)]);
    assert.equal(i.situacao, 'incompleto');
    assert.equal(i.motivo, 'cocho_vazio_sem_fornecimento');
    semNumeros(i);
  });

  test('sobra igual ao saldo é consumo zero medido, e não falta de dado', () => {
    const [i] = calcular(l, p, [lancamento(l, p, 0, { fornecidoKg: 90 }), inspecao(l, p, 2, 90)]);
    assert.equal(i.situacao, 'estimado');
    assert.equal(i.gCabDia, 0);
  });

  test('quantidade em branco deixa o intervalo incompleto', () => {
    const [i] = calcular(l, p, [lancamento(l, p, 0, { fornecidoKg: null }), inspecao(l, p, 2, 4.5)]);
    assert.equal(i.situacao, 'incompleto');
    assert.equal(i.motivo, 'quantidade_ausente');
    semNumeros(i);
  });

  test('lote sem animais no período fica incompleto', () => {
    const vazio = lote({ animais: 0 });
    const [i] = calcular(vazio, p, [lancamento(vazio, p, 0, { fornecidoKg: 90 }), inspecao(vazio, p, 2, 4)]);
    assert.equal(i.motivo, 'sem_animais');
    semNumeros(i);
  });

  test('dois lançamentos na mesma hora não dividem por zero', () => {
    const [i] = calcular(l, p, [lancamento(l, p, 0, { fornecidoKg: 90 }), inspecao(l, p, 0, 4.5, { criadoEm: dia(1) })]);
    assert.equal(i.motivo, 'sem_duracao');
    semNumeros(i);
  });
});

describe('D) sobra impossível', () => {
  const l = lote();
  const p = produto();

  test('sobra maior que o saldo: avisa e não calcula', () => {
    const [i] = calcular(l, p, [lancamento(l, p, 0, { fornecidoKg: 90 }), inspecao(l, p, 2, 95)]);
    assert.equal(i.situacao, 'inconsistente');
    assert.equal(i.motivo, 'sobra_maior_que_saldo');
    semNumeros(i);
  });

  test('sobra somada à perda não pode passar do saldo', () => {
    const [i] = calcular(l, p, [
      lancamento(l, p, 0, { fornecidoKg: 90 }),
      inspecao(l, p, 2, 85, { perdaKg: 10, perdaMomento: 'antes' }),
    ]);
    assert.equal(i.situacao, 'inconsistente');
    semNumeros(i);
  });

  test('o intervalo seguinte volta a calcular a partir da nova leitura', () => {
    const intervalos = calcular(l, p, [
      lancamento(l, p, 0, { fornecidoKg: 90 }),
      inspecao(l, p, 2, 95),
      inspecao(l, p, 4, 5),
    ]);
    assert.deepEqual(intervalos.map((i) => i.situacao), ['inconsistente', 'estimado']);
    perto(intervalos[1].gCabDia, 300);
  });
});

describe('D) troca de produto', () => {
  const l = lote();
  const a = produto({ nome: 'A' });
  const b = produto({ nome: 'B', faixas: [faixa(100)] });

  test('encerra o intervalo e não soma os dois produtos', () => {
    const intervalos = calcular(l, [a, b], [
      lancamento(l, a, 0, { fornecidoKg: 90 }),
      lancamento(l, b, 2, { sobraKg: 0, fornecidoKg: 30 }),
      inspecao(l, b, 4, 3),
    ]);
    assert.deepEqual(intervalos.map((i) => [i.produtoId, i.situacao]), [[a.id, 'estimado'], [b.id, 'estimado']]);
    perto(intervalos[0].gCabDia, 300);
    perto(intervalos[1].gCabDia, 90);
    perto(intervalos[1].desvioPct, -10); // meta do produto B
  });

  test('sobra do produto antigo ficou no cocho: intervalo seguinte incompleto', () => {
    const intervalos = calcular(l, [a, b], [
      lancamento(l, a, 0, { fornecidoKg: 90 }),
      lancamento(l, b, 2, { sobraKg: 10, fornecidoKg: 30, destinoSobraAnterior: 'ficou' }),
      inspecao(l, b, 4, 3),
      inspecao(l, b, 5, 0),
    ]);
    assert.deepEqual(intervalos.map((i) => i.situacao), ['estimado', 'incompleto', 'estimado']);
    perto(intervalos[0].desaparecimentoKg, 80);
    assert.equal(intervalos[1].motivo, 'sobra_produto_anterior');
    semNumeros(intervalos[1]);
    assert.ok(intervalos[2].avisos.includes('resto_produto_anterior'));
  });

  test('sem informação sobre a sobra antiga, supõe que ela ficou', () => {
    const intervalos = calcular(l, [a, b], [
      lancamento(l, a, 0, { fornecidoKg: 90 }),
      lancamento(l, b, 2, { sobraTipo: 'nao_verificada', sobraKg: null, fornecidoKg: 30 }),
      inspecao(l, b, 4, 3),
    ]);
    assert.deepEqual(intervalos.map((i) => i.situacao), ['aparente', 'incompleto']);
  });

  test('sobra antiga retirada: o produto novo começa do zero', () => {
    const intervalos = calcular(l, [a, b], [
      lancamento(l, a, 0, { fornecidoKg: 90 }),
      lancamento(l, b, 2, { sobraKg: 10, fornecidoKg: 30, destinoSobraAnterior: 'retirada' }),
      inspecao(l, b, 4, 3),
    ]);
    assert.deepEqual(intervalos.map((i) => i.situacao), ['estimado', 'estimado']);
    perto(intervalos[1].saldoInicialKg, 30);
    perto(intervalos[1].desaparecimentoKg, 27);
  });

  test('mistura sem leitura depois continua incompleta', () => {
    const intervalos = calcular(l, [a, b], [
      lancamento(l, a, 0, { fornecidoKg: 90 }),
      lancamento(l, b, 2, { sobraKg: 10, fornecidoKg: 30, destinoSobraAnterior: 'ficou' }),
      lancamento(l, b, 4, { sobraTipo: 'nao_verificada', sobraKg: null, fornecidoKg: 30 }),
    ]);
    assert.deepEqual(intervalos.map((i) => i.situacao), ['estimado', 'incompleto']);
  });

  test('inspeção vale para o produto que está no cocho, mesmo após correção retroativa', () => {
    const lancs = [
      lancamento(l, a, 0, { fornecidoKg: 90 }),
      inspecao(l, a, 4, 3),
      lancamento(l, b, 2, { sobraKg: 0, fornecidoKg: 30 }), // digitado depois
    ];
    const intervalos = calcular(l, [a, b], lancs);
    assert.deepEqual(intervalos.map((i) => i.produtoId), [a.id, b.id]);
    assert.equal(produtoNoCocho(lancs, dia(3)), b.id);
    assert.equal(produtoNoCocho(lancs, dia(1)), a.id);
    assert.equal(produtoNoCocho(lancs, dia(-1)), null);
  });
});

describe('D) mudança de meta', () => {
  const l = lote();

  test('cada intervalo usa a meta da data do registro que o fecha', () => {
    const p = produto({ faixas: mudarFaixa([faixa(300)], faixa(250), 'nova', dia(3)) });
    const intervalos = calcular(l, p, [
      lancamento(l, p, 0, { fornecidoKg: 90 }),
      lancamento(l, p, 2, { sobraKg: 4.5, fornecidoKg: 81 }),
      inspecao(l, p, 4, 0),
    ]);
    perto(intervalos[0].desvioPct, -5); // 285 contra 300
    assert.equal(intervalos[1].faixa.meta, 250);
    perto(intervalos[1].desvioPct, 14); // 285 contra 250
    assert.ok(intervalos[1].avisos.includes('meta_mudou'));
    assert.ok(!intervalos[0].avisos.includes('meta_mudou'));
  });

  test('nova meta não altera o passado; correção altera', () => {
    const original = [faixa(300)];
    const nova = mudarFaixa(original, faixa(250), 'nova', dia(3));
    assert.equal(faixaVigente({ faixas: nova }, dia(2)).meta, 300);
    assert.equal(faixaVigente({ faixas: nova }, dia(3)).meta, 250);
    const corrigida = mudarFaixa(original, faixa(250), 'correcao');
    assert.equal(corrigida.length, 1);
    assert.equal(faixaVigente({ faixas: corrigida }, dia(-30)).meta, 250);
    assert.equal(original[0].meta, 300);
    assert.throws(() => mudarFaixa(nova, faixa(200), 'nova', dia(1)), RangeError);
  });

  test('sem meta cadastrada não inventa desvio nem posição', () => {
    const p = produto({ faixas: [] });
    const [i] = calcular(l, p, [lancamento(l, p, 0, { fornecidoKg: 90 }), inspecao(l, p, 2, 4.5)]);
    perto(i.gCabDia, 285);
    assert.equal(i.desvioPct, null);
    assert.equal(i.posicao, null);
  });

  test('desvio e posição usam a unidade da meta', () => {
    const p = produto({ faixas: [faixa(0.1, { unidade: 'pct_pv_dia', minimo: 0.096, maximo: 0.12 })] });
    const [i] = calcular(l, p, [lancamento(l, p, 0, { fornecidoKg: 90 }), inspecao(l, p, 2, 4.5)]);
    perto(i.desvioPct, -5);
    assert.equal(i.posicao, 'abaixo');
    assert.equal(posicaoNaFaixa(361, faixa(300)), 'acima');
    assert.equal(posicaoNaFaixa(360, faixa(300)), 'dentro');
    assert.equal(posicaoNaFaixa(300, { meta: 300, minimo: null, maximo: null }), null);
    assert.equal(desvioPercentual(300, 0), null);
  });
});

describe('D) correção retroativa', () => {
  const l = lote();
  const p = produto();
  const inicio = lancamento(l, p, 0, { fornecidoKg: 90 });
  const meio = lancamento(l, p, 2, { sobraKg: 4.5, fornecidoKg: 90 });
  const fim = inspecao(l, p, 4, 4.5);

  test('corrigir a sobra recalcula os dois intervalos vizinhos', () => {
    const antes = calcular(l, p, [inicio, meio, fim]);
    perto(antes[0].gCabDia, 285);
    perto(antes[1].gCabDia, 300);
    const depois = calcular(l, p, [inicio, { ...meio, sobraKg: 9 }, fim]);
    perto(depois[0].gCabDia, 270);
    perto(depois[1].gCabDia, 315);
  });

  test('lançamento esquecido entra no lugar certo, mesmo digitado por último', () => {
    const intervalos = calcular(l, p, [inicio, fim, { ...meio, criadoEm: dia(10) }]);
    assert.equal(intervalos.length, 2);
    perto(intervalos[0].gCabDia, 285);
    perto(intervalos[1].gCabDia, 300);
  });

  test('lançamento excluído deixa de contar', () => {
    const intervalos = calcular(l, p, [inicio, { ...meio, excluidoEm: dia(5) }, inspecao(l, p, 4, 0)]);
    assert.equal(intervalos.length, 1);
    perto(intervalos[0].gCabDia, 150);
  });

  test('saída de animais lançada com atraso recalcula o intervalo', () => {
    const lancs = [inicio, inspecao(l, p, 4, 9)];
    perto(calcular(l, p, lancs)[0].gCabDia, 135);
    perto(calcular(l, p, lancs, [movimentacao(l, 'saida', 2, { quantidade: 30 })])[0].gCabDia, 150);
  });
});

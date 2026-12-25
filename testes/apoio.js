// Fábricas de registros para os testes. Nenhum dado real.
let contador = 0;
const id = (prefixo) => `${prefixo}-${++contador}`;

/** Dia 0 = 01/03/2026 08:00 UTC. dia(2) = dois dias depois. */
export const dia = (n) => new Date(Date.UTC(2026, 2, 1, 8) + n * 86400000).toISOString();

export const lote = (extra = {}) => ({
  id: id('lote'),
  dataHora: dia(0),
  animais: 150,
  pesoMedioKg: 300,
  categoria: 'Garrotes',
  excluidoEm: null,
  ...extra,
});

export const faixa = (meta, extra = {}) => ({
  vigenteDesde: null,
  unidade: 'g_cab_dia',
  minimo: meta * 0.8,
  meta,
  maximo: meta * 1.2,
  ...extra,
});

export const produto = (extra = {}) => ({
  id: id('produto'),
  nome: 'Produto de teste',
  pesoSacoKg: 30,
  faixas: [faixa(300)],
  excluidoEm: null,
  ...extra,
});

export const lancamento = (l, p, d, extra = {}) => ({
  id: id('lanc'),
  loteId: l.id,
  produtoId: p.id,
  dataHora: dia(d),
  criadoEm: dia(d),
  tipo: 'abastecimento',
  sobraTipo: 'medida',
  sobraKg: 0,
  destinoSobraAnterior: null,
  fornecidoKg: 0,
  perdaKg: 0,
  perdaMotivo: null,
  perdaMomento: null,
  excluidoEm: null,
  ...extra,
});

/** Só leitura, sem fornecimento. */
export const inspecao = (l, p, d, sobraKg, extra = {}) =>
  lancamento(l, p, d, {
    tipo: 'inspecao',
    sobraTipo: sobraKg === null ? 'nao_verificada' : 'medida',
    sobraKg,
    ...extra,
  });

export const movimentacao = (l, tipo, d, extra = {}) => ({
  id: id('mov'),
  loteId: l.id,
  tipo,
  dataHora: dia(d),
  criadoEm: dia(d),
  quantidade: null,
  pesoMedioKg: null,
  excluidoEm: null,
  ...extra,
});

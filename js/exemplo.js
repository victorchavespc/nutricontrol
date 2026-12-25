// Dados de demonstração. Todos os valores são inventados, só para mostrar as
// telas funcionando. Não servem de referência para nenhum rebanho.

import { MARCA_EXEMPLO } from './constantes.js';
import { MS_POR_DIA } from './calculo.js';

export const RESPONSAVEL_EXEMPLO = 'EXEMPLO';

export function criarExemplo({ agora, novoId }) {
  const hoje = new Date(agora);
  hoje.setHours(7, 0, 0, 0);
  // Sempre no passado, mesmo que a demonstração seja carregada de madrugada.
  const base = hoje.getTime() < new Date(agora).getTime() ? hoje.getTime() : hoje.getTime() - MS_POR_DIA;
  const dia = (n, horas = 0) => new Date(base + n * MS_POR_DIA + horas * 3600000).toISOString();

  const registros = [];
  let fazendaId = null;
  const novo = (tabela, dataHora, valores) => {
    const id = novoId();
    fazendaId ??= id; // o primeiro registro é a própria fazenda
    const registro = {
      dataHora,
      ...valores,
      id,
      fazendaId,
      responsavel: RESPONSAVEL_EXEMPLO,
      criadoEm: dataHora,
      atualizadoEm: dataHora,
      excluidoEm: null,
      situacaoSync: 'local',
      exemplo: true,
    };
    registros.push({ tabela, registro });
    return registro;
  };
  const marcado = (nome) => `${nome} (${MARCA_EXEMPLO})`;

  const fazenda = novo('fazendas', dia(-26), { nome: marcado('Fazenda') });
  const pasto1 = novo('pastos', dia(-26), { nome: marcado('Pasto 1') });
  const pasto2 = novo('pastos', dia(-26), { nome: marcado('Pasto 2') });

  const produtoA = novo('produtos', dia(-26), {
    nome: marcado('Produto A'),
    pesoSacoKg: 30,
    categorias: ['Garrotes', 'Bois'],
    faixas: [
      { vigenteDesde: null, unidade: 'g_cab_dia', minimo: 200, meta: 260, maximo: 320 },
      { vigenteDesde: dia(-11), unidade: 'g_cab_dia', minimo: 240, meta: 300, maximo: 360 },
    ],
    contemUreia: false,
    textoAviso: '',
  });
  const produtoB = novo('produtos', dia(-26), {
    nome: marcado('Produto B'),
    pesoSacoKg: 25,
    categorias: ['Vacas'],
    faixas: [{ vigenteDesde: null, unidade: 'g_100kg_dia', minimo: 20, meta: 30, maximo: 40 }],
    contemUreia: true,
    textoAviso: `${MARCA_EXEMPLO}. Aqui aparece o texto de aviso que você escrever no cadastro do produto.`,
  });

  const lote1 = novo('lotes', dia(-25), {
    nome: marcado('Lote 1'),
    pastoId: pasto1.id,
    categoria: 'Garrotes',
    animais: 150,
    pesoMedioKg: 300,
  });
  const lote2 = novo('lotes', dia(-25), {
    nome: marcado('Lote 2'),
    pastoId: pasto2.id,
    categoria: 'Vacas',
    animais: 80,
    pesoMedioKg: 450,
  });

  novo('movimentacoes', dia(-8, 2), {
    loteId: lote1.id,
    tipo: 'saida',
    quantidade: 30,
    pesoMedioKg: null,
    observacao: '',
  });
  novo('movimentacoes', dia(-5, 1), {
    loteId: lote1.id,
    tipo: 'peso',
    quantidade: null,
    pesoMedioKg: 312,
    observacao: '',
  });

  const lancar = (lote, produto, n, sobra, kg, extra = {}) =>
    novo('lancamentos', dia(n), {
      loteId: lote.id,
      produtoId: produto.id,
      tipo: kg > 0 ? 'abastecimento' : 'inspecao',
      sobraTipo: sobra === null ? 'nao_verificada' : 'medida',
      sobraKg: sobra,
      destinoSobraAnterior: null,
      quantidade: kg > 0 ? kg : null,
      unidade: kg > 0 ? 'kg' : null,
      pesoSacoKg: produto.pesoSacoKg,
      fornecidoKg: kg,
      perdaKg: 0,
      perdaMotivo: null,
      perdaMomento: null,
      condicaoCocho: 'Bom',
      observacao: '',
      ...extra,
    });

  lancar(lote1, produtoA, -24, 0, 90);
  lancar(lote1, produtoA, -22, 15, 90);
  lancar(lote1, produtoA, -20, 22, 90, { quantidade: 3, unidade: 'saco' });
  lancar(lote1, produtoA, -17, 4, 120, { quantidade: 4, unidade: 'saco' });
  lancar(lote1, produtoA, -14, 10, 120, {
    perdaKg: 6,
    perdaMotivo: 'Molhou com chuva',
    perdaMomento: 'antes',
    condicaoCocho: 'Molhado',
  });
  lancar(lote1, produtoA, -11, 0, 120);
  lancar(lote1, produtoA, -9, 28, 60, { sobraTipo: 'estimada' });
  lancar(lote1, produtoA, -7, 6, 90);
  lancar(lote1, produtoA, -4, 0, 90);
  lancar(lote1, produtoA, -2, 14, 60);
  lancar(lote1, produtoA, 0, 6, 90);

  lancar(lote2, produtoA, -20, 0, 60);
  lancar(lote2, produtoA, -16, 5, 60);
  lancar(lote2, produtoB, -12, 8, 50, { destinoSobraAnterior: 'ficou', quantidade: 2, unidade: 'saco' });
  lancar(lote2, produtoB, -8, 3, 50, { quantidade: 2, unidade: 'saco' });
  lancar(lote2, produtoB, -4, 6, 50, { quantidade: 2, unidade: 'saco' });
  lancar(lote2, produtoB, 0, null, 50, { quantidade: 2, unidade: 'saco', condicaoCocho: 'Sujo' });

  return { fazenda, registros };
}

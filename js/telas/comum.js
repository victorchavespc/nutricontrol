// Trechos usados em mais de uma tela.

import { UNIDADES, temConsumo } from '../calculo.js';
import { AVISOS, MOTIVOS, NOME_POSICAO, NOME_SITUACAO, TIPOS_MOVIMENTACAO, TIPOS_SOBRA } from '../constantes.js';
import { dados } from '../dados.js';
import { dataHora, duracao, kg, numero, percentualComSinal } from '../formatos.js';
import { descreverFaixa, valoresDoConsumo } from '../resumo.js';
import { avisar, botao, caixa, confirmar, el, nota } from '../ui.js';

const ICONE_POSICAO = { dentro: '■', abaixo: '▼', acima: '▲' };

export const seloDePosicao = (posicao) =>
  posicao
    ? el('p', { class: `selo selo-${posicao === 'dentro' ? 'dentro' : 'fora'}` },
        el('span', { 'aria-hidden': 'true' }, ICONE_POSICAO[posicao]), ` ${NOME_POSICAO[posicao]}`)
    : null;

/** Tabela com cada parcela da conta, para quem quiser conferir. */
export function contaDoIntervalo(i, produto) {
  const linha = (nome, valor) => (valor === null ? null : el('tr', {}, el('th', { scope: 'row' }, nome), el('td', {}, valor)));
  const calculado = temConsumo(i);
  return el('table', { class: 'conta' }, el('tbody', {},
    linha('Produto', produto?.nome ?? '-'),
    linha('Início', dataHora(i.inicio)),
    linha('Fim', dataHora(i.fim)),
    linha('Duração', duracao(i.dias)),
    linha('No cocho após abastecer', i.situacao === 'incompleto' && i.motivo === 'sobra_produto_anterior' ? 'mistura de produtos' : kg(i.saldoInicialKg)),
    linha('+ Fornecido durante o período', kg(i.fornecidoNoIntervaloKg)),
    linha('- Sobra no fim', i.sobraFinalKg === null ? 'não verificada' : kg(i.sobraFinalKg)),
    linha('- Perdas', kg(i.perdasKg)),
    calculado ? linha('= Sumiu do cocho', kg(i.desaparecimentoKg)) : null,
    calculado ? linha('Animais-dia', numero(i.animaisDia, 1)) : null,
    calculado ? linha('Kg de peso vivo-dia', i.kgDia === null ? 'dados incompletos' : numero(i.kgDia, 0)) : null,
    calculado ? valoresDoConsumo(i).map((v) => linha(v.rotulo, v.valor === null ? 'dados incompletos' : numero(v.valor, UNIDADES[v.unidade].casas))) : null,
    linha('Meta na data', descreverFaixa(i.faixa)),
    i.desvioPct === null ? null : linha('Desvio da meta', percentualComSinal(i.desvioPct))));
}

export const avisosDoIntervalo = (i) => i.avisos.map((a) => nota(AVISOS[a], 'observacao'));

export function porqueNaoCalculou(i) {
  return caixa(i.situacao === 'inconsistente' ? 'erro' : 'atencao', NOME_SITUACAO[i.situacao],
    el('p', {}, MOTIVOS[i.motivo] ?? 'Não foi possível calcular este período.'));
}

/** Aviso de ureia: só o que está no cadastro do produto. */
export function avisoDoProduto(produto) {
  if (!produto || (!produto.contemUreia && !produto.textoAviso)) return null;
  return caixa('atencao', produto.contemUreia ? 'Contém ureia' : 'Aviso do produto',
    el('p', { class: 'texto-livre' }, produto.textoAviso || 'Nenhum texto de aviso foi escrito no cadastro deste produto.'));
}

/* ---------- Histórico de alterações e exclusão ---------- */

const CAMPOS = {
  nome: 'Nome', categoria: 'Categoria', animais: 'Animais', pesoMedioKg: 'Peso médio (kg)', pastoId: 'Pasto',
  dataHora: 'Data e hora', responsavel: 'Responsável', pesoSacoKg: 'Peso do saco (kg)', categorias: 'Categorias indicadas',
  faixas: 'Meta e faixa', contemUreia: 'Contém ureia', textoAviso: 'Texto de aviso', tipo: 'Tipo', quantidade: 'Quantidade',
  observacao: 'Observação', produtoId: 'Produto', loteId: 'Lote', sobraTipo: 'Tipo de sobra', sobraKg: 'Sobra (kg)',
  destinoSobraAnterior: 'Sobra do produto antigo', unidade: 'Unidade', fornecidoKg: 'Fornecido (kg)', perdaKg: 'Perda (kg)',
  perdaMotivo: 'Motivo da perda', perdaMomento: 'Momento da perda', condicaoCocho: 'Condição do cocho',
};
const PALAVRAS = {
  ...TIPOS_SOBRA, ...TIPOS_MOVIMENTACAO, abastecimento: 'Abastecimento', inspecao: 'Só inspeção', retirada: 'Retirada',
  ficou: 'Ficou no cocho', mesmo: 'Mesmo produto', antes: 'Antes de abastecer', depois: 'Ao abastecer', saco: 'sacos',
};

function escreverValor(campo, valor, nomes) {
  if (valor === null || valor === undefined || valor === '') return 'vazio';
  if (campo.endsWith('Id')) return nomes.get(valor) ?? 'outro registro';
  if (campo === 'dataHora') return dataHora(valor);
  if (campo === 'faixas') return valor.map((f) => `${f.vigenteDesde ? `desde ${dataHora(f.vigenteDesde)}: ` : ''}${descreverFaixa(f)}`).join('; ') || 'vazio';
  if (Array.isArray(valor)) return valor.join(', ') || 'vazio';
  if (typeof valor === 'boolean') return valor ? 'sim' : 'não';
  if (typeof valor === 'number') return numero(valor, 3);
  return PALAVRAS[valor] ?? valor;
}

/** Mostra o que mudou, quando e por quem. Nada se perde ao editar. */
export async function blocoDeHistorico(registro) {
  const alteracoes = await dados.alteracoesDe(registro.id);
  const origem = nota(`Registrado em ${dataHora(registro.criadoEm)}. Responsável: ${registro.responsavel}.`);
  if (!alteracoes.length) return origem;
  const nomes = new Map();
  for (const tabela of ['pastos', 'produtos', 'lotes']) {
    for (const r of await dados.listar(tabela, { fazendaId: registro.fazendaId, comExcluidos: true })) nomes.set(r.id, r.nome);
  }
  const itens = alteracoes.map((a, i) => {
    const depois = i === 0 ? registro : alteracoes[i - 1].anterior;
    const mudancas = Object.keys(CAMPOS)
      .filter((c) => JSON.stringify(a.anterior[c] ?? null) !== JSON.stringify(depois[c] ?? null))
      .map((c) => el('li', {}, `${CAMPOS[c]}: era "${escreverValor(c, a.anterior[c], nomes)}", passou para "${escreverValor(c, depois[c], nomes)}"`));
    return el('li', {},
      el('strong', {}, `${a.acao === 'exclusao' ? 'Excluído' : 'Editado'} em ${dataHora(a.dataHora)} por ${a.responsavel}`),
      mudancas.length ? el('ul', {}, mudancas) : null);
  });
  return el('div', {}, origem,
    el('details', { class: 'dobra' }, el('summary', {}, `Histórico de alterações (${alteracoes.length})`), el('ul', { class: 'historico' }, itens)));
}

export function botaoExcluir({ tabela, registro, nome, impedimento, depois }) {
  return botao('Excluir', async () => {
    const motivo = await impedimento?.();
    if (motivo) return avisar(motivo);
    const certo = await confirmar({
      titulo: `Excluir ${nome}?`,
      texto: 'Ele deixa de aparecer e de entrar nas contas. Os valores ficam guardados no histórico e no backup.',
      sim: 'Excluir',
      perigo: true,
    });
    if (!certo) return;
    await dados.excluir(tabela, registro.id);
    avisar('Excluído.');
    depois();
  }, 'perigo-leve');
}

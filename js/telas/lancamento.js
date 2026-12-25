// Novo lançamento e correção de lançamento.

import { calcularIntervalos, produtoNoCocho } from '../calculo.js';
import { CONDICOES_COCHO, MOTIVOS, MOTIVOS_PERDA } from '../constantes.js';
import { dados } from '../dados.js';
import { dataHora, kg, numero } from '../formatos.js';
import {
  avisar, botaoSalvar, caixa, campoDataHora, campoNumero, campoOpcoes, campoSelecao, campoTexto, conferencia,
  confirmar, el, linkBotao, nota,
} from '../ui.js';
import { avisoDoProduto, blocoDeHistorico, botaoExcluir } from './comum.js';

export async function telaNovoLancamento(ctx) {
  return montarTela(ctx, null, ctx.params[0]);
}

export async function telaEditarLancamento(ctx) {
  const registro = await dados.obter('lancamentos', ctx.params[0]);
  return registro && !registro.excluidoEm ? montarTela(ctx, registro, registro.loteId) : null;
}

async function montarTela({ config, navegar }, registro, loteId) {
  let pacote = await dados.carregarLote(loteId);
  if (!pacote) return null;
  const voltar = `#/lote/${loteId}`;
  const titulo = registro ? 'Corrigir lançamento' : 'Novo lançamento';
  const lotes = await dados.listar('lotes', { fazendaId: pacote.lote.fazendaId });
  const produtos = pacote.produtos.filter((p) => !p.excluidoEm || p.id === registro?.produtoId);
  if (!produtos.length) {
    return {
      titulo, voltar,
      corpo: [caixa('info', 'Falta cadastrar um produto', el('p', {}, 'Cadastre o suplemento antes de lançar.'))],
      acao: linkBotao('Cadastrar produto', '#/cadastros/produtos/novo', 'principal'),
    };
  }

  const outros = () => pacote.lancamentos.filter((l) => l.id !== registro?.id);
  const ultimoAntes = [...outros()].sort((a, b) => a.dataHora.localeCompare(b.dataHora)).pop();
  const noCocho = produtoNoCocho(outros(), new Date().toISOString());
  const produtoInicial =
    registro?.produtoId ?? produtos.find((p) => p.id === noCocho || produtos.length === 1)?.id ?? null;

  /* Campos */
  const atualizar = () => ajustarTela();
  const lote = campoSelecao({
    rotulo: 'Lote', opcoes: lotes.map((l) => ({ valor: l.id, texto: l.nome })), valor: loteId,
    aoMudar: async () => {
      pacote = await dados.carregarLote(lote.valor());
      ajustarTela();
    },
  });
  const tipo = campoOpcoes({
    rotulo: 'O que você fez?', colunas: 2,
    opcoes: [{ valor: 'abastecimento', texto: 'Abasteci' }, { valor: 'inspecao', texto: 'Só olhei', dica: 'sem fornecer' }],
    valor: registro?.tipo ?? 'abastecimento', aoMudar: atualizar,
  });
  const produto = campoSelecao({
    rotulo: 'Produto', vazio: produtoInicial ? null : 'Escolha',
    opcoes: produtos.map((p) => ({ valor: p.id, texto: p.nome })), valor: produtoInicial, aoMudar: atualizar,
  });
  const sobraInicial = registro ? (registro.sobraTipo === 'medida' && registro.sobraKg === 0 ? 'vazio' : registro.sobraTipo) : null;
  const sobraTipo = campoOpcoes({
    rotulo: 'Sobra no cocho antes de abastecer', colunas: 2,
    dica: 'Conte só o que continua no cocho. O que foi jogado fora entra em perdas.',
    opcoes: [
      { valor: 'vazio', texto: 'Vazio', dica: '0 kg' },
      { valor: 'medida', texto: 'Medida', dica: 'pesei' },
      { valor: 'estimada', texto: 'Estimada', dica: 'calculei a olho' },
      { valor: 'nao_verificada', texto: 'Não verificada', dica: 'não olhei' },
    ],
    valor: sobraInicial,
    aoMudar: () => {
      ajustarTela();
      if (!sobraKg.no.hidden && !sobraKg.entrada.value) sobraKg.focar();
    },
  });
  const sobraKg = campoNumero({ rotulo: 'Quanto sobrou', unidade: 'kg', valor: sobraInicial === 'vazio' ? null : registro?.sobraKg, aoMudar: atualizar });
  const destinoNaTroca = campoOpcoes({
    rotulo: 'Você trocou o produto. O que foi feito com a sobra do produto antigo?',
    opcoes: [
      { valor: 'retirada', texto: 'Retirei do cocho' },
      { valor: 'ficou', texto: 'Ficou no cocho', dica: 'O próximo período fica como dados incompletos' },
    ],
    valor: registro?.destinoSobraAnterior,
  });
  const destinoNoPrimeiro = campoOpcoes({
    rotulo: 'A sobra que estava no cocho é deste mesmo produto?',
    opcoes: [
      { valor: 'mesmo', texto: 'Sim, é o mesmo' },
      { valor: 'retirada', texto: 'Não, e eu retirei' },
      { valor: 'ficou', texto: 'Não, e ela ficou', dica: 'O próximo período fica como dados incompletos' },
    ],
    valor: registro?.destinoSobraAnterior,
  });
  const quantidade = campoNumero({ rotulo: 'Quantidade', valor: registro?.quantidade, aoMudar: atualizar });
  const unidade = campoOpcoes({
    rotulo: 'Unidade', colunas: 2, opcoes: [{ valor: 'kg', texto: 'kg' }, { valor: 'saco', texto: 'sacos' }],
    valor: registro?.unidade ?? ultimoAntes?.unidade ?? 'kg', aoMudar: atualizar,
  });
  const conversao = el('p', { class: 'conversao', 'aria-live': 'polite' });
  const condicao = campoOpcoes({
    rotulo: 'Condição do cocho', opcional: true, colunas: 2,
    opcoes: CONDICOES_COCHO.map((c) => ({ valor: c, texto: c })), valor: registro?.condicaoCocho,
  });
  const houvePerda = campoOpcoes({
    rotulo: 'Houve perda de produto?', colunas: 2, opcoes: [{ valor: 'nao', texto: 'Não' }, { valor: 'sim', texto: 'Sim' }],
    valor: registro?.perdaKg > 0 ? 'sim' : 'nao', aoMudar: atualizar,
  });
  const perdaKg = campoNumero({ rotulo: 'Quanto se perdeu', unidade: 'kg', valor: registro?.perdaKg || null });
  const perdaMotivo = campoSelecao({
    rotulo: 'Motivo da perda', vazio: 'Escolha', opcoes: MOTIVOS_PERDA.map((m) => ({ valor: m, texto: m })), valor: registro?.perdaMotivo,
  });
  const perdaMomento = campoOpcoes({
    rotulo: 'Qual produto se perdeu?',
    opcoes: [
      { valor: 'antes', texto: 'O que já estava no cocho', dica: 'desde o último lançamento' },
      { valor: 'depois', texto: 'O que coloquei agora', dica: 'por exemplo, derramou ao abastecer' },
    ],
    valor: registro?.perdaMomento ?? (ultimoAntes ? 'antes' : 'depois'),
  });
  const observacao = campoTexto({ rotulo: 'Observação', opcional: true, linhas: 2, valor: registro?.observacao });
  const quando = campoDataHora({ rotulo: 'Data e hora', automatico: !registro, valor: registro?.dataHora, aoMudar: atualizar });
  const responsavel = campoTexto({ rotulo: 'Responsável', valor: registro?.responsavel ?? config.responsavel, autocomplete: 'name' });

  const areaProduto = el('div', { class: 'avisos-produto' });
  const produtoDaInspecao = nota('');
  const blocoQuantidade = el('div', {}, el('div', { class: 'quantidade' }, quantidade.no, unidade.no), conversao);

  /* Situação atual do formulário */
  const inspecao = () => tipo.valor() === 'inspecao';
  const momento = () => quando.valor() ?? new Date().toISOString();
  const produtoAntes = () => produtoNoCocho(outros(), momento());
  const produtoId = () => (inspecao() ? (produtoAntes() ?? produto.valor()) : produto.valor());
  const acharProduto = (id) => pacote.produtos.find((p) => p.id === id) ?? null;
  const pesoDoSaco = () => {
    const p = acharProduto(produto.valor());
    return (registro?.produtoId === p?.id && registro?.pesoSacoKg) || p?.pesoSacoKg || null;
  };
  const emSacos = () => unidade.valor() === 'saco' && pesoDoSaco() !== null;
  const temQueInformarKg = () => ['medida', 'estimada'].includes(sobraTipo.valor());
  const perguntaDestino = () => {
    if (inspecao() || !produto.valor()) return null;
    const antes = produtoAntes();
    const temSobraLida = temQueInformarKg() && sobraKg.valor() !== 0;
    if (antes && antes !== produto.valor()) return temSobraLida || sobraTipo.valor() === 'nao_verificada' ? destinoNaTroca : null;
    return !antes && temSobraLida ? destinoNoPrimeiro : null;
  };

  function ajustarTela() {
    const p = acharProduto(produtoId());
    produto.mostrar(!inspecao() || !produtoAntes());
    produtoDaInspecao.hidden = !inspecao() || !produtoAntes();
    produtoDaInspecao.textContent = `Produto no cocho: ${p?.nome ?? '-'}`;
    const foraDaCategoria = p?.categorias?.length && !p.categorias.includes(pacote.lote.categoria);
    areaProduto.replaceChildren(...[
      avisoDoProduto(p),
      foraDaCategoria && !inspecao()
        ? caixa('atencao', 'Confira o produto', el('p', {}, `No cadastro, ele é indicado para: ${p.categorias.join(', ')}. Este lote é de: ${pacote.lote.categoria}.`))
        : null,
    ].filter(Boolean));
    sobraKg.mostrar(temQueInformarKg());
    destinoNaTroca.mostrar(perguntaDestino() === destinoNaTroca);
    destinoNoPrimeiro.mostrar(perguntaDestino() === destinoNoPrimeiro);
    blocoQuantidade.hidden = inspecao();
    unidade.mostrar(pesoDoSaco() !== null);
    const q = quantidade.valor();
    conversao.textContent = !emSacos() ? '' : q > 0
      ? `${numero(q, 2)} x ${kg(pesoDoSaco())} = ${kg(q * pesoDoSaco())}`
      : `Cada saco tem ${kg(pesoDoSaco())}`;
    const comPerda = houvePerda.valor() === 'sim';
    perdaKg.mostrar(comPerda);
    perdaMotivo.mostrar(comPerda);
    perdaMomento.mostrar(comPerda && !inspecao());
  }

  /* Gravação */
  function lerValores() {
    const c = conferencia([lote, tipo, produto, sobraTipo, sobraKg, destinoNaTroca, destinoNoPrimeiro, quantidade, unidade, perdaKg, perdaMotivo, perdaMomento, quando, responsavel]);
    const data = quando.valor();
    if (c.exigir(data, quando, 'Informe a data e a hora.')) {
      c.exigir(new Date(data).getTime() <= Date.now() + 60000, quando, 'A data não pode estar no futuro.');
    }
    c.exigir(produtoId(), produto, 'Escolha o produto.');
    c.exigir(sobraTipo.valor(), sobraTipo, 'Diga como estava a sobra. Se não olhou, escolha "Não verificada".');
    if (temQueInformarKg() && c.numeroOpcional(sobraKg)) c.exigir(sobraKg.valor() !== null, sobraKg, 'Informe quantos kg sobraram.');
    const destino = perguntaDestino();
    if (destino) c.exigir(destino.valor(), destino, 'Escolha uma das opções.');
    if (!inspecao()) c.numeroPositivo(quantidade, 'Informe a quantidade fornecida.');
    const comPerda = houvePerda.valor() === 'sim';
    if (comPerda) {
      c.numeroPositivo(perdaKg, 'Informe quantos kg se perderam.');
      c.exigir(perdaMotivo.valor(), perdaMotivo, 'Escolha o motivo.');
    }
    c.exigir(responsavel.valor(), responsavel, 'Escreva quem fez o lançamento.');
    if (!c.passou()) return null;

    const abasteceu = !inspecao();
    const q = quantidade.valor();
    return {
      loteId: lote.valor(),
      produtoId: produtoId(),
      dataHora: data,
      responsavel: responsavel.valor(),
      tipo: tipo.valor(),
      sobraTipo: sobraTipo.valor() === 'vazio' ? 'medida' : sobraTipo.valor(),
      sobraKg: sobraTipo.valor() === 'vazio' ? 0 : temQueInformarKg() ? sobraKg.valor() : null,
      destinoSobraAnterior: destino?.valor() ?? null,
      quantidade: abasteceu ? q : null,
      unidade: abasteceu ? (emSacos() ? 'saco' : 'kg') : null,
      pesoSacoKg: abasteceu ? pesoDoSaco() : null,
      fornecidoKg: !abasteceu ? 0 : emSacos() ? Number((q * pesoDoSaco()).toFixed(6)) : q,
      perdaKg: comPerda ? perdaKg.valor() : 0,
      perdaMotivo: comPerda ? perdaMotivo.valor() : null,
      perdaMomento: comPerda ? (abasteceu ? perdaMomento.valor() : 'antes') : null,
      condicaoCocho: condicao.valor(),
      observacao: observacao.valor(),
    };
  }

  /** Simula a conta com o lançamento novo e avisa antes de gravar se algo não bater. */
  function problemas(valores) {
    const id = registro?.id ?? 'novo';
    const simulado = { criadoEm: new Date().toISOString(), ...registro, ...valores, id, excluidoEm: null };
    const intervalos = calcularIntervalos({ ...pacote, lancamentos: [...outros(), simulado] });
    const textos = intervalos
      .filter((i) => i.situacao === 'inconsistente' && [i.lancamentoInicialId, i.lancamentoFinalId].includes(id))
      .map((i) => {
        const havia = i.saldoInicialKg + i.fornecidoNoIntervaloKg;
        const conta = i.motivo === 'sobra_maior_que_saldo'
          ? ` Havia no máximo ${kg(Math.max(0, havia - i.perdasKg))} e a sobra informada é de ${kg(i.sobraFinalKg)}.` : '';
        return `De ${dataHora(i.inicio)} a ${dataHora(i.fim)}: ${MOTIVOS[i.motivo]}${conta}`;
      });
    if (textos.length) textos.push('Se salvar assim, o consumo desse período não será calculado.');
    if (valores.dataHora < pacote.lote.dataHora) {
      textos.push(`O lote está cadastrado desde ${dataHora(pacote.lote.dataHora)}. Este lançamento é anterior e o período ficará como dados incompletos.`);
    }
    return textos;
  }

  const salvar = botaoSalvar(registro ? 'Salvar correção' : 'Salvar lançamento', async () => {
    const valores = lerValores();
    if (!valores) return;
    const textos = problemas(valores);
    if (textos.length && !(await confirmar({ titulo: 'Os dados não batem', texto: textos, sim: 'Salvar assim mesmo', nao: 'Voltar e corrigir', preferirNao: true }))) return;
    if (registro) await dados.atualizar('lancamentos', registro.id, valores);
    else {
      await dados.criar('lancamentos', { ...valores, fazendaId: pacote.lote.fazendaId });
      if (valores.responsavel !== config.responsavel) await dados.salvarConfig({ responsavel: valores.responsavel });
    }
    avisar(registro ? 'Correção salva.' : 'Lançamento salvo.');
    navegar(`#/lote/${valores.loteId}`);
  });

  ajustarTela();
  return {
    titulo,
    voltar,
    corpo: [
      registro ? lote.no : el('p', { class: 'cabeca-lote' }, el('strong', {}, pacote.lote.nome),
        lotes.length > 1 ? el('a', { href: '#/lancar' }, 'Trocar lote') : null),
      tipo.no, produto.no, produtoDaInspecao, areaProduto, sobraTipo.no, sobraKg.no, destinoNaTroca.no, destinoNoPrimeiro.no,
      blocoQuantidade, houvePerda.no, perdaKg.no, perdaMotivo.no, perdaMomento.no, condicao.no, quando.no, observacao.no, responsavel.no,
      registro ? el('div', { class: 'rodape-ficha' }, await blocoDeHistorico(registro),
        botaoExcluir({ tabela: 'lancamentos', registro, nome: 'este lançamento', depois: () => navegar(voltar) })) : null,
    ],
    acao: salvar,
  };
}

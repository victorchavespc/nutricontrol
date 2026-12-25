// Primeira abertura, lista de lotes e escolha do lote para lançar.

import { calcularIntervalos, resumirConsumo, situacaoDoLoteEm, temConsumo } from '../calculo.js';
import { deveLembrarBackup, diasSemBackup } from '../backup.js';
import { NOME_SITUACAO } from '../constantes.js';
import { dados } from '../dados.js';
import { haQuantoTempo, numero, percentualComSinal } from '../formatos.js';
import { valoresDoConsumo } from '../resumo.js';
import { avisar, botao, botaoSalvar, caixa, campoTexto, conferencia, el, linkBotao, nota } from '../ui.js';
import { seloDePosicao } from './comum.js';

const ehIPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);
const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

/** No iPhone, o que é gravado no Safari não aparece no aplicativo da Tela de Início. */
const avisoDeInstalacao = () =>
  ehIPhone && !instalado
    ? caixa('atencao', 'Antes de cadastrar, instale na Tela de Início',
        el('p', {}, 'No Safari, toque em Compartilhar e em "Adicionar à Tela de Início". Depois use sempre o ícone: o que for gravado aqui no Safari não aparece no aplicativo instalado.'))
    : null;

export async function telaComecar({ config, fazenda, navegar }) {
  const nome = campoTexto({ rotulo: 'Seu nome', dica: 'Aparece como responsável em cada registro.', autocomplete: 'name' });
  const nomeFazenda = campoTexto({ rotulo: 'Nome da fazenda' });
  const pedirFazenda = !fazenda || fazenda.exemplo;
  const campos = pedirFazenda ? [nome, nomeFazenda] : [nome];
  const salvar = botaoSalvar('Começar', async () => {
    const c = conferencia(campos);
    c.exigir(nome.valor(), nome, 'Escreva seu nome.');
    if (pedirFazenda) c.exigir(nomeFazenda.valor(), nomeFazenda, 'Escreva o nome da fazenda.');
    if (!c.passou()) return;
    await dados.salvarConfig({ responsavel: nome.valor() });
    if (pedirFazenda) {
      const nova = await dados.criar('fazendas', { nome: nomeFazenda.valor() });
      await dados.salvarConfig({ fazendaAtualId: nova.id });
    }
    navegar('#/');
  });
  return {
    titulo: 'Vamos começar',
    voltar: config.fazendaAtualId ? '#/' : null,
    corpo: [
      avisoDeInstalacao(),
      campos.map((c) => c.no),
      fazenda ? null : el('div', { class: 'alternativas' },
        el('h2', {}, 'Outras opções'),
        linkBotao('Já tenho um backup', '#/backup', 'secundario'),
        botao('Ver com dados de demonstração', async () => {
          await dados.carregarExemplo();
          avisar('Demonstração carregada.');
          navegar('#/');
        }, 'secundario')),
    ],
    acao: salvar,
  };
}

const valorDoCartao = (v) =>
  v.valor === null
    ? el('p', { class: 'situacao' }, `Dados incompletos para ${v.rotulo}`)
    : el('p', { class: 'valor-medio' }, v.texto, el('small', {}, ` ${v.rotulo}`));

function cartaoDoLote(pacote, pastos, agora) {
  const { lote, movimentacoes, lancamentos } = pacote;
  const { ultimo, ultimoCalculado } = resumirConsumo(calcularIntervalos(pacote), lancamentos);
  const situacao = situacaoDoLoteEm(lote, movimentacoes, agora);
  const datas = lancamentos.map((l) => l.dataHora).sort();
  const recente = datas[datas.length - 1];
  const pasto = pastos.find((p) => p.id === lote.pastoId);
  const mostrado = temConsumo(ultimo) ? ultimo : ultimoCalculado;
  return el('a', { class: 'cartao cartao-lote', href: `#/lote/${lote.id}` },
    el('h2', {}, lote.nome),
    el('p', { class: 'nota' }, [lote.categoria, pasto?.nome, `${numero(situacao?.animais ?? null, 0)} animais`].filter(Boolean).join(' · ')),
    !temConsumo(ultimo) ? el('p', { class: 'situacao' }, ultimo ? NOME_SITUACAO[ultimo.situacao] : NOME_SITUACAO.incompleto) : null,
    mostrado
      ? [
          valorDoCartao(valoresDoConsumo(mostrado)[0]),
          mostrado.desvioPct === null ? null : el('p', {}, `${percentualComSinal(mostrado.desvioPct)} em relação à meta`),
          nota(`${NOME_SITUACAO[mostrado.situacao]}, período terminado ${haQuantoTempo(mostrado.fim, agora)}`),
          seloDePosicao(mostrado.posicao),
        ]
      : null,
    nota(recente ? `Último lançamento: ${haQuantoTempo(recente, agora)}` : 'Nenhum lançamento ainda'));
}

export async function telaInicio({ fazenda, config, navegar, agora }) {
  const [lotes, pastos, produtos, fazendas, situacaoBackup] = await Promise.all([
    dados.listar('lotes', { fazendaId: fazenda.id }),
    dados.listar('pastos', { fazendaId: fazenda.id }),
    dados.listar('produtos', { fazendaId: fazenda.id }),
    dados.listar('fazendas'),
    dados.situacaoDoBackup(),
  ]);
  const pacotes = await Promise.all(lotes.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true })).map((l) => dados.carregarLote(l.id)));

  const trocarFazenda = fazendas.length > 1
    ? el('label', { class: 'campo' }, 'Fazenda',
        el('select', {
          value: null,
          on: { change: async (e) => { await dados.salvarConfig({ fazendaAtualId: e.target.value }); navegar('#/'); } },
        }, fazendas.map((f) => el('option', { value: f.id, selected: f.id === config.fazendaAtualId }, f.nome))))
    : null;

  const dias = diasSemBackup(situacaoBackup);
  const lembrete = deveLembrarBackup(situacaoBackup) && !fazenda.exemplo
    ? caixa('atencao', `${dias} dias sem backup`,
        el('p', {}, 'Os dados estão só neste aparelho. Se ele quebrar ou sumir, tudo se perde.'),
        linkBotao('Fazer backup', '#/backup', 'secundario'))
    : null;

  let acao;
  let vazio = null;
  if (!produtos.length) {
    vazio = caixa('info', 'Falta cadastrar um produto', el('p', {}, 'Cadastre o suplemento com o peso do saco e a meta de consumo.'));
    acao = linkBotao('Cadastrar produto', '#/cadastros/produtos/novo', 'principal');
  } else if (!lotes.length) {
    vazio = caixa('info', 'Falta cadastrar um lote', el('p', {}, 'Informe a categoria, a quantidade de animais e o peso médio.'));
    acao = linkBotao('Cadastrar lote', '#/cadastros/lotes/novo', 'principal');
  } else {
    acao = linkBotao('Novo lançamento', lotes.length === 1 ? `#/lancar/${lotes[0].id}` : '#/lancar', 'principal');
  }
  return {
    titulo: fazenda.nome,
    aba: 'inicio',
    corpo: [avisoDeInstalacao(), lembrete, trocarFazenda, vazio, pacotes.map((p) => cartaoDoLote(p, pastos, agora))],
    acao,
  };
}

export async function telaEscolherLote({ fazenda }) {
  const lotes = await dados.listar('lotes', { fazendaId: fazenda.id });
  const pastos = await dados.listar('pastos', { fazendaId: fazenda.id });
  lotes.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
  return {
    titulo: 'Qual lote?',
    voltar: '#/',
    corpo: lotes.length
      ? lotes.map((l) => el('a', { class: 'botao escolha', href: `#/lancar/${l.id}` }, l.nome,
          el('small', {}, [l.categoria, pastos.find((p) => p.id === l.pastoId)?.nome].filter(Boolean).join(' · '))))
      : [caixa('info', 'Nenhum lote cadastrado'), linkBotao('Cadastrar lote', '#/cadastros/lotes/novo', 'principal')],
  };
}

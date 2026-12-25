// Início do aplicativo: navegação, moldura das telas e atualização de versão.

import { MARCA_EXEMPLO } from './constantes.js';
import { dados, protegerArmazenamento } from './dados.js';
import { RESPONSAVEL_EXEMPLO } from './exemplo.js';
import { avisar, botao, caixa, el } from './ui.js';
import { telaCadastros, telaFicha, telaLista } from './telas/cadastros.js';
import { telaComecar, telaEscolherLote, telaInicio } from './telas/inicio.js';
import { telaEditarLancamento, telaNovoLancamento } from './telas/lancamento.js';
import { telaBackup, telaMais } from './telas/mais.js';
import { telaEditarMovimentacao, telaNovaMovimentacao } from './telas/movimentacao.js';
import { telaPainel, telaResumo } from './telas/painel.js';

const ROTAS = [
  [/^\/$/, telaInicio],
  [/^\/comecar$/, telaComecar],
  [/^\/lancar$/, telaEscolherLote],
  [/^\/lancar\/([\w-]+)$/, telaNovoLancamento],
  [/^\/lancamento\/([\w-]+)$/, telaEditarLancamento],
  [/^\/lote\/([\w-]+)$/, telaPainel],
  [/^\/lote\/([\w-]+)\/movimentar$/, telaNovaMovimentacao],
  [/^\/lote\/([\w-]+)\/resumo$/, telaResumo],
  [/^\/movimentacao\/([\w-]+)$/, telaEditarMovimentacao],
  [/^\/cadastros$/, telaCadastros],
  [/^\/cadastros\/(fazendas|pastos|lotes|produtos)$/, telaLista],
  [/^\/cadastros\/(fazendas|pastos|lotes|produtos)\/([\w-]+)$/, telaFicha],
  [/^\/mais$/, telaMais],
  [/^\/backup$/, telaBackup],
];

const ABAS = [
  ['inicio', '#/', 'Lotes'],
  ['cadastros', '#/cadastros', 'Cadastros'],
  ['mais', '#/mais', 'Mais'],
];

const raiz = document.getElementById('app');
let versaoNova = null;
let desenhoAtual = 0;

function navegar(destino) {
  if (location.hash === destino) desenhar();
  else location.replace(destino);
}

async function fazendaEmUso(config) {
  const fazendas = await dados.listar('fazendas');
  return fazendas.find((f) => f.id === config.fazendaAtualId) ?? fazendas.find((f) => !f.exemplo) ?? fazendas[0] ?? null;
}

/** Antes de tudo é preciso saber quem usa e qual é a fazenda. */
function precisaComecar(caminho, config, fazenda) {
  if (caminho === '/backup') return false;
  const semNome = !config.responsavel || config.responsavel === RESPONSAVEL_EXEMPLO;
  return !fazenda || (semNome && (!fazenda.exemplo || caminho === '/cadastros/fazendas/novo'));
}

async function montar() {
  let config = await dados.lerConfig();
  const fazenda = await fazendaEmUso(config);
  if (fazenda && fazenda.id !== config.fazendaAtualId) config = await dados.salvarConfig({ fazendaAtualId: fazenda.id });
  const caminho = decodeURIComponent(location.hash.slice(1)) || '/';
  const contexto = { config, fazenda, navegar, agora: new Date().toISOString() };
  if (precisaComecar(caminho, config, fazenda)) return { ...(await telaComecar({ ...contexto, params: [] })), fazenda };
  for (const [padrao, tela] of ROTAS) {
    const achado = caminho.match(padrao);
    if (!achado) continue;
    const resultado = await tela({ ...contexto, params: achado.slice(1) });
    if (resultado) return { ...resultado, fazenda };
  }
  return { titulo: 'Não encontrado', voltar: '#/', corpo: [el('p', {}, 'Esta página não existe ou o registro foi excluído.')], fazenda };
}

async function desenhar() {
  const meu = ++desenhoAtual;
  let tela;
  try {
    tela = await montar();
  } catch (erro) {
    console.error(erro);
    tela = {
      titulo: 'Algo deu errado',
      corpo: [caixa('erro', 'Não foi possível abrir os dados', el('p', {}, erro?.message ?? 'Erro desconhecido.'),
        el('p', {}, 'Navegação privada costuma bloquear o armazenamento. Feche e abra o aplicativo de novo.'))],
      acao: botao('Tentar de novo', () => location.reload(), 'principal'),
    };
  }
  if (meu !== desenhoAtual) return; // outra navegação começou no meio do caminho

  const titulo = el('h1', { tabindex: -1 }, tela.titulo);
  raiz.replaceChildren(...[
    el('header', { class: 'topo' }, tela.voltar ? el('a', { class: 'voltar', href: tela.voltar }, '‹ Voltar') : null, titulo),
    tela.fazenda?.exemplo ? el('p', { class: 'faixa-exemplo', role: 'note' }, MARCA_EXEMPLO) : null,
    el('main', {},
      versaoNova && tela.aba ? caixa('info', 'Há uma versão nova', botao('Atualizar agora', aplicarVersaoNova, 'secundario')) : null,
      ...[tela.corpo].flat(Infinity).filter(Boolean)),
    tela.acao || tela.aba
      ? el('footer', { class: 'rodape' },
          tela.acao ? el('div', { class: 'acao' }, tela.acao) : null,
          tela.aba
            ? el('nav', { class: 'abas', 'aria-label': 'Principal' }, ABAS.map(([id, destino, nome]) =>
                el('a', { href: destino, 'aria-current': id === tela.aba ? 'page' : null }, nome)))
            : null)
      : null,
  ].filter(Boolean));
  document.title = `${tela.titulo} - NutriControl`;
  window.scrollTo(0, 0);
  titulo.focus({ preventScroll: true });
}

/* ---------- Funcionamento sem internet e versão nova ---------- */

let recarregarQuandoTrocar = false;

function aplicarVersaoNova() {
  recarregarQuandoTrocar = true;
  versaoNova?.postMessage('ATIVAR_VERSAO_NOVA');
}

async function prepararSemInternet() {
  if (!('serviceWorker' in navigator)) return;
  const primeiraVez = !navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recarregarQuandoTrocar) location.reload();
    else if (primeiraVez) avisar('Pronto para usar sem internet.');
  });
  const registro = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });
  const anunciar = (worker) => {
    if (!worker || !navigator.serviceWorker.controller) return;
    versaoNova = worker;
    if (document.querySelector('.abas')) desenhar();
  };
  anunciar(registro.waiting);
  registro.addEventListener('updatefound', () => {
    const chegando = registro.installing;
    chegando?.addEventListener('statechange', () => {
      if (chegando.state === 'installed') anunciar(chegando);
    });
  });
  // O aplicativo pode ficar dias aberto: procura versão nova ao voltar para ele.
  let ultimaBusca = Date.now();
  const procurar = () => {
    if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - ultimaBusca < 3600000) return;
    ultimaBusca = Date.now();
    registro.update().catch(() => {});
  };
  document.addEventListener('visibilitychange', procurar);
  window.addEventListener('online', procurar);
}

window.addEventListener('hashchange', desenhar);
window.addEventListener('unhandledrejection', (evento) => {
  console.error(evento.reason);
  avisar(`Algo deu errado. ${evento.reason?.message ?? ''}`);
});

desenhar();
protegerArmazenamento();
prepararSemInternet().catch((erro) => console.error('Service worker:', erro));

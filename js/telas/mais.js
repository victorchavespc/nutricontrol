// Backup, responsável, demonstração e informações do aplicativo.

import { TABELAS, diasSemBackup, montarBackup, nomeDaTabela, nomeDoArquivo, validarBackup } from '../backup.js';
import { MARCA_EXEMPLO } from '../constantes.js';
import { dados, protegerArmazenamento } from '../dados.js';
import { dataHora, haQuantoTempo, numero } from '../formatos.js';
import { avisar, botao, botaoSalvar, caixa, campoTexto, cartao, conferencia, confirmar, el, linkBotao, nota } from '../ui.js';
import { VERSAO } from '../versao.js';

const ehCelularApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);

const descreverUltimo = (s) => (s.ultimoBackupEm ? `Último backup: ${dataHora(s.ultimoBackupEm)} (${haQuantoTempo(s.ultimoBackupEm, s.agora)})` : 'Nenhum backup feito ainda.');

export async function telaMais({ config, navegar }) {
  const [situacao, fazendas, protegido] = await Promise.all([dados.situacaoDoBackup(), dados.listar('fazendas'), protegerArmazenamento()]);
  const semInternet = Boolean(navigator.serviceWorker?.controller);
  const nome = campoTexto({ rotulo: 'Nome', valor: config.responsavel, autocomplete: 'name' });
  const temExemplo = fazendas.some((f) => f.exemplo);
  return {
    titulo: 'Mais',
    aba: 'mais',
    corpo: [
      cartao(el('h2', {}, 'Backup'), nota(descreverUltimo(situacao)), linkBotao('Fazer ou restaurar backup', '#/backup', 'secundario')),
      cartao(el('h2', {}, 'Responsável'), nota('Quem está usando este aparelho. Vai em cada registro novo.'), nome.no,
        botao('Salvar nome', async () => {
          const c = conferencia([nome]);
          c.exigir(nome.valor(), nome, 'Escreva o nome.');
          if (!c.passou()) return;
          await dados.salvarConfig({ responsavel: nome.valor() });
          avisar('Nome salvo.');
        }, 'secundario')),
      cartao(el('h2', {}, 'Demonstração'),
        nota(`Uma fazenda inventada, marcada "${MARCA_EXEMPLO}", para conhecer o aplicativo. Fica separada dos seus dados.`),
        temExemplo
          ? botao('Apagar dados de demonstração', async () => {
              const certo = await confirmar({
                titulo: 'Apagar a demonstração?',
                texto: 'Some tudo o que está na fazenda de exemplo, inclusive o que você lançou nela. Seus dados reais não mudam.',
                sim: 'Apagar demonstração', perigo: true,
              });
              if (!certo) return;
              await dados.apagarExemplo();
              avisar('Demonstração apagada.');
              navegar('#/');
            }, 'perigo-leve')
          : botao('Carregar dados de demonstração', async () => {
              await dados.carregarExemplo();
              avisar('Demonstração carregada.');
              navegar('#/');
            }, 'secundario')),
      cartao(el('h2', {}, 'Sobre'),
        el('ul', { class: 'estado' },
          el('li', {}, `Versão ${VERSAO}`),
          el('li', {}, semInternet ? 'Pronto para abrir sem internet' : 'Ainda não está pronto para abrir sem internet. Feche e abra de novo com internet.'),
          el('li', {}, protegido ? 'O aparelho aceitou guardar os dados de forma permanente' : 'O aparelho não garantiu guardar os dados para sempre. Faça backup com frequência.')),
        nota('Os dados ficam só neste aparelho. Nada é enviado pela internet.')),
    ],
  };
}

/* ---------- Backup ---------- */

async function gerarArquivo() {
  const agora = new Date().toISOString();
  const backup = montarBackup(await dados.exportarTudo(), { agora, versaoApp: VERSAO });
  return { agora, arquivo: new File([JSON.stringify(backup)], nomeDoArquivo(agora), { type: 'application/json' }) };
}

function baixar(arquivo) {
  const endereco = URL.createObjectURL(arquivo);
  const link = el('a', { href: endereco, download: arquivo.name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(endereco), 60000);
}

const podeEnviar = (arquivo) => Boolean(navigator.canShare?.({ files: [arquivo] }));

/** Só marca o backup como feito depois que o arquivo saiu do aplicativo. */
async function exportar(navegar, { enviar }) {
  const { agora, arquivo } = await gerarArquivo();
  if (enviar && podeEnviar(arquivo)) {
    try {
      await navigator.share({ files: [arquivo] });
    } catch (erro) {
      if (erro.name === 'AbortError') return avisar('Backup cancelado.');
      baixar(arquivo);
    }
  } else {
    baixar(arquivo);
  }
  const salvou = await confirmar({
    titulo: 'O arquivo foi salvo?',
    texto: [`Procure por ${arquivo.name}.`, 'Guarde uma cópia fora deste aparelho.'],
    sim: 'Sim, foi salvo', nao: 'Não',
  });
  if (!salvou) return;
  await dados.registrarBackup(agora);
  avisar('Backup registrado.');
  navegar('#/backup');
}

const contar = (listas) => TABELAS.filter((t) => t !== 'alteracoes').map((t) => [t, listas[t].filter((r) => !r.excluidoEm).length]);

export async function telaBackup({ config, fazenda, navegar }) {
  const situacao = await dados.situacaoDoBackup();
  const { dados: atuais } = await dados.exportarTudo();
  const temDados = atuais.fazendas.length > 0;
  const dias = diasSemBackup(situacao);
  const areaDoArquivo = el('div', { 'aria-live': 'polite' });
  const semArquivo = new File(['{}'], 'teste.json', { type: 'application/json' });

  async function lerArquivo(arquivo) {
    const { ok, erros, backup } = validarBackup(await arquivo.text());
    if (!ok) {
      areaDoArquivo.replaceChildren(caixa('erro', 'Este arquivo não pode ser restaurado',
        el('ul', {}, erros.slice(0, 5).map((e) => el('li', {}, e))),
        erros.length > 5 ? el('p', {}, `E mais ${erros.length - 5} problemas.`) : null,
        el('p', {}, 'Nada foi alterado neste aparelho.')));
      return;
    }
    const noArquivo = contar(backup.dados);
    const aqui = Object.fromEntries(contar(atuais));
    areaDoArquivo.replaceChildren(el('div', { class: 'arquivo' },
      el('h3', {}, 'Arquivo conferido'),
      nota(`Backup feito em ${dataHora(backup.exportadoEm)}`),
      el('table', { class: 'conta' },
        el('thead', {}, el('tr', {}, el('th', {}, ''), el('th', {}, 'No arquivo'), el('th', {}, 'Aqui'))),
        el('tbody', {}, noArquivo.map(([t, n]) => el('tr', {}, el('th', { scope: 'row' }, nomeDaTabela(t)), el('td', {}, numero(n, 0)), el('td', {}, numero(aqui[t], 0)))))),
      temDados ? caixa('atencao', 'Os dados deste aparelho serão substituídos', el('p', {}, 'O que não estiver no arquivo se perde. Na dúvida, faça antes um backup dos dados atuais.')) : null,
      botaoSalvar('Restaurar este backup', async () => {
        const certo = !temDados || (await confirmar({
          titulo: 'Substituir tudo?',
          texto: [`Todos os dados deste aparelho serão trocados pelos do backup de ${dataHora(backup.exportadoEm)}.`, 'Não dá para desfazer.'],
          sim: 'Substituir tudo', perigo: true,
        }));
        if (!certo) return;
        await dados.substituirTudo(backup);
        avisar('Backup restaurado.');
        navegar('#/');
      }, temDados ? 'perigo' : 'principal')));
    areaDoArquivo.scrollIntoView({ block: 'start' });
  }

  const entrada = el('input', {
    type: 'file', id: 'arquivo-backup', accept: '.json,application/json',
    on: {
      change: async () => {
        const [arquivo] = entrada.files;
        entrada.value = '';
        if (arquivo) await lerArquivo(arquivo);
      },
    },
  });

  const enviarPrimeiro = ehCelularApple && podeEnviar(semArquivo);
  return {
    titulo: 'Backup',
    voltar: config.fazendaAtualId && fazenda ? '#/mais' : '#/comecar',
    corpo: [
      cartao(el('h2', {}, 'Guardar'),
        temDados ? nota(descreverUltimo(situacao), dias >= 7 ? 'observacao' : '') : nota('Ainda não há dados para guardar.'),
        temDados ? nota(enviarPrimeiro ? 'Na janela que abrir, escolha "Salvar em Arquivos" ou envie para você mesmo.' : 'O arquivo vai para a pasta de downloads. Depois envie uma cópia para outro lugar.') : null,
        temDados && podeEnviar(semArquivo) !== enviarPrimeiro ? botao('Enviar o arquivo por outro aplicativo', () => exportar(navegar, { enviar: true }), 'secundario') : null,
        nota('O arquivo contém os dados da fazenda. Não publique em lugar aberto.')),
      cartao(el('h2', {}, 'Restaurar'),
        nota('Escolha um arquivo de backup. Ele é conferido antes, e nada muda sem sua confirmação.'),
        el('label', { class: 'botao secundario', for: 'arquivo-backup' }, 'Escolher arquivo'), entrada, areaDoArquivo),
    ],
    acao: temDados ? botaoSalvar('Fazer backup agora', () => exportar(navegar, { enviar: enviarPrimeiro })) : null,
  };
}

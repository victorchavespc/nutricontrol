// Entrada, saída e novo peso do lote.

import { linhaDoTempo, situacaoDoLoteEm } from '../calculo.js';
import { MOTIVOS } from '../constantes.js';
import { dados } from '../dados.js';
import { dataHora, numero } from '../formatos.js';
import { avisar, botaoSalvar, campoDataHora, campoNumero, campoOpcoes, campoTexto, conferencia, el, nota } from '../ui.js';
import { blocoDeHistorico, botaoExcluir } from './comum.js';

export async function telaNovaMovimentacao(ctx) {
  return montarTela(ctx, null, ctx.params[0]);
}

export async function telaEditarMovimentacao(ctx) {
  const registro = await dados.obter('movimentacoes', ctx.params[0]);
  return registro && !registro.excluidoEm ? montarTela(ctx, registro, registro.loteId) : null;
}

const descrever = (s) => `${numero(s.animais, 0)} animais, ${s.pesoMedioKg === null ? 'peso médio não informado' : `peso médio de ${numero(s.pesoMedioKg)} kg`}`;

async function montarTela({ navegar }, registro, loteId) {
  const pacote = await dados.carregarLote(loteId);
  if (!pacote) return null;
  const { lote } = pacote;
  const outras = pacote.movimentacoes.filter((m) => m.id !== registro?.id);
  const voltar = `#/lote/${loteId}`;

  const atualizar = () => ajustarTela();
  const tipo = campoOpcoes({
    rotulo: 'O que aconteceu?',
    opcoes: [
      { valor: 'entrada', texto: 'Entraram animais' },
      { valor: 'saida', texto: 'Saíram animais' },
      { valor: 'peso', texto: 'Novo peso médio' },
    ],
    valor: registro?.tipo, aoMudar: atualizar,
  });
  const quantidade = campoNumero({ rotulo: 'Quantos animais', inteiro: true, valor: registro?.quantidade, aoMudar: atualizar });
  const peso = campoNumero({ rotulo: 'Peso médio do lote', unidade: 'kg', dica: 'De todos os animais que estão no lote depois da mudança. Se não souber, deixe em branco e o peso atual continua valendo.', valor: registro?.pesoMedioKg, aoMudar: atualizar });
  const quando = campoDataHora({ rotulo: 'Vale desde', automatico: !registro, valor: registro?.dataHora, aoMudar: atualizar });
  const observacao = campoTexto({ rotulo: 'Observação', opcional: true, linhas: 2, valor: registro?.observacao });
  const antes = nota('');
  const depois = el('p', { class: 'conversao', 'aria-live': 'polite' });

  const simulada = () => ({
    id: registro?.id ?? 'nova', criadoEm: registro?.criadoEm ?? new Date().toISOString(), loteId, excluidoEm: null,
    tipo: tipo.valor(), dataHora: quando.valor() ?? new Date().toISOString(),
    quantidade: tipo.valor() === 'peso' ? null : quantidade.valor() || 0, pesoMedioKg: peso.valor() || null,
  });
  function ajustarTela() {
    quantidade.mostrar(tipo.valor() && tipo.valor() !== 'peso');
    peso.mostrar(Boolean(tipo.valor()));
    const nova = simulada();
    const situacaoAntes = situacaoDoLoteEm(lote, outras, nova.dataHora);
    antes.textContent = situacaoAntes ? `Antes: ${descrever(situacaoAntes)}` : '';
    const situacaoDepois = tipo.valor() ? situacaoDoLoteEm(lote, [...outras, nova], nova.dataHora) : null;
    depois.textContent = situacaoDepois && situacaoDepois.animais >= 0 ? `Depois: ${descrever(situacaoDepois)}` : '';
  }

  const salvar = botaoSalvar(registro ? 'Salvar correção' : 'Salvar movimentação', async () => {
    const c = conferencia([tipo, quantidade, peso, quando]);
    c.exigir(tipo.valor(), tipo, 'Escolha uma das opções.');
    if (tipo.valor() === 'peso') c.numeroPositivo(peso, 'Informe o novo peso médio.');
    else if (tipo.valor()) {
      c.numeroPositivo(quantidade, 'Informe quantos animais.');
      if (c.numeroOpcional(peso)) c.exigir(peso.valor() !== 0, peso, 'O peso precisa ser maior que zero.');
    }
    if (c.exigir(quando.valor(), quando, 'Informe a data e a hora.')) {
      c.exigir(new Date(quando.valor()).getTime() <= Date.now() + 60000, quando, 'A data não pode estar no futuro.');
      c.exigir(quando.valor() >= lote.dataHora, quando, `O lote está cadastrado desde ${dataHora(lote.dataHora)}. Use uma data depois dela.`);
    }
    if (!c.passou()) return;
    const nova = simulada();
    const { erro } = linhaDoTempo(lote, [...outras, nova]);
    c.exigir(!erro, quantidade, erro ? MOTIVOS[erro] : '');
    if (!c.passou()) return;
    const valores = {
      loteId, tipo: nova.tipo, quantidade: nova.quantidade, pesoMedioKg: nova.pesoMedioKg,
      dataHora: nova.dataHora, observacao: observacao.valor(),
    };
    if (registro) await dados.atualizar('movimentacoes', registro.id, valores);
    else await dados.criar('movimentacoes', { ...valores, fazendaId: lote.fazendaId });
    avisar(registro ? 'Correção salva.' : 'Movimentação salva.');
    navegar(voltar);
  });

  ajustarTela();
  return {
    titulo: registro ? 'Corrigir movimentação' : 'Movimentação',
    voltar,
    corpo: [
      el('p', { class: 'cabeca-lote' }, el('strong', {}, lote.nome)), antes,
      tipo.no, quantidade.no, peso.no, depois, quando.no, observacao.no,
      registro ? el('div', { class: 'rodape-ficha' }, await blocoDeHistorico(registro),
        botaoExcluir({
          tabela: 'movimentacoes', registro, nome: 'esta movimentação', depois: () => navegar(voltar),
          impedimento: () => (linhaDoTempo(lote, outras).erro ? 'Sem ela, as saídas passariam da quantidade do lote. Corrija a outra movimentação antes.' : null),
        })) : null,
    ],
    acao: salvar,
  };
}

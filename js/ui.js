// Peças de tela. Todo texto entra como texto puro (nunca innerHTML), então
// nomes digitados pela pessoa não viram código.

import { dataHora, deCampoDataHora, lerDecimal, lerInteiro, numeroParaCampo, paraCampoDataHora } from './formatos.js';

let sequencia = 0;
const novoIdDeCampo = () => `campo-${++sequencia}`;

function preencher(no, props, filhos) {
  for (const [chave, valor] of Object.entries(props ?? {})) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (chave === 'on') for (const [evento, acao] of Object.entries(valor)) no.addEventListener(evento, acao);
    else if (chave === 'value') no.value = valor;
    else no.setAttribute(chave, valor === true ? '' : valor);
  }
  no.append(...filhos.flat(Infinity).filter((f) => f !== null && f !== undefined && f !== false));
  return no;
}

export const el = (tag, props, ...filhos) => preencher(document.createElement(tag), props, filhos);
export const svg = (tag, props, ...filhos) =>
  preencher(document.createElementNS('http://www.w3.org/2000/svg', tag), props, filhos);

export const botao = (texto, aoClicar, classe = '') =>
  el('button', { type: 'button', class: `botao ${classe}`, on: { click: aoClicar } }, texto);
export const linkBotao = (texto, href, classe = '', extra = {}) =>
  el('a', { href, class: `botao ${classe}`, ...extra }, texto);

export const cartao = (...filhos) => el('section', { class: 'cartao' }, ...filhos);
export const nota = (texto, classe = '') => el('p', { class: `nota ${classe}` }, texto);
export const caixa = (tipo, titulo, ...filhos) =>
  el('div', { class: `caixa caixa-${tipo}`, role: tipo === 'erro' ? 'alert' : null },
    titulo ? el('strong', {}, titulo) : null, ...filhos);

/* ---------- Mensagens ---------- */

let relogioDoAviso = null;
export function avisar(texto) {
  const area = document.getElementById('aviso');
  area.textContent = texto;
  area.classList.add('visivel');
  clearTimeout(relogioDoAviso);
  relogioDoAviso = setTimeout(() => area.classList.remove('visivel'), 3500);
}

/** Pergunta com dois botões. Fechar sem escolher vale como "não". */
export function confirmar({ titulo, texto, sim, nao = 'Cancelar', perigo = false, preferirNao = false }) {
  return new Promise((resolver) => {
    const responder = (resposta) => () => {
      dialogo.dataset.resposta = resposta;
      dialogo.close();
    };
    const dialogo = el('dialog', { class: 'dialogo' },
      el('h2', {}, titulo),
      [texto].flat().map((t) => el('p', {}, t)),
      el('div', { class: 'dialogo-botoes' }, preferirNao
        ? [botao(nao, responder('nao'), 'principal'), botao(sim, responder('sim'), 'secundario')]
        : [botao(sim, responder('sim'), perigo ? 'perigo' : 'principal'), botao(nao, responder('nao'), 'secundario')]));
    dialogo.addEventListener('close', () => {
      dialogo.remove();
      resolver(dialogo.dataset.resposta === 'sim');
    });
    document.body.append(dialogo);
    dialogo.showModal();
  });
}

/* ---------- Campos ---------- */

function moldura({ rotulo, dica, opcional, grupo = false }, conteudo, idControle) {
  const erro = el('p', { class: 'erro-campo', id: `${idControle}-erro`, role: 'alert', hidden: true });
  const textoRotulo = [rotulo, opcional ? el('span', { class: 'opcional' }, ' (opcional)') : null];
  const no = grupo
    ? el('fieldset', { class: 'campo', id: idControle }, el('legend', {}, textoRotulo))
    : el('div', { class: 'campo' }, el('label', { for: idControle }, textoRotulo));
  if (dica) no.append(el('p', { class: 'dica' }, dica));
  no.append(conteudo, erro);
  return {
    no,
    erro(mensagem) {
      erro.textContent = mensagem ?? '';
      erro.hidden = !mensagem;
      no.classList.toggle('com-erro', Boolean(mensagem));
    },
    mostrar(visivel) {
      no.hidden = !visivel;
    },
  };
}

function campoDeEntrada(opcoes, entrada) {
  const id = novoIdDeCampo();
  entrada.id = id;
  entrada.setAttribute('aria-describedby', `${id}-erro`);
  const peca = moldura(opcoes, opcoes.unidade ? el('div', { class: 'com-unidade' }, entrada, el('span', {}, opcoes.unidade)) : entrada, id);
  entrada.addEventListener('input', () => {
    peca.erro(null);
    opcoes.aoMudar?.();
  });
  return { ...peca, entrada, focar: () => entrada.focus() };
}

export function campoTexto(opcoes) {
  const entrada = opcoes.linhas
    ? el('textarea', { rows: opcoes.linhas, maxlength: 500, value: opcoes.valor ?? '' })
    : el('input', { type: 'text', maxlength: 80, autocomplete: opcoes.autocomplete ?? 'off', value: opcoes.valor ?? '' });
  return { ...campoDeEntrada(opcoes, entrada), valor: () => entrada.value.trim() };
}

/** valor(): número, null se vazio ou NaN se não der para entender. */
export function campoNumero(opcoes) {
  const entrada = el('input', {
    type: 'text',
    inputmode: opcoes.inteiro ? 'numeric' : 'decimal',
    autocomplete: 'off',
    maxlength: 12,
    value: numeroParaCampo(opcoes.valor),
  });
  return {
    ...campoDeEntrada(opcoes, entrada),
    valor: () => (opcoes.inteiro ? lerInteiro(entrada.value) : lerDecimal(entrada.value)),
    definir: (v) => (entrada.value = numeroParaCampo(v)),
  };
}

export function campoSelecao(opcoes) {
  const entrada = el('select', {},
    opcoes.vazio ? el('option', { value: '' }, opcoes.vazio) : null,
    opcoes.opcoes.map((o) => el('option', { value: o.valor }, o.texto)));
  entrada.value = opcoes.valor ?? '';
  return {
    ...campoDeEntrada(opcoes, entrada),
    valor: () => entrada.value || null,
    definir: (v) => (entrada.value = v ?? ''),
  };
}

/** Botões grandes de escolha única. */
export function campoOpcoes(opcoes) {
  const id = novoIdDeCampo();
  const caixas = opcoes.opcoes.map((o) =>
    el('input', { type: 'radio', name: id, value: o.valor, checked: o.valor === opcoes.valor }));
  const lista = el('div', { class: `opcoes ${opcoes.colunas ? `colunas-${opcoes.colunas}` : ''}` },
    opcoes.opcoes.map((o, i) =>
      el('label', { class: 'opcao' }, caixas[i], el('span', {}, o.texto, o.dica ? el('small', {}, o.dica) : null))));
  const peca = moldura({ ...opcoes, grupo: true }, lista, id);
  lista.addEventListener('change', () => {
    peca.erro(null);
    opcoes.aoMudar?.();
  });
  return {
    ...peca,
    valor: () => caixas.find((c) => c.checked)?.value ?? null,
    definir: (v) => caixas.forEach((c) => (c.checked = c.value === v)),
    focar: () => (caixas.find((c) => c.checked) ?? caixas[0]).focus(),
  };
}

export function campoMarcacoes(opcoes) {
  const id = novoIdDeCampo();
  const caixas = opcoes.opcoes.map((o) =>
    el('input', { type: 'checkbox', value: o, checked: (opcoes.valor ?? []).includes(o) }));
  const lista = el('div', { class: 'opcoes colunas-2' },
    caixas.map((c) => el('label', { class: 'opcao' }, c, el('span', {}, c.value))));
  return {
    ...moldura({ ...opcoes, grupo: true }, lista, id),
    valor: () => caixas.filter((c) => c.checked).map((c) => c.value),
    focar: () => caixas[0].focus(),
  };
}

/**
 * Data e hora. Com `automatico`, usa o momento em que a pessoa salvar, até que
 * ela toque em "Mudar".
 */
export function campoDataHora(opcoes) {
  const entrada = el('input', { type: 'datetime-local', value: paraCampoDataHora(opcoes.valor ?? new Date().toISOString()) });
  const textoInicial = entrada.value;
  const peca = campoDeEntrada(opcoes, entrada);
  let automatico = Boolean(opcoes.automatico);
  if (automatico) {
    const linha = el('div', { class: 'agora' },
      el('span', {}, el('strong', {}, 'Agora'), ` (${dataHora(new Date().toISOString())})`),
      botao('Mudar', () => {
        automatico = false;
        linha.remove();
        entrada.hidden = false;
        entrada.focus();
      }, 'secundario pequeno'));
    entrada.hidden = true;
    entrada.after(linha);
  }
  return {
    ...peca,
    valor() {
      if (automatico) return new Date().toISOString();
      // O campo só mostra até os minutos: sem mudança, devolve o horário exato que já existia.
      if (opcoes.valor && entrada.value === textoInicial) return opcoes.valor;
      return deCampoDataHora(entrada.value);
    },
  };
}

/* ---------- Formulário ---------- */

/** Junta os erros, mostra cada um no seu campo e leva a pessoa até o primeiro. */
export function conferencia(campos) {
  campos.forEach((c) => c.erro(null));
  const comErro = new Set();
  return {
    exigir(certo, campo, mensagem) {
      if (certo) return true;
      if (!comErro.has(campo)) campo.erro(mensagem); // o primeiro erro do campo é o que vale
      comErro.add(campo);
      return false;
    },
    numeroPositivo(campo, mensagem = 'Informe um número maior que zero.') {
      const v = campo.valor();
      return this.exigir(!Number.isNaN(v), campo, 'Número não reconhecido. Use vírgula, como 4,5.') &&
        this.exigir(v !== null && v > 0, campo, mensagem);
    },
    numeroOpcional(campo) {
      return this.exigir(!Number.isNaN(campo.valor()), campo, 'Número não reconhecido. Use vírgula, como 4,5.');
    },
    passou() {
      const primeiro = campos.find((c) => comErro.has(c));
      if (!primeiro) return true;
      primeiro.no.scrollIntoView({ block: 'center' });
      primeiro.focar?.();
      return false;
    },
  };
}

/** Botão principal que não deixa tocar duas vezes enquanto grava. */
export function botaoSalvar(texto, salvar, classe = 'principal') {
  const b = botao(texto, async () => {
    if (b.disabled) return;
    b.disabled = true;
    try {
      await salvar();
    } catch (erro) {
      console.error(erro);
      avisar(`Não foi possível salvar. ${erro.message ?? ''}`);
    } finally {
      b.disabled = false;
    }
  }, classe);
  return b;
}

/** Lista que mostra um pedaço e abre o resto com um toque. */
export function listaCurta(itens, { limite = 10, classe = 'lista' } = {}) {
  const lista = el('ul', { class: classe }, itens.slice(0, limite).map((i) => el('li', {}, i)));
  if (itens.length <= limite) return lista;
  const mais = botao(`Mostrar mais ${itens.length - limite}`, () => {
    lista.append(...itens.slice(limite).map((i) => el('li', {}, i)));
    mais.remove();
  }, 'secundario');
  return el('div', {}, lista, mais);
}

// Fazendas, pastos, lotes e produtos.

import { faixaMaisRecente, mudarFaixa } from '../calculo.js';
import { CATEGORIAS } from '../constantes.js';
import { dados } from '../dados.js';
import { dataHora } from '../formatos.js';
import { descreverFaixa } from '../resumo.js';
import {
  avisar, botaoSalvar, caixa, campoDataHora, campoMarcacoes, campoNumero, campoOpcoes, campoSelecao, campoTexto,
  conferencia, el, linkBotao, nota,
} from '../ui.js';
import { blocoDeHistorico, botaoExcluir } from './comum.js';

const TIPOS = {
  fazendas: { plural: 'Fazendas', novo: 'Nova fazenda', um: 'esta fazenda' },
  pastos: { plural: 'Pastos', novo: 'Novo pasto', um: 'este pasto' },
  lotes: { plural: 'Lotes', novo: 'Novo lote', um: 'este lote' },
  produtos: { plural: 'Produtos', novo: 'Novo produto', um: 'este produto' },
};

const listarTipo = (tipo, fazenda) => dados.listar(tipo, tipo === 'fazendas' ? {} : { fazendaId: fazenda.id });

export async function telaCadastros({ fazenda }) {
  const listas = await Promise.all(Object.keys(TIPOS).map((t) => listarTipo(t, fazenda)));
  return {
    titulo: 'Cadastros',
    aba: 'cadastros',
    corpo: Object.entries(TIPOS).map(([tipo, t], i) =>
      el('a', { class: 'botao escolha', href: `#/cadastros/${tipo}` }, t.plural,
        el('small', {}, listas[i].length === 1 ? '1 cadastrado' : `${listas[i].length} cadastrados`))),
  };
}

export async function telaLista({ fazenda, params: [tipo] }) {
  const registros = await listarTipo(tipo, fazenda);
  registros.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
  const detalhe = {
    fazendas: (r) => (r.id === fazenda.id ? 'Em uso agora' : ''),
    pastos: () => '',
    lotes: (r) => r.categoria ?? '',
    produtos: (r) => `Meta: ${descreverFaixa(faixaMaisRecente(r))}`,
  }[tipo];
  return {
    titulo: TIPOS[tipo].plural,
    voltar: '#/cadastros',
    corpo: registros.length
      ? registros.map((r) => el('a', { class: 'botao escolha', href: `#/cadastros/${tipo}/${r.id}` }, r.nome, el('small', {}, detalhe(r))))
      : [nota('Nenhum cadastro ainda.')],
    acao: linkBotao(TIPOS[tipo].novo, `#/cadastros/${tipo}/novo`, 'principal'),
  };
}

export async function telaFicha(ctx) {
  const [tipo, id] = ctx.params;
  const registro = id === 'novo' ? null : await dados.obter(tipo, id);
  if (id !== 'novo' && (!registro || registro.excluidoEm)) return null;
  const ficha = await { fazendas: fichaSimples, pastos: fichaSimples, lotes: fichaDoLote, produtos: fichaDoProduto }[tipo](ctx, registro);
  const voltar = `#/cadastros/${tipo}`;
  return {
    titulo: registro ? registro.nome : TIPOS[tipo].novo,
    voltar,
    corpo: [
      ficha.corpo,
      registro ? el('div', { class: 'rodape-ficha' }, await blocoDeHistorico(registro),
        botaoExcluir({ tabela: tipo, registro, nome: TIPOS[tipo].um, impedimento: ficha.impedimento, depois: () => ctx.navegar(voltar) })) : null,
    ],
    acao: botaoSalvar('Salvar', async () => {
      const valores = await ficha.ler();
      if (!valores) return;
      if (registro) await dados.atualizar(tipo, registro.id, valores);
      else {
        const novo = await dados.criar(tipo, { ...valores, fazendaId: ctx.fazenda.id });
        if (tipo === 'fazendas') await dados.salvarConfig({ fazendaAtualId: novo.id });
      }
      avisar('Salvo.');
      ctx.navegar(registro ? voltar : { fazendas: '#/', pastos: voltar, lotes: '#/', produtos: '#/' }[tipo]);
    }),
  };
}

function fichaSimples(ctx, registro) {
  const [tipo] = ctx.params;
  const nome = campoTexto({ rotulo: 'Nome', valor: registro?.nome });
  return {
    corpo: [nome.no],
    async ler() {
      const c = conferencia([nome]);
      c.exigir(nome.valor(), nome, 'Escreva o nome.');
      return c.passou() ? { nome: nome.valor() } : null;
    },
    async impedimento() {
      const lotes = await dados.listar('lotes');
      if (tipo === 'fazendas') {
        if (lotes.some((l) => l.fazendaId === registro.id)) return 'Esta fazenda tem lotes. Exclua os lotes antes.';
        return null;
      }
      return lotes.some((l) => l.pastoId === registro.id) ? 'Há lote neste pasto. Mude o lote de pasto antes.' : null;
    },
  };
}

async function fichaDoLote({ fazenda }, registro) {
  const pastos = await dados.listar('pastos', { fazendaId: fazenda.id });
  const pacote = registro ? await dados.carregarLote(registro.id) : null;
  const comecoDoDia = new Date();
  comecoDoDia.setHours(0, 0, 0, 0);

  const nome = campoTexto({ rotulo: 'Nome do lote', valor: registro?.nome });
  const categoria = campoSelecao({ rotulo: 'Categoria', vazio: 'Escolha', opcoes: CATEGORIAS.map((c) => ({ valor: c, texto: c })), valor: registro?.categoria });
  const pasto = campoSelecao({ rotulo: 'Pasto', opcional: true, vazio: 'Nenhum', opcoes: pastos.map((p) => ({ valor: p.id, texto: p.nome })), valor: registro?.pastoId });
  const animais = campoNumero({ rotulo: registro ? 'Quantidade inicial de animais' : 'Quantidade de animais', inteiro: true, valor: registro?.animais });
  const peso = campoNumero({ rotulo: registro ? 'Peso médio inicial' : 'Peso médio', unidade: 'kg', opcional: true, dica: 'Sem o peso, só dá para calcular por cabeça.', valor: registro?.pesoMedioKg });
  const desde = campoDataHora({ rotulo: 'Esses números valem desde', dica: 'Lançamentos anteriores a esta data não entram na conta.', valor: registro?.dataHora ?? comecoDoDia.toISOString() });
  const campos = [nome, categoria, pasto, animais, peso, desde];
  return {
    corpo: [
      registro ? caixa('info', 'Entrou ou saiu animal? Pesou de novo?',
        el('p', {}, 'Use a movimentação. Mude os números abaixo só para corrigir um erro no início do lote.'),
        linkBotao('Movimentação do lote', `#/lote/${registro.id}/movimentar`, 'secundario')) : null,
      campos.map((c) => c.no),
    ],
    async ler() {
      const c = conferencia(campos);
      c.exigir(nome.valor(), nome, 'Escreva o nome do lote.');
      c.exigir(categoria.valor(), categoria, 'Escolha a categoria.');
      c.numeroPositivo(animais, 'Informe quantos animais há no lote.');
      if (c.numeroOpcional(peso)) c.exigir(peso.valor() !== 0, peso, 'O peso precisa ser maior que zero.');
      if (c.exigir(desde.valor(), desde, 'Informe a data e a hora.')) {
        c.exigir(new Date(desde.valor()) <= new Date(), desde, 'A data não pode estar no futuro.');
        const primeira = pacote?.movimentacoes.map((m) => m.dataHora).sort()[0];
        c.exigir(!primeira || desde.valor() <= primeira, desde, primeira ? `Há movimentação em ${dataHora(primeira)}. Use uma data anterior a ela.` : '');
      }
      if (!c.passou()) return null;
      return {
        nome: nome.valor(), categoria: categoria.valor(), pastoId: pasto.valor(),
        animais: animais.valor(), pesoMedioKg: peso.valor(), dataHora: desde.valor(),
      };
    },
  };
}

async function fichaDoProduto(_ctx, registro) {
  const atual = faixaMaisRecente(registro);
  const nome = campoTexto({ rotulo: 'Nome do produto', valor: registro?.nome });
  const saco = campoNumero({ rotulo: 'Peso do saco', unidade: 'kg', opcional: true, dica: 'Necessário para lançar em sacos.', valor: registro?.pesoSacoKg });
  const categorias = campoMarcacoes({ rotulo: 'Categorias indicadas', opcional: true, opcoes: CATEGORIAS, valor: registro?.categorias });

  const conferirMudanca = () => pergunta.mostrar(Boolean(atual) && mudouFaixa());
  const unidade = campoOpcoes({
    rotulo: 'Unidade da meta',
    opcoes: [
      { valor: 'g_cab_dia', texto: 'g/cabeça/dia', dica: 'gramas por animal' },
      { valor: 'g_100kg_dia', texto: 'g/100 kg PV/dia', dica: 'gramas a cada 100 kg de peso vivo' },
      { valor: 'pct_pv_dia', texto: '% PV/dia', dica: 'porcentagem do peso vivo' },
    ],
    valor: atual?.unidade ?? 'g_cab_dia',
    aoMudar: () => conferirMudanca(),
  });
  const deFaixa = (rotulo, chave) => campoNumero({ rotulo, opcional: true, valor: atual?.[chave], aoMudar: () => conferirMudanca() });
  const minimo = deFaixa('Mínimo', 'minimo');
  const meta = deFaixa('Meta', 'meta');
  const maximo = deFaixa('Máximo', 'maximo');
  const lerFaixa = () => ({ unidade: unidade.valor(), minimo: minimo.valor(), meta: meta.valor(), maximo: maximo.valor() });
  const mudouFaixa = () => Object.entries(lerFaixa()).some(([c, v]) => !Object.is(v, atual?.[c] ?? null));

  const desde = campoDataHora({ rotulo: 'A nova meta vale desde', valor: new Date().toISOString() });
  desde.mostrar(false);
  const modo = campoOpcoes({
    rotulo: 'Você mudou a meta. O que aconteceu?',
    opcoes: [
      { valor: 'nova', texto: 'É uma meta nova', dica: 'O passado continua com a meta antiga' },
      { valor: 'correcao', texto: 'A meta estava errada', dica: 'Corrige também os períodos já calculados' },
    ],
    aoMudar: () => desde.mostrar(modo.valor() === 'nova'),
  });
  const pergunta = { no: el('div', { class: 'destaque', hidden: true }, modo.no, desde.no), mostrar: (v) => (pergunta.no.hidden = !v) };

  const ureia = campoOpcoes({
    rotulo: 'Contém ureia?', colunas: 2,
    opcoes: [{ valor: 'sim', texto: 'Sim' }, { valor: 'nao', texto: 'Não' }],
    valor: registro ? (registro.contemUreia ? 'sim' : 'nao') : null,
  });
  const aviso = campoTexto({ rotulo: 'Texto de aviso', opcional: true, linhas: 3, dica: 'Aparece na hora de lançar. Copie do rótulo ou da orientação do responsável técnico.', valor: registro?.textoAviso });

  const anteriores = registro?.faixas?.slice(0, -1) ?? [];
  const campos = [nome, saco, categorias, unidade, minimo, meta, maximo, modo, desde, ureia, aviso];
  return {
    corpo: [
      nome.no, saco.no, categorias.no,
      el('h2', {}, 'Meta de consumo'),
      nota('Use os valores do rótulo ou do responsável técnico. O aplicativo não sugere números.'),
      unidade.no,
      el('div', { class: 'tres-colunas' }, minimo.no, meta.no, maximo.no),
      pergunta.no,
      anteriores.length ? el('details', { class: 'dobra' }, el('summary', {}, 'Metas anteriores'),
        el('ul', {}, [...anteriores].reverse().map((f) => el('li', {}, `${f.vigenteDesde ? `Desde ${dataHora(f.vigenteDesde)}` : 'Desde o início'}: ${descreverFaixa(f)}`)))) : null,
      atual?.vigenteDesde ? nota(`A meta atual vale desde ${dataHora(atual.vigenteDesde)}.`) : null,
      el('h2', {}, 'Avisos'),
      ureia.no, aviso.no,
    ],
    async ler() {
      const c = conferencia(campos);
      c.exigir(nome.valor(), nome, 'Escreva o nome do produto.');
      if (c.numeroOpcional(saco)) c.exigir(saco.valor() !== 0, saco, 'O peso precisa ser maior que zero.');
      const f = lerFaixa();
      const lidos = [minimo, meta, maximo].map((campo) => c.numeroOpcional(campo)).every(Boolean);
      if (lidos) {
        c.exigir(f.meta !== 0, meta, 'A meta precisa ser maior que zero.');
        c.exigir(f.minimo === null || f.meta === null || f.minimo <= f.meta, minimo, 'O mínimo passou da meta.');
        c.exigir(f.maximo === null || f.meta === null || f.maximo >= f.meta, maximo, 'O máximo está abaixo da meta.');
        c.exigir(f.maximo === null || f.minimo === null || f.maximo >= f.minimo, maximo, 'O máximo está abaixo do mínimo.');
      }
      const mudou = Boolean(atual) && mudouFaixa();
      if (mudou && c.exigir(modo.valor(), modo, 'Escolha uma das opções.') && modo.valor() === 'nova') {
        if (c.exigir(desde.valor(), desde, 'Informe a data e a hora.')) {
          c.exigir(!atual.vigenteDesde || desde.valor() > atual.vigenteDesde, desde, atual.vigenteDesde ? `A meta atual começou em ${dataHora(atual.vigenteDesde)}. Use uma data depois dela.` : '');
        }
      }
      c.exigir(ureia.valor(), ureia, 'Escolha sim ou não.');
      if (!c.passou()) return null;

      const temAlgo = f.minimo !== null || f.meta !== null || f.maximo !== null;
      let faixas = registro?.faixas ?? [];
      if (!atual) faixas = temAlgo ? mudarFaixa([], f) : [];
      else if (mudou) faixas = mudarFaixa(faixas, f, modo.valor(), desde.valor());
      return {
        nome: nome.valor(), pesoSacoKg: saco.valor(), categorias: categorias.valor(), faixas,
        contemUreia: ureia.valor() === 'sim', textoAviso: aviso.valor(),
      };
    },
  };
}

// ÚNICO módulo que lê e grava dados. As telas só conhecem as funções do objeto
// `dados`, no fim do arquivo. Para sincronizar com um servidor no futuro, mexa
// aqui: todo registro já sai com situacaoSync = "local", e cada edição ou
// exclusão deixa uma linha em "alteracoes" com os valores anteriores.

import { TABELAS } from './backup.js';
import { criarExemplo, RESPONSAVEL_EXEMPLO } from './exemplo.js';

const BANCO = 'nutricontrol';
const VERSAO_BANCO = 1;
const CONFIG = 'config';

/* ---------- IndexedDB ---------- */

function adaptadorIndexedDB() {
  let conexao = null;

  function abrir() {
    conexao ??= new Promise((resolver, rejeitar) => {
      const pedido = indexedDB.open(BANCO, VERSAO_BANCO);
      pedido.onupgradeneeded = () => {
        const banco = pedido.result;
        for (const tabela of TABELAS) {
          if (!banco.objectStoreNames.contains(tabela)) banco.createObjectStore(tabela, { keyPath: 'id' });
        }
        if (!banco.objectStoreNames.contains(CONFIG)) banco.createObjectStore(CONFIG, { keyPath: 'id' });
      };
      pedido.onsuccess = () => {
        const banco = pedido.result;
        const soltar = () => (conexao = null);
        banco.onclose = soltar;
        banco.onversionchange = () => {
          banco.close();
          soltar();
        };
        resolver(banco);
      };
      pedido.onerror = () => rejeitar(pedido.error);
      pedido.onblocked = () => rejeitar(new Error('Feche as outras janelas do NutriControl e tente de novo.'));
    }).catch((erro) => {
      conexao = null;
      throw erro;
    });
    return conexao;
  }

  async function transacao(tabelas, modo, trabalho) {
    let banco = await abrir();
    let tx;
    try {
      tx = banco.transaction(tabelas, modo, { durability: 'strict' });
    } catch {
      // O iPhone pode derrubar a conexão com o aplicativo em segundo plano.
      conexao = null;
      banco = await abrir();
      tx = banco.transaction(tabelas, modo, { durability: 'strict' });
    }
    return new Promise((resolver, rejeitar) => {
      const pedido = trabalho(tx);
      tx.oncomplete = () => resolver(pedido?.result);
      tx.onerror = () => rejeitar(tx.error);
      tx.onabort = () => rejeitar(tx.error ?? new Error('A gravação foi cancelada.'));
    });
  }

  return {
    lerTodos: (tabela) => transacao([tabela], 'readonly', (tx) => tx.objectStore(tabela).getAll()),
    lerUm: (tabela, id) => transacao([tabela], 'readonly', (tx) => tx.objectStore(tabela).get(id)),
    /** Grava tudo ou nada: [{ tabela, limpar }, { tabela, gravar }, { tabela, apagar }]. */
    gravar: (operacoes) =>
      transacao([...new Set(operacoes.map((o) => o.tabela))], 'readwrite', (tx) => {
        for (const o of operacoes) {
          const loja = tx.objectStore(o.tabela);
          if (o.limpar) loja.clear();
          else if (o.apagar) loja.delete(o.apagar);
          else loja.put(o.gravar);
        }
      }),
  };
}

/* ---------- Regras de gravação ---------- */

function gerarUuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const iguais = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export function criarRepositorio(adaptador, { agora = () => new Date().toISOString(), novoId = gerarUuid } = {}) {
  const lerConfig = async () =>
    (await adaptador.lerUm(CONFIG, 'principal')) ?? {
      id: 'principal',
      responsavel: null,
      fazendaAtualId: null,
      ultimoBackupEm: null,
    };

  async function salvarConfig(mudancas) {
    const config = { ...(await lerConfig()), ...mudancas, id: 'principal' };
    await adaptador.gravar([{ tabela: CONFIG, gravar: config }]);
    return config;
  }

  function conferirTabela(tabela) {
    if (!TABELAS.includes(tabela) || tabela === 'alteracoes') throw new Error(`Tabela desconhecida: ${tabela}`);
  }

  async function listar(tabela, { fazendaId = null, comExcluidos = false } = {}) {
    const todos = await adaptador.lerTodos(tabela);
    return todos.filter((r) => (!fazendaId || r.fazendaId === fazendaId) && (comExcluidos || !r.excluidoEm));
  }

  const obter = async (tabela, id) => (await adaptador.lerUm(tabela, id)) ?? null;

  async function criar(tabela, valores) {
    conferirTabela(tabela);
    const momento = agora();
    const id = novoId();
    const responsavel = valores.responsavel || (await lerConfig()).responsavel;
    if (!responsavel) throw new Error('Informe o responsável antes de gravar.');
    const fazendaId = tabela === 'fazendas' ? id : valores.fazendaId;
    const fazenda = tabela === 'fazendas' ? null : await obter('fazendas', fazendaId ?? '');
    if (tabela !== 'fazendas' && !fazenda) throw new Error('Registro sem fazenda.');
    const registro = {
      dataHora: momento,
      ...valores,
      id,
      fazendaId,
      responsavel,
      criadoEm: momento,
      atualizadoEm: momento,
      excluidoEm: null,
      situacaoSync: 'local',
      // Tudo o que nasce na fazenda de demonstração é exemplo também.
      exemplo: fazenda?.exemplo ?? false,
    };
    await adaptador.gravar([{ tabela, gravar: registro }]);
    return registro;
  }

  async function mudar(tabela, id, mudancas, acao) {
    conferirTabela(tabela);
    const anterior = await obter(tabela, id);
    if (!anterior || anterior.excluidoEm) throw new Error('Registro não encontrado.');
    const campos = Object.keys(mudancas).filter((c) => !iguais(mudancas[c], anterior[c]));
    if (!campos.length) return anterior;
    const momento = agora();
    const { responsavel } = await lerConfig();
    const { fazendaId, criadoEm, exemplo } = anterior; // nunca mudam em uma edição
    const novo = { ...anterior, ...mudancas, id, fazendaId, criadoEm, exemplo, atualizadoEm: momento, situacaoSync: 'local' };
    const alteracao = {
      id: novoId(),
      fazendaId: anterior.fazendaId,
      dataHora: momento,
      criadoEm: momento,
      atualizadoEm: momento,
      responsavel: responsavel || anterior.responsavel,
      excluidoEm: null,
      situacaoSync: 'local',
      exemplo: anterior.exemplo,
      tabela,
      registroId: id,
      acao,
      anterior,
    };
    await adaptador.gravar([
      { tabela: 'alteracoes', gravar: alteracao },
      { tabela, gravar: novo },
    ]);
    return novo;
  }

  const atualizar = (tabela, id, mudancas) => mudar(tabela, id, mudancas, 'edicao');
  /** Só marca como excluído: o registro continua guardado e vai no backup. */
  const excluir = (tabela, id) => mudar(tabela, id, { excluidoEm: agora() }, 'exclusao');

  /** Do mais recente para o mais antigo. */
  async function alteracoesDe(registroId) {
    const todas = await adaptador.lerTodos('alteracoes');
    return todas
      .filter((a) => a.registroId === registroId)
      .sort((a, b) => b.dataHora.localeCompare(a.dataHora));
  }

  /** Tudo o que o painel de um lote precisa. Produtos excluídos vêm junto, para o histórico. */
  async function carregarLote(loteId) {
    const lote = await obter('lotes', loteId);
    if (!lote || lote.excluidoEm) return null;
    const [movimentacoes, lancamentos, produtos, pasto] = await Promise.all([
      listar('movimentacoes', { fazendaId: lote.fazendaId }),
      listar('lancamentos', { fazendaId: lote.fazendaId, comExcluidos: true }),
      listar('produtos', { fazendaId: lote.fazendaId, comExcluidos: true }),
      lote.pastoId ? obter('pastos', lote.pastoId) : null,
    ]);
    const doLote = (r) => r.loteId === loteId;
    return {
      lote,
      pasto,
      produtos,
      movimentacoes: movimentacoes.filter(doLote),
      lancamentos: lancamentos.filter((l) => doLote(l) && !l.excluidoEm),
      lancamentosExcluidos: lancamentos.filter((l) => doLote(l) && l.excluidoEm),
    };
  }

  /* ---------- Backup ---------- */

  /** Cópia fiel de tudo, inclusive excluídos e histórico de alterações. */
  async function exportarTudo() {
    const listas = await Promise.all(TABELAS.map((t) => adaptador.lerTodos(t)));
    return { dados: Object.fromEntries(TABELAS.map((t, i) => [t, listas[i]])), config: await lerConfig() };
  }

  /** Recebe um backup já validado e troca todo o conteúdo em uma única transação. */
  async function substituirTudo(backup) {
    const operacoes = [];
    for (const tabela of TABELAS) {
      operacoes.push({ tabela, limpar: true });
      for (const registro of backup.dados[tabela]) operacoes.push({ tabela, gravar: registro });
    }
    const config = {
      id: 'principal',
      responsavel: backup.config?.responsavel ?? null,
      fazendaAtualId: backup.config?.fazendaAtualId ?? null,
      ultimoBackupEm: backup.exportadoEm,
    };
    operacoes.push({ tabela: CONFIG, gravar: config });
    await adaptador.gravar(operacoes);
    return config;
  }

  const registrarBackup = (momento) => salvarConfig({ ultimoBackupEm: momento });

  async function situacaoDoBackup() {
    const listas = await Promise.all(TABELAS.map((t) => adaptador.lerTodos(t)));
    const datas = listas.flat().filter((r) => !r.exemplo).map((r) => r.criadoEm).sort();
    return {
      ultimoBackupEm: (await lerConfig()).ultimoBackupEm,
      primeiroRegistroEm: datas[0] ?? null,
      agora: agora(),
    };
  }

  /* ---------- Demonstração ---------- */

  async function carregarExemplo() {
    if ((await listar('fazendas')).some((f) => f.exemplo)) throw new Error('A demonstração já está carregada.');
    const { fazenda, registros } = criarExemplo({ agora: agora(), novoId });
    const config = await lerConfig();
    await adaptador.gravar([
      ...registros.map(({ tabela, registro }) => ({ tabela, gravar: registro })),
      {
        tabela: CONFIG,
        gravar: { ...config, fazendaAtualId: fazenda.id, responsavel: config.responsavel || RESPONSAVEL_EXEMPLO },
      },
    ]);
    return fazenda;
  }

  /** Única exclusão definitiva do aplicativo: some com tudo o que é exemplo e nada mais. */
  async function apagarExemplo() {
    const listas = await Promise.all(TABELAS.map((t) => adaptador.lerTodos(t)));
    const operacoes = TABELAS.flatMap((tabela, i) =>
      listas[i].filter((r) => r.exemplo).map((r) => ({ tabela, apagar: r.id })),
    );
    const config = await lerConfig();
    const real = listas[0].find((f) => !f.exemplo && !f.excluidoEm);
    const atualContinua = listas[0].some((f) => f.id === config.fazendaAtualId && !f.exemplo && !f.excluidoEm);
    operacoes.push({
      tabela: CONFIG,
      gravar: {
        ...config,
        fazendaAtualId: atualContinua ? config.fazendaAtualId : (real?.id ?? null),
        responsavel: config.responsavel === RESPONSAVEL_EXEMPLO ? null : config.responsavel,
      },
    });
    await adaptador.gravar(operacoes);
    return operacoes.length - 1;
  }

  return {
    lerConfig,
    salvarConfig,
    listar,
    obter,
    criar,
    atualizar,
    excluir,
    alteracoesDe,
    carregarLote,
    exportarTudo,
    substituirTudo,
    registrarBackup,
    situacaoDoBackup,
    carregarExemplo,
    apagarExemplo,
  };
}

/** Pede ao navegador para não apagar os dados quando faltar espaço. */
export async function protegerArmazenamento() {
  try {
    if (!navigator.storage?.persist) return false;
    return (await navigator.storage.persisted?.()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
}

export const dados = criarRepositorio(adaptadorIndexedDB());

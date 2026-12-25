// Formato do arquivo de backup: montagem, validação e lembrete. Funções puras.
// Quem lê e grava no aparelho é js/dados.js.

export const FORMATO = 'nutricontrol-backup';
export const VERSAO_FORMATO = 1;
export const DIAS_PARA_LEMBRAR = 7;

export const TABELAS = [
  'fazendas',
  'pastos',
  'lotes',
  'produtos',
  'movimentacoes',
  'lancamentos',
  'alteracoes',
];

const NOMES = {
  fazendas: 'fazendas',
  pastos: 'pastos',
  lotes: 'lotes',
  produtos: 'produtos',
  movimentacoes: 'movimentações',
  lancamentos: 'lançamentos',
  alteracoes: 'histórico de alterações',
};
export const nomeDaTabela = (tabela) => NOMES[tabela];

export function montarBackup({ dados, config }, { agora, versaoApp }) {
  const contagem = Object.fromEntries(TABELAS.map((t) => [t, dados[t].length]));
  return {
    formato: FORMATO,
    versaoFormato: VERSAO_FORMATO,
    versaoApp,
    exportadoEm: agora,
    contagem,
    config: {
      responsavel: config.responsavel ?? null,
      fazendaAtualId: config.fazendaAtualId ?? null,
    },
    dados,
  };
}

export function nomeDoArquivo(agora) {
  const d = new Date(agora);
  const p = (n) => String(n).padStart(2, '0');
  const dia = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  return `nutricontrol-backup-${dia}-${p(d.getHours())}${p(d.getMinutes())}.json`;
}

/* ---------- Validação ---------- */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ehObjeto = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const ehTexto = (v) => typeof v === 'string' && v.trim() !== '';
const ehData = (v) => typeof v === 'string' && !Number.isNaN(new Date(v).getTime());
const ehPositivoOuZero = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const vazioOu = (teste) => (v) => v === null || v === undefined || teste(v);
const umDe = (...opcoes) => (v) => opcoes.includes(v);

const COMUNS = {
  id: (v) => typeof v === 'string' && UUID.test(v),
  fazendaId: ehTexto,
  dataHora: ehData,
  criadoEm: ehData,
  atualizadoEm: ehData,
  responsavel: ehTexto,
  situacaoSync: ehTexto,
  excluidoEm: vazioOu(ehData),
};

const ehFaixa = (f) =>
  ehObjeto(f) &&
  vazioOu(ehData)(f.vigenteDesde) &&
  umDe('g_cab_dia', 'g_100kg_dia', 'pct_pv_dia')(f.unidade) &&
  ['minimo', 'meta', 'maximo'].every((c) => vazioOu(ehPositivoOuZero)(f[c]));

const CAMPOS = {
  fazendas: { nome: ehTexto },
  pastos: { nome: ehTexto },
  lotes: {
    nome: ehTexto,
    animais: vazioOu((v) => Number.isInteger(v) && v >= 0),
    pesoMedioKg: vazioOu(ehPositivoOuZero),
  },
  produtos: {
    nome: ehTexto,
    pesoSacoKg: vazioOu(ehPositivoOuZero),
    categorias: (v) => Array.isArray(v) && v.every(ehTexto),
    faixas: (v) => Array.isArray(v) && v.every(ehFaixa),
  },
  movimentacoes: {
    loteId: ehTexto,
    tipo: umDe('entrada', 'saida', 'peso'),
    quantidade: vazioOu((v) => Number.isInteger(v) && v >= 0),
    pesoMedioKg: vazioOu(ehPositivoOuZero),
  },
  lancamentos: {
    loteId: ehTexto,
    produtoId: ehTexto,
    tipo: umDe('abastecimento', 'inspecao'),
    sobraTipo: umDe('medida', 'estimada', 'nao_verificada'),
    sobraKg: vazioOu(ehPositivoOuZero),
    fornecidoKg: vazioOu(ehPositivoOuZero),
    perdaKg: vazioOu(ehPositivoOuZero),
  },
  alteracoes: {
    tabela: ehTexto,
    registroId: ehTexto,
    acao: umDe('edicao', 'exclusao'),
    anterior: ehObjeto,
  },
};

const REFERENCIAS = {
  lotes: { pastoId: 'pastos' },
  movimentacoes: { loteId: 'lotes' },
  lancamentos: { loteId: 'lotes', produtoId: 'produtos' },
};

const recusar = (...erros) => ({ ok: false, erros, backup: null });

/** Confere o arquivo inteiro antes de qualquer gravação. */
export function validarBackup(texto) {
  let backup;
  try {
    backup = JSON.parse(texto);
  } catch {
    return recusar('O arquivo não pôde ser lido. Ele pode estar cortado ou não ser um backup.');
  }
  if (!ehObjeto(backup) || backup.formato !== FORMATO) {
    return recusar('Este arquivo não é um backup do NutriControl.');
  }
  if (!Number.isInteger(backup.versaoFormato) || backup.versaoFormato < 1) {
    return recusar('A versão do backup não foi reconhecida.');
  }
  if (backup.versaoFormato > VERSAO_FORMATO) {
    return recusar('Este backup foi feito em uma versão mais nova do aplicativo. Atualize e tente de novo.');
  }
  if (!ehData(backup.exportadoEm)) return recusar('O backup não informa a data em que foi feito.');
  if (!ehObjeto(backup.dados) || !ehObjeto(backup.contagem)) {
    return recusar('O backup está sem os dados ou sem a contagem de registros.');
  }

  const erros = [];
  const ids = {};
  for (const tabela of TABELAS) {
    const nome = nomeDaTabela(tabela);
    const registros = backup.dados[tabela];
    ids[tabela] = new Set();
    if (!Array.isArray(registros)) {
      erros.push(`Falta a parte "${nome}".`);
      continue;
    }
    if (registros.length !== backup.contagem[tabela]) {
      erros.push(`Em "${nome}" há ${registros.length} registros, mas deveria haver ${backup.contagem[tabela]}.`);
    }
    registros.forEach((r, i) => {
      if (!ehObjeto(r)) {
        erros.push(`Em "${nome}", o registro ${i + 1} está ilegível.`);
        return;
      }
      const ruins = Object.entries({ ...COMUNS, ...CAMPOS[tabela] })
        .filter(([campo, valido]) => !valido(r[campo]))
        .map(([campo]) => campo);
      if (ruins.length) erros.push(`Em "${nome}", o registro ${i + 1} tem valor inválido em: ${ruins.join(', ')}.`);
      if (ids[tabela].has(r.id)) erros.push(`Em "${nome}", o registro ${i + 1} está repetido.`);
      ids[tabela].add(r.id);
    });
  }
  if (!erros.length) {
    for (const tabela of TABELAS) {
      const referencias = { fazendaId: 'fazendas', ...REFERENCIAS[tabela] };
      backup.dados[tabela].forEach((r, i) => {
        for (const [campo, destino] of Object.entries(referencias)) {
          if (r[campo] && !ids[destino].has(r[campo])) {
            erros.push(
              `Em "${nomeDaTabela(tabela)}", o registro ${i + 1} aponta para algo que não está em "${nomeDaTabela(destino)}".`,
            );
          }
        }
      });
    }
  }
  return erros.length ? recusar(...erros) : { ok: true, erros: [], backup };
}

/* ---------- Lembrete ---------- */

/**
 * Dias completos desde o último backup (ou desde o primeiro registro, se nunca houve).
 * Dados de demonstração não contam. Devolve null quando não há o que lembrar.
 */
export function diasSemBackup({ ultimoBackupEm, primeiroRegistroEm, agora }) {
  if (!primeiroRegistroEm) return null;
  const desde = ultimoBackupEm ?? primeiroRegistroEm;
  return Math.max(0, Math.floor((new Date(agora) - new Date(desde)) / 86400000));
}

export function deveLembrarBackup(situacao) {
  const dias = diasSemBackup(situacao);
  return dias !== null && dias >= DIAS_PARA_LEMBRAR;
}

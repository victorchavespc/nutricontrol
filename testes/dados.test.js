import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { criarRepositorio } from '../js/dados.js';
import { calcularIntervalos, temConsumo } from '../js/calculo.js';
import { MARCA_EXEMPLO } from '../js/constantes.js';
import {
  TABELAS,
  deveLembrarBackup,
  diasSemBackup,
  montarBackup,
  nomeDoArquivo,
  validarBackup,
} from '../js/backup.js';
import { adaptadorMemoria } from './adaptador-memoria.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function novoAparelho() {
  let relogio = Date.UTC(2026, 2, 1, 8);
  const adaptador = adaptadorMemoria();
  const repo = criarRepositorio(adaptador, { agora: () => new Date((relogio += 60000)).toISOString() });
  return { repo, adaptador, passarDias: (n) => (relogio += n * 86400000) };
}

/** Fazenda completa, com uma edição e uma exclusão no histórico. */
async function preencher(repo) {
  await repo.salvarConfig({ responsavel: 'Pessoa de teste' });
  const fazenda = await repo.criar('fazendas', { nome: 'Fazenda de teste' });
  await repo.salvarConfig({ fazendaAtualId: fazenda.id });
  const fazendaId = fazenda.id;
  const pasto = await repo.criar('pastos', { fazendaId, nome: 'Pasto' });
  const produto = await repo.criar('produtos', {
    fazendaId,
    nome: 'Produto',
    pesoSacoKg: 30,
    categorias: ['Bois'],
    faixas: [{ vigenteDesde: null, unidade: 'g_cab_dia', minimo: 240, meta: 300, maximo: 360 }],
    contemUreia: false,
    textoAviso: '',
  });
  const lote = await repo.criar('lotes', {
    fazendaId,
    nome: 'Lote',
    pastoId: pasto.id,
    categoria: 'Bois',
    animais: 150,
    pesoMedioKg: 300,
    dataHora: '2026-02-01T08:00:00.000Z',
  });
  const base = { fazendaId, loteId: lote.id, produtoId: produto.id, sobraTipo: 'medida', perdaKg: 0 };
  const l1 = await repo.criar('lancamentos', {
    ...base, tipo: 'abastecimento', sobraKg: 0, fornecidoKg: 90, dataHora: '2026-02-10T08:00:00.000Z',
  });
  const l2 = await repo.criar('lancamentos', {
    ...base, tipo: 'inspecao', sobraKg: 9, fornecidoKg: 0, dataHora: '2026-02-12T08:00:00.000Z',
  });
  const l3 = await repo.criar('lancamentos', {
    ...base, tipo: 'inspecao', sobraKg: 1, fornecidoKg: 0, dataHora: '2026-02-13T08:00:00.000Z',
  });
  await repo.criar('movimentacoes', {
    fazendaId, loteId: lote.id, tipo: 'saida', quantidade: 30, pesoMedioKg: null, dataHora: '2026-02-20T08:00:00.000Z',
  });
  await repo.atualizar('lancamentos', l2.id, { sobraKg: 4.5 });
  await repo.excluir('lancamentos', l3.id);
  return { fazenda, lote, produto, l1, l2, l3 };
}

const exportarTexto = async (repo) =>
  JSON.stringify(montarBackup(await repo.exportarTudo(), { agora: '2026-03-01T12:00:00.000Z', versaoApp: 'teste' }));

const porId = (lista) => [...lista].sort((a, b) => a.id.localeCompare(b.id));

describe('Registros', () => {
  test('todo registro sai pronto para sincronizar no futuro', async () => {
    const { repo } = novoAparelho();
    await preencher(repo);
    const { dados } = await repo.exportarTudo();
    for (const tabela of TABELAS) {
      assert.ok(dados[tabela].length > 0, tabela);
      for (const r of dados[tabela]) {
        assert.match(r.id, UUID);
        assert.match(r.fazendaId, UUID);
        for (const campo of ['dataHora', 'criadoEm', 'atualizadoEm']) assert.ok(!Number.isNaN(Date.parse(r[campo])));
        assert.equal(r.responsavel, 'Pessoa de teste');
        assert.equal(r.situacaoSync, 'local');
      }
    }
  });

  test('editar guarda os valores anteriores, a data e o responsável', async () => {
    const { repo } = novoAparelho();
    const { l2 } = await preencher(repo);
    await repo.salvarConfig({ responsavel: 'Outra pessoa' });
    await repo.atualizar('lancamentos', l2.id, { sobraKg: 5 });
    assert.equal((await repo.obter('lancamentos', l2.id)).sobraKg, 5);
    const [recente, antiga] = await repo.alteracoesDe(l2.id);
    assert.equal(recente.acao, 'edicao');
    assert.equal(recente.anterior.sobraKg, 4.5);
    assert.equal(recente.responsavel, 'Outra pessoa');
    assert.equal(antiga.anterior.sobraKg, 9);
    assert.equal(antiga.responsavel, 'Pessoa de teste');
  });

  test('salvar sem mudar nada não cria histórico', async () => {
    const { repo } = novoAparelho();
    const { l1 } = await preencher(repo);
    await repo.atualizar('lancamentos', l1.id, { sobraKg: 0, fornecidoKg: 90 });
    assert.deepEqual(await repo.alteracoesDe(l1.id), []);
  });

  test('excluir só marca: o registro e o valor anterior continuam guardados', async () => {
    const { repo } = novoAparelho();
    const { fazenda, l3, lote } = await preencher(repo);
    assert.ok(!(await repo.listar('lancamentos', { fazendaId: fazenda.id })).some((l) => l.id === l3.id));
    const guardado = await repo.obter('lancamentos', l3.id);
    assert.ok(guardado.excluidoEm);
    assert.equal(guardado.sobraKg, 1);
    const [alteracao] = await repo.alteracoesDe(l3.id);
    assert.equal(alteracao.acao, 'exclusao');
    assert.equal(alteracao.anterior.excluidoEm, null);
    const painel = await repo.carregarLote(lote.id);
    assert.deepEqual(painel.lancamentosExcluidos.map((l) => l.id), [l3.id]);
    await assert.rejects(repo.atualizar('lancamentos', l3.id, { sobraKg: 2 }));
  });

  test('não grava sem responsável nem sem fazenda', async () => {
    const { repo } = novoAparelho();
    await assert.rejects(repo.criar('fazendas', { nome: 'X' }), /responsável/);
    await assert.rejects(repo.criar('lotes', { nome: 'X', responsavel: 'Y', fazendaId: 'nao-existe' }), /fazenda/);
  });
});

describe('E) backup e restauração', () => {
  test('exportar e restaurar em outro aparelho não perde nem duplica nada', async () => {
    const origem = novoAparelho();
    const { lote } = await preencher(origem.repo);
    const texto = await exportarTexto(origem.repo);
    const { ok, erros, backup } = validarBackup(texto);
    assert.deepEqual(erros, []);
    assert.ok(ok);

    const destino = novoAparelho();
    await destino.repo.substituirTudo(backup);
    await destino.repo.substituirTudo(backup); // duas vezes: não pode duplicar

    const antes = await origem.repo.exportarTudo();
    const depois = await destino.repo.exportarTudo();
    for (const tabela of TABELAS) {
      assert.deepEqual(porId(depois.dados[tabela]), porId(antes.dados[tabela]), tabela);
    }
    assert.equal(depois.config.responsavel, 'Pessoa de teste');
    assert.equal(depois.config.ultimoBackupEm, backup.exportadoEm);

    const calcular = async (repo) => calcularIntervalos(await repo.carregarLote(lote.id));
    const intervalos = await calcular(destino.repo);
    assert.deepEqual(intervalos, await calcular(origem.repo));
    assert.ok(Math.abs(intervalos[0].gCabDia - 285) < 1e-6);
  });

  test('restaurar troca os dados que estavam no aparelho', async () => {
    const origem = novoAparelho();
    await preencher(origem.repo);
    const { backup } = validarBackup(await exportarTexto(origem.repo));
    const destino = novoAparelho();
    await destino.repo.salvarConfig({ responsavel: 'Z' });
    const antiga = await destino.repo.criar('fazendas', { nome: 'Fazenda antiga' });
    await destino.repo.substituirTudo(backup);
    assert.equal(await destino.repo.obter('fazendas', antiga.id), null);
    assert.equal((await destino.repo.listar('fazendas')).length, 1);
  });

  test('se a gravação falhar no meio, os dados antigos continuam intactos', async () => {
    const origem = novoAparelho();
    await preencher(origem.repo);
    const { backup } = validarBackup(await exportarTexto(origem.repo));
    const destino = novoAparelho();
    await preencher(destino.repo);
    const antes = await destino.repo.exportarTudo();
    destino.adaptador.falharNaGravacao = true;
    await assert.rejects(destino.repo.substituirTudo(backup));
    assert.deepEqual(await destino.repo.exportarTudo(), antes);
  });

  test('recusa arquivo errado, cortado, adulterado ou de versão mais nova', async () => {
    const { repo } = novoAparelho();
    await preencher(repo);
    const texto = await exportarTexto(repo);
    const recusado = (alterar) => {
      const b = JSON.parse(texto);
      alterar(b);
      const r = validarBackup(JSON.stringify(b));
      assert.equal(r.ok, false);
      assert.equal(r.backup, null);
      assert.ok(r.erros.length > 0);
    };
    for (const ruim of ['', 'oi', '[]', 'null', '{"a":1}', texto.slice(0, -20)]) {
      assert.equal(validarBackup(ruim).ok, false);
    }
    recusado((b) => (b.versaoFormato = 99));
    recusado((b) => delete b.dados.lancamentos);
    recusado((b) => b.dados.lancamentos.pop()); // contagem não bate
    recusado((b) => {
      b.dados.lancamentos.push(b.dados.lancamentos[0]);
      b.contagem.lancamentos += 1;
    });
    recusado((b) => (b.dados.lancamentos[0].fornecidoKg = '90'));
    recusado((b) => (b.dados.lancamentos[0].fornecidoKg = -1));
    recusado((b) => (b.dados.lancamentos[0].dataHora = 'ontem'));
    recusado((b) => (b.dados.lotes[0].id = '11111111-1111-4111-8111-111111111111')); // lançamentos órfãos
    recusado((b) => (b.dados.produtos[0].faixas[0].unidade = 'xyz'));
  });

  test('nome do arquivo tem a data', () => {
    assert.match(nomeDoArquivo('2026-03-01T12:00:00.000Z'), /^nutricontrol-backup-2026-0[23]-\d\d-\d{4}\.json$/);
  });
});

describe('Lembrete de backup', () => {
  const agora = '2026-03-10T08:00:00.000Z';

  test('avisa com 7 dias, contando do último backup ou do primeiro registro', () => {
    const caso = (ultimoBackupEm, primeiroRegistroEm) => deveLembrarBackup({ ultimoBackupEm, primeiroRegistroEm, agora });
    assert.equal(caso(null, null), false);
    assert.equal(caso(null, '2026-03-04T08:00:00.000Z'), false);
    assert.equal(caso(null, '2026-03-03T08:00:00.000Z'), true);
    assert.equal(caso('2026-03-04T08:00:00.000Z', '2026-01-01T08:00:00.000Z'), false);
    assert.equal(caso('2026-03-03T08:00:00.000Z', '2026-01-01T08:00:00.000Z'), true);
    assert.equal(diasSemBackup({ ultimoBackupEm: '2026-03-01T08:00:00.000Z', primeiroRegistroEm: agora, agora }), 9);
  });

  test('dados de demonstração não geram lembrete', async () => {
    const { repo, passarDias } = novoAparelho();
    await repo.carregarExemplo();
    passarDias(30);
    assert.equal(deveLembrarBackup(await repo.situacaoDoBackup()), false);
    await repo.apagarExemplo();
    await preencher(repo);
    passarDias(8);
    assert.equal(deveLembrarBackup(await repo.situacaoDoBackup()), true);
    await repo.registrarBackup((await repo.situacaoDoBackup()).agora);
    assert.equal(deveLembrarBackup(await repo.situacaoDoBackup()), false);
  });
});

describe('Demonstração', () => {
  test('tudo vem marcado e apagar não toca nos dados reais', async () => {
    const { repo } = novoAparelho();
    const { fazenda } = await preencher(repo);
    const antes = await repo.exportarTudo();

    const demo = await repo.carregarExemplo();
    assert.ok(demo.nome.includes(MARCA_EXEMPLO));
    await assert.rejects(repo.carregarExemplo());
    const lotes = await repo.listar('lotes', { fazendaId: demo.id });
    assert.ok(lotes.every((l) => l.exemplo && l.nome.includes(MARCA_EXEMPLO)));
    // O que a pessoa cadastrar dentro da demonstração também é exemplo.
    const extra = await repo.criar('pastos', { fazendaId: demo.id, nome: 'Criado durante o teste' });
    assert.equal(extra.exemplo, true);
    await repo.atualizar('pastos', extra.id, { nome: 'Outro nome' });

    await repo.apagarExemplo();
    const depois = await repo.exportarTudo();
    for (const tabela of TABELAS) assert.deepEqual(porId(depois.dados[tabela]), porId(antes.dados[tabela]), tabela);
    assert.equal(depois.config.fazendaAtualId, fazenda.id);
    assert.equal(depois.config.responsavel, 'Pessoa de teste');
  });

  test('sozinha, não deixa o nome EXEMPLO como responsável', async () => {
    const { repo } = novoAparelho();
    await repo.carregarExemplo();
    await repo.apagarExemplo();
    const config = await repo.lerConfig();
    assert.equal(config.responsavel, null);
    assert.equal(config.fazendaAtualId, null);
  });

  test('os lotes de exemplo mostram as situações previstas, sem inconsistência', async () => {
    const { repo } = novoAparelho();
    const demo = await repo.carregarExemplo();
    const situacoes = [];
    for (const l of await repo.listar('lotes', { fazendaId: demo.id })) {
      const intervalos = calcularIntervalos(await repo.carregarLote(l.id));
      assert.ok(temConsumo(intervalos[intervalos.length - 1]));
      situacoes.push(...intervalos.map((i) => i.situacao));
    }
    assert.deepEqual([...new Set(situacoes)].sort(), ['aparente', 'estimado', 'incompleto']);
    const exportado = JSON.stringify(montarBackup(await repo.exportarTudo(), { agora: demo.dataHora, versaoApp: 'x' }));
    assert.deepEqual(validarBackup(exportado).erros, []);
  });
});

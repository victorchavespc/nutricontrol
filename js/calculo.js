// Regras de cálculo do consumo. Só funções puras: não acessa tela, banco nem relógio.
//
// Conceitos
// - Evento: um lançamento. A ordem dentro dele é: ler a sobra, retirar perdas
//   ("antes"), abastecer, descontar perdas do abastecimento ("depois").
// - Intervalo: vai de uma leitura de sobra até a seguinte.
// - Corrida: sequência de lançamentos do mesmo produto. A troca de produto fecha
//   a corrida, e por isso produtos diferentes nunca são somados.
//
// Situação de cada intervalo
// - "estimado":      leitura de sobra nas duas pontas -> consumo estimado
// - "aparente":      falta leitura em uma das pontas  -> consumo aparente (estimativa)
// - "incompleto":    faltam dados, nada é calculado
// - "inconsistente": os dados se contradizem, nada é calculado

export const MS_POR_DIA = 24 * 60 * 60 * 1000;
const FOLGA = 1e-9; // só para arredondamento de ponto flutuante

export const UNIDADES = {
  g_cab_dia: { campo: 'gCabDia', rotulo: 'g/cabeça/dia', casas: 1 },
  g_100kg_dia: { campo: 'g100kgDia', rotulo: 'g/100 kg PV/dia', casas: 1 },
  pct_pv_dia: { campo: 'pctPvDia', rotulo: '% PV/dia', casas: 3 },
};

const ms = (dataHora) => new Date(dataHora).getTime();
const ehNumero = (v) => typeof v === 'number' && Number.isFinite(v);
const ativos = (lista) => (lista ?? []).filter((r) => !r.excluidoEm);

function porDataHora(a, b) {
  return (
    ms(a.dataHora) - ms(b.dataHora) ||
    String(a.criadoEm ?? '').localeCompare(String(b.criadoEm ?? '')) ||
    String(a.id).localeCompare(String(b.id))
  );
}

/* ---------- Fórmulas ---------- */

export function gramasPorCabecaDia(kg, animaisDia) {
  return animaisDia > 0 ? (kg * 1000) / animaisDia : null;
}

export function gramasPor100KgDia(kg, kgDia) {
  return kgDia > 0 ? (kg * 1000 * 100) / kgDia : null;
}

export function percentualPesoVivoDia(kg, kgDia) {
  return kgDia > 0 ? (kg / kgDia) * 100 : null;
}

export function desvioPercentual(consumo, meta) {
  if (!ehNumero(consumo) || !ehNumero(meta) || meta <= 0) return null;
  return ((consumo - meta) / meta) * 100;
}

/** Compara só com a faixa cadastrada. Não diz nada além de dentro ou fora. */
export function posicaoNaFaixa(consumo, faixa) {
  if (!ehNumero(consumo) || !faixa) return null;
  const temMinimo = ehNumero(faixa.minimo);
  const temMaximo = ehNumero(faixa.maximo);
  if (temMinimo && consumo < faixa.minimo - FOLGA) return 'abaixo';
  if (temMaximo && consumo > faixa.maximo + FOLGA) return 'acima';
  return temMinimo && temMaximo ? 'dentro' : null;
}

/* ---------- Animais e peso ao longo do tempo ---------- */

/**
 * Situação do lote a cada mudança: [{ desde (ms), animais, pesoMedioKg }].
 * `erro` vem preenchido quando as movimentações se contradizem.
 */
export function linhaDoTempo(lote, movimentacoes) {
  const inicio = ms(lote.dataHora);
  const pontos = [
    {
      desde: inicio,
      animais: ehNumero(lote.animais) ? lote.animais : null,
      pesoMedioKg: ehNumero(lote.pesoMedioKg) ? lote.pesoMedioKg : null,
    },
  ];
  let erro = null;
  const doLote = ativos(movimentacoes)
    .filter((m) => m.loteId === lote.id)
    .sort(porDataHora);
  for (const m of doLote) {
    const atual = pontos[pontos.length - 1];
    if (ms(m.dataHora) < inicio) {
      erro ??= 'movimentacao_antes_do_inicio';
      continue;
    }
    let animais = atual.animais;
    if (animais !== null && m.tipo === 'entrada') animais += m.quantidade;
    if (animais !== null && m.tipo === 'saida') animais -= m.quantidade;
    if (animais !== null && animais < 0) erro ??= 'animais_negativos';
    pontos.push({
      desde: ms(m.dataHora),
      animais,
      pesoMedioKg: ehNumero(m.pesoMedioKg) ? m.pesoMedioKg : atual.pesoMedioKg,
    });
  }
  return { pontos, erro };
}

/** Animais e peso que valiam em uma data. Antes do início do lote devolve null. */
export function situacaoDoLoteEm(lote, movimentacoes, dataHora) {
  const { pontos } = linhaDoTempo(lote, movimentacoes);
  const t = ms(dataHora);
  let achado = null;
  for (const p of pontos) if (p.desde <= t) achado = p;
  return achado;
}

/**
 * Animais-dia e kg-dia de um período, respeitando as movimentações dentro dele.
 * kgDia é null se faltar peso médio em qualquer parte do período.
 */
export function animaisDiaEKgDia(lote, movimentacoes, dataInicio, dataFim) {
  const inicio = ms(dataInicio);
  const fim = ms(dataFim);
  const { pontos, erro } = linhaDoTempo(lote, movimentacoes);
  if (erro) return { animaisDia: null, kgDia: null, erro };
  if (inicio < pontos[0].desde) return { animaisDia: null, kgDia: null, erro: 'antes_do_lote' };

  let animaisDia = 0;
  let kgDia = 0;
  for (let i = 0; i < pontos.length; i++) {
    const p = pontos[i];
    const de = Math.max(p.desde, inicio);
    const ate = Math.min(pontos[i + 1]?.desde ?? Infinity, fim);
    if (ate <= de) continue;
    if (p.animais === null) return { animaisDia: null, kgDia: null, erro: 'sem_animais' };
    const parte = (p.animais * (ate - de)) / MS_POR_DIA;
    animaisDia += parte;
    if (p.animais > 0) {
      kgDia = kgDia === null || p.pesoMedioKg === null ? null : kgDia + parte * p.pesoMedioKg;
    }
  }
  return { animaisDia, kgDia, erro: null };
}

/* ---------- Meta e faixa com vigência ---------- */

/**
 * Faixa (mínimo, meta, máximo, unidade) que valia em uma data.
 * A primeira faixa do produto tem vigenteDesde = null: vale desde sempre, para
 * que lançamentos retroativos anteriores ao cadastro tenham meta.
 */
export function faixaVigente(produto, dataHora) {
  const t = ms(dataHora);
  let achada = null;
  let desdeAchada = -Infinity;
  for (const f of produto?.faixas ?? []) {
    const desde = f.vigenteDesde ? ms(f.vigenteDesde) : -Infinity;
    if (desde <= t && desde >= desdeAchada) {
      achada = f;
      desdeAchada = desde;
    }
  }
  return achada;
}

/** Faixa mais recente do cadastro (a última a entrar em vigor). */
export function faixaMaisRecente(produto) {
  const faixas = produto?.faixas ?? [];
  return faixas[faixas.length - 1] ?? null;
}

/**
 * modo "nova":     acrescenta uma faixa valendo a partir de vigenteDesde.
 * modo "correcao": conserta a faixa mais recente, mantendo desde quando ela vale.
 */
export function mudarFaixa(faixas, valores, modo, vigenteDesde) {
  const { unidade, minimo, meta, maximo } = valores;
  const nova = { unidade, minimo, meta, maximo };
  const atuais = faixas ?? [];
  if (!atuais.length) return [{ vigenteDesde: null, ...nova }];
  const ultima = atuais[atuais.length - 1];
  if (modo === 'correcao') {
    return [...atuais.slice(0, -1), { vigenteDesde: ultima.vigenteDesde, ...nova }];
  }
  if (ultima.vigenteDesde && ms(vigenteDesde) <= ms(ultima.vigenteDesde)) {
    throw new RangeError('A nova meta precisa começar depois da meta atual.');
  }
  return [...atuais, { vigenteDesde, ...nova }];
}

/* ---------- Lançamentos ---------- */

function prepararEventos(lancamentos) {
  let produtoAnterior = null;
  return ativos(lancamentos)
    .sort(porDataHora)
    .map((l) => {
      const abasteceu = l.tipo === 'abastecimento';
      // Inspeção não muda o produto: vale o que já estava no cocho.
      const produtoId = abasteceu ? l.produtoId : (produtoAnterior ?? l.produtoId);
      produtoAnterior = produtoId;
      const verificada = l.sobraTipo === 'medida' || l.sobraTipo === 'estimada';
      const perdaKg = ehNumero(l.perdaKg) ? l.perdaKg : 0;
      return {
        id: l.id,
        dataHora: l.dataHora,
        produtoId,
        sobraKg: verificada && ehNumero(l.sobraKg) ? l.sobraKg : null,
        sobraEstimada: l.sobraTipo === 'estimada',
        fornecidoKg: abasteceu && ehNumero(l.fornecidoKg) ? l.fornecidoKg : 0,
        quantidadeAusente: abasteceu && !ehNumero(l.fornecidoKg),
        perdaAntesKg: l.perdaMomento === 'depois' ? 0 : perdaKg,
        perdaDepoisKg: l.perdaMomento === 'depois' ? perdaKg : 0,
        destinoSobraAnterior: l.destinoSobraAnterior ?? null,
      };
    });
}

/** Último produto que estava no cocho antes de uma data (null se não houver lançamento). */
export function produtoNoCocho(lancamentos, dataHora, ignorarId = null) {
  const t = ms(dataHora);
  const antes = prepararEventos((lancamentos ?? []).filter((l) => l.id !== ignorarId)).filter(
    (e) => ms(e.dataHora) <= t,
  );
  return antes.length ? antes[antes.length - 1].produtoId : null;
}

function separarPorProduto(eventos) {
  const corridas = [];
  let atual = null;
  for (const e of eventos) {
    if (atual && atual.produtoId === e.produtoId) {
      atual.eventos.push(e);
      continue;
    }
    // O lançamento que troca o produto lê a sobra do produto antigo: fecha a corrida.
    if (atual) atual.troca = e;
    atual = { produtoId: e.produtoId, eventos: [e], troca: null, primeira: !corridas.length };
    corridas.push(atual);
  }
  return corridas;
}

/** O que havia do produto da corrida no cocho antes do primeiro abastecimento dela. */
function sobraNoInicio(corrida) {
  const e = corrida.eventos[0];
  if (e.destinoSobraAnterior === 'retirada' || e.sobraKg === 0) return { estado: 'conhecida', kg: 0 };
  if (!corrida.primeira || e.destinoSobraAnterior === 'ficou') return { estado: 'misturada', kg: null };
  return e.sobraKg === null ? { estado: 'desconhecida', kg: null } : { estado: 'conhecida', kg: e.sobraKg };
}

function recortarIntervalos(corrida) {
  const inicio = sobraNoInicio(corrida);
  const nos = corrida.eventos.map((evento, i) => ({
    evento,
    leitura: i === 0 ? inicio.estado === 'conhecida' : evento.sobraKg !== null,
    sobraInicialKg: i === 0 ? inicio.kg : evento.sobraKg,
    fecha: false,
  }));
  if (corrida.troca) {
    nos.push({
      evento: corrida.troca,
      leitura: corrida.troca.sobraKg !== null,
      sobraInicialKg: null,
      fecha: true,
    });
  }
  const ultimo = nos.length - 1;
  const recortes = [];
  const recortar = (a, b, situacao, extra = {}) =>
    recortes.push({ a: nos[a], meio: nos.slice(a + 1, b), b: nos[b], situacao, ...extra });

  // Sem leitura nas duas pontas: um trecho de "consumo aparente" por abastecimento.
  const recortarAparentes = (de, ate) => {
    const limites = [];
    for (let i = de; i <= ate; i++) {
      const no = nos[i];
      const abastece = no.evento.fornecidoKg > 0 || no.evento.quantidadeAusente;
      if (no.leitura || no.fecha || abastece) limites.push(i);
    }
    // Um limite que só fecha (troca de produto) não pode abrir um trecho.
    for (let k = 0; k + 1 < limites.length; k++) recortar(limites[k], limites[k + 1], 'aparente');
  };

  let pos = 0;
  let restoAnterior = false;
  if (inicio.estado === 'misturada') {
    let fim = nos.findIndex((no, i) => i > 0 && no.leitura);
    if (fim === -1) {
      if (ultimo > 0) recortar(0, ultimo, 'incompleto', { motivo: 'sobra_produto_anterior' });
      return recortes;
    }
    recortar(0, fim, 'incompleto', { motivo: 'sobra_produto_anterior' });
    restoAnterior = nos[fim].evento.sobraKg > 0;
    pos = fim;
  }

  const leituras = nos.map((no, i) => (no.leitura && i >= pos ? i : -1)).filter((i) => i >= 0);
  if (!leituras.length) {
    recortarAparentes(pos, ultimo);
    return recortes;
  }
  if (leituras[0] > pos) recortarAparentes(pos, leituras[0]);
  for (let k = 0; k + 1 < leituras.length; k++) {
    recortar(leituras[k], leituras[k + 1], 'estimado', { restoAnterior: restoAnterior && k === 0 });
  }
  const ultimaLeitura = leituras[leituras.length - 1];
  if (ultimaLeitura < ultimo) recortarAparentes(ultimaLeitura, ultimo);
  return recortes;
}

function calcularRecorte(recorte, { lote, movimentacoes, produto, produtoId }) {
  const { a, b, meio } = recorte;
  const soma = (campo) => meio.reduce((total, no) => total + no.evento[campo], 0);
  const inicio = a.evento.dataHora;
  const fim = b.evento.dataHora;

  const sobraInicialKg = a.leitura ? a.sobraInicialKg : null;
  const saldoInicialKg = (sobraInicialKg ?? 0) + a.evento.fornecidoKg;
  const fornecidoNoIntervaloKg = soma('fornecidoKg');
  const perdasKg =
    a.evento.perdaDepoisKg + soma('perdaAntesKg') + soma('perdaDepoisKg') + b.evento.perdaAntesKg;
  const sobraFinalKg = b.leitura ? b.evento.sobraKg : null;

  const resultado = {
    id: `${a.evento.id}_${b.evento.id}`,
    loteId: lote.id,
    produtoId,
    inicio,
    fim,
    dias: (ms(fim) - ms(inicio)) / MS_POR_DIA,
    situacao: recorte.situacao,
    motivo: recorte.motivo ?? null,
    avisos: [],
    lancamentoInicialId: a.evento.id,
    lancamentoFinalId: b.evento.id,
    sobraInicialKg,
    saldoInicialKg,
    fornecidoNoIntervaloKg,
    perdasKg,
    sobraFinalKg,
    desaparecimentoKg: null,
    animaisDia: null,
    kgDia: null,
    gCabDia: null,
    g100kgDia: null,
    pctPvDia: null,
    faixa: faixaVigente(produto, fim),
    desvioPct: null,
    posicao: null,
  };
  const parar = (situacao, motivo) => Object.assign(resultado, { situacao, motivo });

  if (resultado.situacao === 'incompleto') return resultado;
  if ([a, ...meio].some((no) => no.evento.quantidadeAusente)) return parar('incompleto', 'quantidade_ausente');
  if (resultado.dias <= 0) return parar('incompleto', 'sem_duracao');

  const disponivelKg = saldoInicialKg + fornecidoNoIntervaloKg;
  const desaparecimentoKg = disponivelKg - (sobraFinalKg ?? 0) - perdasKg;
  if (desaparecimentoKg < -FOLGA) {
    // Sem leitura no início, o "excesso" pode ser sobra antiga que ninguém anotou.
    if (!a.leitura) return parar('incompleto', 'sobra_inicial_desconhecida');
    return parar('inconsistente', sobraFinalKg ? 'sobra_maior_que_saldo' : 'perda_maior_que_saldo');
  }
  // Cocho vazio e nenhum fornecimento lançado não é consumo zero: falta informação.
  if (disponivelKg <= FOLGA) return parar('incompleto', 'cocho_vazio_sem_fornecimento');

  const { animaisDia, kgDia, erro } = animaisDiaEKgDia(lote, movimentacoes, inicio, fim);
  if (erro === 'animais_negativos' || erro === 'movimentacao_antes_do_inicio') return parar('inconsistente', erro);
  if (erro) return parar('incompleto', erro);
  if (!(animaisDia > 0)) return parar('incompleto', 'sem_animais');

  resultado.desaparecimentoKg = Math.max(0, desaparecimentoKg);
  resultado.animaisDia = animaisDia;
  resultado.kgDia = kgDia;
  resultado.gCabDia = gramasPorCabecaDia(resultado.desaparecimentoKg, animaisDia);
  resultado.g100kgDia = gramasPor100KgDia(resultado.desaparecimentoKg, kgDia);
  resultado.pctPvDia = percentualPesoVivoDia(resultado.desaparecimentoKg, kgDia);

  const { faixa } = resultado;
  if (faixa) {
    const consumo = resultado[UNIDADES[faixa.unidade]?.campo] ?? null;
    resultado.desvioPct = desvioPercentual(consumo, faixa.meta);
    resultado.posicao = posicaoNaFaixa(consumo, faixa);
  }

  if (kgDia === null) resultado.avisos.push('sem_peso');
  if ((a.leitura && a.sobraInicialKg > 0 && a.evento.sobraEstimada) || (b.leitura && b.evento.sobraEstimada)) {
    resultado.avisos.push('sobra_estimada');
  }
  if (faixaVigente(produto, inicio) !== faixa) resultado.avisos.push('meta_mudou');
  if (recorte.restoAnterior) resultado.avisos.push('resto_produto_anterior');
  return resultado;
}

/** Todos os intervalos de um lote, do mais antigo para o mais recente. */
export function calcularIntervalos({ lote, movimentacoes, lancamentos, produtos }) {
  const eventos = prepararEventos((lancamentos ?? []).filter((l) => l.loteId === lote.id));
  return separarPorProduto(eventos).flatMap((corrida) => {
    const produto = (produtos ?? []).find((p) => p.id === corrida.produtoId) ?? null;
    return recortarIntervalos(corrida).map((recorte) =>
      calcularRecorte(recorte, { lote, movimentacoes, produto, produtoId: corrida.produtoId }),
    );
  });
}

export const temConsumo = (intervalo) =>
  intervalo?.situacao === 'estimado' || intervalo?.situacao === 'aparente';

/**
 * Resumo para o painel: o intervalo mais recente e o último que pôde ser calculado.
 * Sem intervalo nenhum, `motivo` explica o que falta.
 */
export function resumirConsumo(intervalos, lancamentos) {
  const ultimo = intervalos[intervalos.length - 1] ?? null;
  const calculados = intervalos.filter(temConsumo);
  return {
    ultimo,
    ultimoCalculado: calculados[calculados.length - 1] ?? null,
    motivo: ultimo ? ultimo.motivo : ativos(lancamentos).length ? 'falta_proxima_leitura' : 'sem_lancamentos',
  };
}

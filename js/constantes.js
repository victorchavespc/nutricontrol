// Listas de opções e textos usados em mais de uma tela.

export const MARCA_EXEMPLO = 'EXEMPLO - NÃO USAR';

export const CATEGORIAS = [
  'Bezerros',
  'Bezerras',
  'Garrotes',
  'Novilhas',
  'Bois',
  'Vacas',
  'Vacas com cria',
  'Touros',
  'Misto',
];

export const MOTIVOS_PERDA = [
  'Molhou com chuva',
  'Derramou',
  'Estragou',
  'Outros animais comeram',
  'Jogado fora na limpeza',
  'Outro motivo',
];

export const CONDICOES_COCHO = ['Bom', 'Sujo', 'Molhado', 'Danificado'];

export const TIPOS_SOBRA = {
  medida: 'Medida',
  estimada: 'Estimada',
  nao_verificada: 'Não verificada',
};

export const TIPOS_MOVIMENTACAO = {
  entrada: 'Entrada',
  saida: 'Saída',
  peso: 'Novo peso',
};

/** Por que um período não foi calculado. */
export const MOTIVOS = {
  sem_lancamentos: 'Ainda não há lançamento neste lote.',
  falta_proxima_leitura: 'Falta a próxima leitura de sobra para fechar o período.',
  sobra_produto_anterior: 'A sobra do produto anterior ficou no cocho e se misturou com o produto novo.',
  sobra_inicial_desconhecida: 'A sobra no início do período não foi verificada.',
  cocho_vazio_sem_fornecimento: 'O cocho estava vazio e não há fornecimento lançado no período.',
  quantidade_ausente: 'Há um fornecimento sem quantidade.',
  sem_duracao: 'Os dois lançamentos têm a mesma data e hora.',
  sem_animais: 'Falta a quantidade de animais no período.',
  antes_do_lote: 'O período começa antes da data de início cadastrada no lote.',
  sobra_maior_que_saldo: 'A sobra informada é maior do que havia no cocho.',
  perda_maior_que_saldo: 'A perda informada é maior do que havia no cocho.',
  animais_negativos: 'As saídas de animais passam da quantidade do lote.',
  movimentacao_antes_do_inicio: 'Há movimentação anterior à data de início do lote.',
};

/** Observações que acompanham um consumo calculado. */
export const AVISOS = {
  sem_peso: 'Dados incompletos: falta o peso médio para calcular por peso vivo.',
  sobra_estimada: 'A sobra foi estimada a olho, sem pesar.',
  meta_mudou: 'A meta mudou durante o período. Foi usada a que valia na data final.',
  resto_produto_anterior: 'Pode haver resto do produto anterior misturado neste período.',
};

export const NOME_SITUACAO = {
  estimado: 'Consumo estimado',
  aparente: 'Consumo aparente (estimativa)',
  incompleto: 'Dados incompletos',
  inconsistente: 'Dados inconsistentes',
};

export const NOME_POSICAO = {
  dentro: 'Dentro da faixa cadastrada',
  abaixo: 'Fora da faixa: abaixo do mínimo cadastrado',
  acima: 'Fora da faixa: acima do máximo cadastrado',
};

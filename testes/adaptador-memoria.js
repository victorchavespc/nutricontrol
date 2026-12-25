// Substitui o IndexedDB nos testes. Copia os objetos na entrada e na saída,
// como o banco de verdade, e grava tudo ou nada.
export function adaptadorMemoria() {
  let tabelas = new Map();
  const loja = (origem, nome) => {
    if (!origem.has(nome)) origem.set(nome, new Map());
    return origem.get(nome);
  };
  return {
    falharNaGravacao: false,
    async lerTodos(tabela) {
      return [...loja(tabelas, tabela).values()].map((r) => structuredClone(r));
    },
    async lerUm(tabela, id) {
      return structuredClone(loja(tabelas, tabela).get(id));
    },
    async gravar(operacoes) {
      const copia = new Map([...tabelas].map(([nome, registros]) => [nome, new Map(registros)]));
      operacoes.forEach((o, i) => {
        if (this.falharNaGravacao && i === operacoes.length - 1) throw new Error('falha simulada');
        const destino = loja(copia, o.tabela);
        if (o.limpar) destino.clear();
        else if (o.apagar) destino.delete(o.apagar);
        else destino.set(o.gravar.id, structuredClone(o.gravar));
      });
      tabelas = copia;
    },
  };
}

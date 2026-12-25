// Leitura e escrita de números e datas no padrão brasileiro. Funções puras.

/**
 * Lê um número digitado com vírgula decimal ("1.234,5" ou "4,5").
 * Devolve null se estiver vazio e NaN se não der para ter certeza do valor:
 * "1.500" pode ser mil e quinhentos ou um e meio, então é recusado.
 */
export function lerDecimal(texto) {
  const t = String(texto ?? '').replace(/\s/g, '');
  if (t === '') return null;
  if (/^\d+(,\d+)?$/.test(t)) return Number(t.replace(',', '.'));
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(t)) return Number(t.replaceAll('.', '').replace(',', '.'));
  // Teclado de celular em outro idioma mostra ponto no lugar da vírgula.
  if (/^\d+\.\d+$/.test(t) && !/^\d{1,3}\.\d{3}$/.test(t)) return Number(t);
  return NaN;
}

/** Lê um número inteiro. Aqui "1.500" só pode ser mil e quinhentos. */
export function lerInteiro(texto) {
  const t = String(texto ?? '').replace(/\s/g, '');
  if (t === '') return null;
  if (/^\d+$/.test(t)) return Number(t);
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replaceAll('.', ''));
  return NaN;
}

export function numero(valor, casas = 1) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return '-';
  const arredondado = Number(valor.toFixed(casas));
  return (Object.is(arredondado, -0) ? 0 : arredondado).toLocaleString('pt-BR', {
    maximumFractionDigits: casas,
  });
}

/** Para preencher campos: sem ponto de milhar e sem perder casas decimais. */
export function numeroParaCampo(valor) {
  return typeof valor === 'number' && Number.isFinite(valor) ? String(valor).replace('.', ',') : '';
}

export const kg = (valor) => `${numero(valor, 2)} kg`;

export function percentualComSinal(valor) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return '-';
  const texto = numero(valor, 1);
  return `${valor > 0 && texto !== '0' ? '+' : ''}${texto}%`;
}

const doisDigitos = (n) => String(n).padStart(2, '0');

export function data(iso) {
  const d = new Date(iso);
  return `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function diaEMes(iso) {
  return data(iso).slice(0, 5);
}

export function hora(iso) {
  const d = new Date(iso);
  return `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
}

export const dataHora = (iso) => `${data(iso)} ${hora(iso)}`;

/** Valor para <input type="datetime-local">, no horário do aparelho. */
export function paraCampoDataHora(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}T${hora(iso)}`;
}

/** Volta do campo para ISO. Devolve null se estiver vazio ou inválido. */
export function deCampoDataHora(texto) {
  const d = new Date(texto);
  return texto && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
}

/** 2 -> "2 dias"; 1.5 -> "1 dia e 12 h"; 0.25 -> "6 h". */
export function duracao(dias) {
  const horas = Math.round(dias * 24);
  if (horas < 1) return 'menos de 1 h';
  const d = Math.floor(horas / 24);
  const h = horas % 24;
  const partes = [];
  if (d) partes.push(`${d} ${d === 1 ? 'dia' : 'dias'}`);
  if (h) partes.push(`${h} h`);
  return partes.join(' e ');
}

/** "hoje", "ontem" ou "há 5 dias", contando dias do calendário. */
export function haQuantoTempo(iso, agora) {
  const meiaNoite = (v) => new Date(v).setHours(0, 0, 0, 0);
  const dias = Math.round((meiaNoite(agora) - meiaNoite(iso)) / 86400000);
  if (dias <= 0) return 'hoje';
  return dias === 1 ? 'ontem' : `há ${dias} dias`;
}

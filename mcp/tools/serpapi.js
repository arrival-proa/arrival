const ENDERECO = 'https://serpapi.com/search.json';
const TEMPO_LIMITE_MS = 35000;

export function usarDadosDeExemplo() {
  return process.env.USE_MOCK !== 'false' || !process.env.SERPAPI_KEY;
}

export async function consultarSerpApi(parametros) {
  const url = new URL(ENDERECO);
  const todos = { hl: 'pt-br', gl: 'br', currency: 'BRL', ...parametros, api_key: process.env.SERPAPI_KEY };
  Object.entries(todos).forEach(([chave, valor]) => {
    if (valor !== undefined && valor !== null && valor !== '') url.searchParams.set(chave, String(valor));
  });

  const resposta = await fetch(url, { signal: AbortSignal.timeout(TEMPO_LIMITE_MS) });
  if (!resposta.ok) throw new Error(`SerpApi respondeu ${resposta.status}`);
  const corpo = await resposta.json();
  if (corpo.error) throw new Error(`SerpApi: ${corpo.error}`);
  return corpo;
}

export async function comReserva(buscarDeVerdade, gerarExemplo) {
  if (usarDadosDeExemplo()) return gerarExemplo();
  try {
    const lista = await buscarDeVerdade();
    return lista.length ? lista : gerarExemplo();
  } catch (erro) {
    console.error('[serpapi]', erro.message);
    return gerarExemplo();
  }
}

export const POR_PAGINA = 6;

export function filtrarPorPreco(lista, precoMaximo) {
  if (!precoMaximo) return lista;
  const dentro = lista.filter((item) => item.preco == null || item.preco <= precoMaximo);
  return dentro.length ? dentro : lista;
}

export function ordenarComVariedade(lista) {
  const porPreco = [...lista].sort((a, b) => (a.preco ?? Infinity) - (b.preco ?? Infinity));
  if (porPreco.length <= POR_PAGINA) return porPreco;
  const comPreco = porPreco.filter((item) => item.preco != null);
  const escolhidos = new Set([porPreco[0], comPreco.at(-1) ?? porPreco.at(-1)]);
  const melhorNota = [...porPreco].sort((a, b) => (b.nota ?? 0) - (a.nota ?? 0))[0];
  if (melhorNota) escolhidos.add(melhorNota);
  const local = porPreco.find((item) => item.negocioLocal && !escolhidos.has(item));
  if (local) escolhidos.add(local);
  const passo = (porPreco.length - 1) / (POR_PAGINA - 1);
  for (let posicao = 0; escolhidos.size < POR_PAGINA && posicao < POR_PAGINA; posicao += 1) {
    escolhidos.add(porPreco[Math.round(posicao * passo)]);
  }
  porPreco.forEach((item) => {
    if (escolhidos.size < POR_PAGINA) escolhidos.add(item);
  });
  const primeiraPagina = porPreco.filter((item) => escolhidos.has(item));
  return [...primeiraPagina, ...porPreco.filter((item) => !escolhidos.has(item))];
}

export function paginar(lista, pagina = 1) {
  const inicio = (Math.max(1, Number(pagina) || 1) - 1) * POR_PAGINA;
  return lista.slice(inicio, inicio + POR_PAGINA);
}

export function numeroDe(texto) {
  if (typeof texto === 'number') return texto;
  const limpo = String(texto ?? '')
    .replace(/[^\d,.-]/g, '')
    .replace(/\.(?=\d{3})/g, '')
    .replace(',', '.');
  const valor = Number.parseFloat(limpo);
  return Number.isFinite(valor) ? valor : null;
}

export function sementeDe(...partes) {
  return [...partes.join('|')].reduce((soma, letra) => (soma * 31 + letra.charCodeAt(0)) >>> 0, 7);
}

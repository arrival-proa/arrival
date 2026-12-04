const ENDERECO = 'https://serpapi.com/search.json';
const TEMPO_LIMITE_MS = 12000;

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

export function filtrarPorPreco(lista, precoMaximo) {
  if (!precoMaximo) return lista;
  return lista.filter((item) => item.preco == null || item.preco <= precoMaximo);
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

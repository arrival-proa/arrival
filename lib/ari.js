import { generateText } from 'ai';
import { montarPrompt, NOMES_DAS_ETAPAS } from '../mcp/prompt.js';

const TEMPO_MAXIMO_MS = 80000;

export const ETAPAS = ['voos', 'hospedagem', 'restaurantes', 'experiencias', 'fim'];

export const FERRAMENTA_DA_ETAPA = {
  voos: 'buscar_voos',
  hospedagem: 'buscar_hoteis',
  restaurantes: 'buscar_restaurantes',
  experiencias: 'buscar_experiencias',
};

export function proximaEtapa(etapa, estado) {
  const decididas = estado?.selecoes ?? {};
  const seguinte = ETAPAS.slice(ETAPAS.indexOf(etapa) + 1).find(
    (proxima) => proxima === 'fim' || !decididas[proxima],
  );
  return seguinte ?? 'fim';
}

export function etapaDaFerramenta(nome) {
  return Object.keys(FERRAMENTA_DA_ETAPA).find((etapa) => FERRAMENTA_DA_ETAPA[etapa] === nome) ?? null;
}

export function estadoInicial() {
  return { selecoes: {} };
}

export function formatarReais(valor) {
  return valor == null
    ? 'preço não informado'
    : Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
}

export const ETAPAS_COM_VARIAS_ESCOLHAS = ['restaurantes', 'experiencias'];

export function cardsDaEscolha(escolha) {
  if (!escolha || escolha.pulada) return [];
  return escolha.cards ?? (escolha.card ? [escolha.card] : []);
}

export function resumirEstado(estado) {
  const linhas = ETAPAS.slice(0, 4).map((etapa) => {
    const escolha = estado?.selecoes?.[etapa];
    if (!escolha) return `- ${NOMES_DAS_ETAPAS[etapa]}: ainda não escolhido`;
    if (escolha.pulada) return `- ${NOMES_DAS_ETAPAS[etapa]}: pulado`;
    const nomes = cardsDaEscolha(escolha)
      .map((card) => `${card.titulo}, ${formatarReais(card.preco)}`)
      .join('; ');
    const detalhes = escolha.busca ? ` (busca: ${JSON.stringify(escolha.busca)})` : '';
    return `- ${NOMES_DAS_ETAPAS[etapa]}: ${nomes}${detalhes}`;
  });
  const total = custoTotal(estado);
  const orcamento = estado?.orcamento
    ? `\n- Orçamento total informado: ${formatarReais(estado.orcamento)}. Ainda sobram ${formatarReais(estado.orcamento - total)}. Use esse valor como preço máximo nas buscas.`
    : '\n- A pessoa não informou orçamento.';
  return `${linhas.join('\n')}\n- Total escolhido até agora: ${formatarReais(total)}${orcamento}`;
}

export function custoTotal(estado) {
  return Object.values(estado?.selecoes ?? {}).reduce(
    (soma, escolha) =>
      soma + cardsDaEscolha(escolha).reduce((parcial, card) => parcial + (Number(card.preco) || 0), 0),
    0,
  );
}

const PADRAO_DE_VALOR = /(r\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)\s*(mil\b|k\b)?\s*(reais)?/gi;

export function lerOrcamento(texto) {
  let valor = null;
  for (const achado of String(texto ?? '').matchAll(PADRAO_DE_VALOR)) {
    const [, cifrao, numero, mil, reais] = achado;
    const antes = texto.slice(Math.max(0, achado.index - 25), achado.index).toLowerCase();
    const temContexto = /orçamento|orcamento|gastar|gastando|budget/.test(antes);
    if (!cifrao && !mil && !reais && !temContexto) continue;
    let numeroLido = Number(numero.replace(/\./g, '').replace(',', '.'));
    if (mil) numeroLido *= 1000;
    if (numeroLido >= 100) valor = numeroLido;
  }
  return valor;
}

function avisoDeOrcamento(estado) {
  if (!estado?.orcamento) return '';
  const sobra = estado.orcamento - custoTotal(estado);
  if (sobra < 0) {
    return ` Atenção: com as escolhas até agora você passou ${formatarReais(-sobra)} do orçamento de ${formatarReais(estado.orcamento)}.`;
  }
  return ` Do seu orçamento de ${formatarReais(estado.orcamento)}, ainda sobram ${formatarReais(sobra)}.`;
}

export function marcarOrcamento(cards, estado) {
  if (!estado?.orcamento) return cards;
  const sobra = estado.orcamento - custoTotal(estado);
  return cards.map((card) => {
    if (card.preco == null) return card;
    const excesso = Math.round(Number(card.preco) - sobra);
    return { ...card, acimaDoOrcamento: excesso > 0 ? excesso : 0, dentroDoOrcamento: excesso <= 0 };
  });
}

function lerResultado(saida) {
  const texto = saida?.content?.find?.((parte) => parte.type === 'text')?.text;
  if (!texto) return [];
  try {
    const lista = JSON.parse(texto);
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

function semMarkdown(texto) {
  return String(texto ?? '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/^#+\s*/gm, '')
    .trim();
}

function nomeCurto(card) {
  return String(card.titulo ?? '').split(' · ')[0];
}

export function textoDosCards(cards, etapa, estado) {
  if (!cards.length) {
    return 'Não encontrei opções com esses dados. Quer tentar outras datas, outro aeroporto ou outro orçamento?';
  }
  const orcamento = avisoDeOrcamento(estado);
  const acima = cards.filter((card) => card.acimaDoOrcamento).length;
  let alerta = '';
  if (acima === cards.length)
    alerta = ' Todas passam do que resta do orçamento, e isso está marcado nos cards.';
  else if (acima === 1) alerta = ' 1 opção passa do que resta do orçamento e está marcada no card.';
  else if (acima > 1)
    alerta = ` ${acima} opções passam do que resta do orçamento e estão marcadas nos cards.`;
  const comPreco = cards.filter((card) => card.preco != null);
  const barato = comPreco.sort((a, b) => a.preco - b.preco)[0];
  const maisBarato = barato
    ? ` A mais em conta é ${nomeCurto(barato)}, por ${formatarReais(barato.preco)}.`
    : '';
  if (etapa === 'voos') {
    const verde = cards
      .filter((card) => card.co2DiferencaPct < 0)
      .sort((a, b) => a.co2DiferencaPct - b.co2DiferencaPct)[0];
    const carbono = verde
      ? ` O voo da ${nomeCurto(verde)} emite ${Math.abs(verde.co2DiferencaPct)}% menos CO₂ que a média da rota.`
      : '';
    return `Encontrei ${cards.length} opções de voo.${maisBarato}${carbono}${orcamento}${alerta} Escolha uma nos cards para seguirmos para a hospedagem.`;
  }
  if (etapa === 'hospedagem') {
    return `Encontrei ${cards.length} opções de hospedagem.${maisBarato}${orcamento}${alerta} Escolha uma para seguirmos para os restaurantes.`;
  }
  const nome = etapa === 'restaurantes' ? 'restaurantes' : 'experiências';
  return `Separei ${cards.length} opções de ${nome}.${orcamento}${alerta} Você pode escolher mais de uma nos cards e depois tocar em Continuar, ou pular esta etapa.`;
}

export async function responder({
  modelo,
  ferramentas,
  historico,
  estado,
  etapa,
  hoje,
  buscarAgora = false,
  tempoMaximo = TEMPO_MAXIMO_MS,
}) {
  const ferramentaDaEtapa = FERRAMENTA_DA_ETAPA[etapa];
  const forcar = buscarAgora && ferramentaDaEtapa && ferramentas[ferramentaDaEtapa];
  const permitidas = etapa === 'fim' ? Object.values(FERRAMENTA_DA_ETAPA) : [FERRAMENTA_DA_ETAPA[etapa]];
  const inicio = Date.now();
  const tempos = [];
  let resultado;
  try {
    resultado = await generateText({
      model: modelo,
      system: montarPrompt({ hoje, etapa, resumo: resumirEstado(estado) }),
      messages: historico,
      tools: ferramentas,
      activeTools: permitidas.filter((nome) => ferramentas[nome]),
      toolChoice: forcar ? { type: 'tool', toolName: ferramentaDaEtapa } : 'auto',
      stopWhen: ({ steps }) => steps.length >= 2 || steps.some((passo) => passo.toolCalls?.length),
      providerOptions: String(modelo.modelId ?? '').startsWith('gemini-3')
        ? { google: { thinkingConfig: { thinkingLevel: 'low' } } }
        : undefined,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(tempoMaximo),
      onStepFinish: () => tempos.push(Date.now() - inicio),
    });
  } catch (erro) {
    const detalhe = `passos em ms: ${tempos.join(', ') || 'nenhum'}; total ${Date.now() - inicio}`;
    const comTempo = new Error(`${erro?.message ?? erro} (${detalhe})`, { cause: erro });
    comTempo.name = erro?.name ?? 'Error';
    throw comTempo;
  }

  const resultados = resultado.steps.flatMap((passo) => passo.toolResults ?? []);
  const cards = marcarOrcamento(
    resultados.flatMap((item) => lerResultado(item.output ?? item.result)).slice(0, 6),
    estado,
  );
  const chamadas = resultado.steps.flatMap((passo) => passo.toolCalls ?? []);
  const ultima = resultados.at(-1) ?? chamadas.at(-1);
  const busca = ultima?.input ?? ultima?.args ?? null;
  const etapaDosCards = ultima ? etapaDaFerramenta(ultima.toolName) : null;
  const texto = ultima
    ? textoDosCards(cards, etapaDosCards, estado)
    : semMarkdown(resultado.text) || 'Pode me contar um pouco mais?';

  return { texto, cards, busca, etapaDosCards, buscasFeitas: resultados.length };
}

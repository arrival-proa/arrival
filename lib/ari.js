import { generateText } from 'ai';
import { montarPrompt, NOMES_DAS_ETAPAS } from '../mcp/prompt.js';

const TEMPO_MAXIMO_MS = 80000;

export const ETAPAS = ['voos', 'hospedagem', 'restaurantes', 'experiencias', 'fim'];

const FERRAMENTA_DA_ETAPA = {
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

function formatarReais(valor) {
  return valor == null
    ? 'preço não informado'
    : Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
}

export function resumirEstado(estado) {
  const linhas = ETAPAS.slice(0, 4).map((etapa) => {
    const escolha = estado?.selecoes?.[etapa];
    if (!escolha) return `- ${NOMES_DAS_ETAPAS[etapa]}: ainda não escolhido`;
    if (escolha.pulada) return `- ${NOMES_DAS_ETAPAS[etapa]}: pulado`;
    const { card, busca } = escolha;
    const detalhes = busca ? ` (busca: ${JSON.stringify(busca)})` : '';
    return `- ${NOMES_DAS_ETAPAS[etapa]}: ${card.titulo}, ${formatarReais(card.preco)}${detalhes}`;
  });
  const total = custoTotal(estado);
  return `${linhas.join('\n')}\n- Total escolhido até agora: ${formatarReais(total)}`;
}

export function custoTotal(estado) {
  return Object.values(estado?.selecoes ?? {}).reduce(
    (soma, escolha) => soma + (Number(escolha?.card?.preco) || 0),
    0,
  );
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

function nomeCurto(card) {
  return String(card.titulo ?? '').split(' · ')[0];
}

function textoDosCards(cards, etapa) {
  if (!cards.length) {
    return 'Não encontrei opções com esses dados. Quer tentar outras datas, outro aeroporto ou outro orçamento?';
  }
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
    return `Encontrei ${cards.length} opções de voo.${maisBarato}${carbono} Escolha uma nos cards para seguirmos para a hospedagem.`;
  }
  if (etapa === 'hospedagem') {
    return `Encontrei ${cards.length} opções de hospedagem.${maisBarato} Escolha uma para seguirmos para os restaurantes.`;
  }
  const nome = etapa === 'restaurantes' ? 'restaurantes' : 'experiências';
  return `Separei ${cards.length} opções de ${nome}. Escolha uma nos cards ou pule esta etapa.`;
}

export async function responder({ modelo, ferramentas, historico, estado, etapa, hoje }) {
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
      stopWhen: ({ steps }) => steps.length >= 2 || steps.some((passo) => passo.toolResults?.length),
      providerOptions: { google: { thinkingConfig: { thinkingLevel: 'low' } } },
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(TEMPO_MAXIMO_MS),
      onStepFinish: () => tempos.push(Date.now() - inicio),
    });
  } catch (erro) {
    erro.message = `${erro.message} (passos em ms: ${tempos.join(', ') || 'nenhum'}; total ${Date.now() - inicio})`;
    throw erro;
  }

  const resultados = resultado.steps.flatMap((passo) => passo.toolResults ?? []);
  const cards = resultados.flatMap((item) => lerResultado(item.output ?? item.result)).slice(0, 6);
  const ultima = resultados.at(-1);
  const busca = ultima?.input ?? ultima?.args ?? null;
  const etapaDosCards = ultima ? etapaDaFerramenta(ultima.toolName) : null;
  const texto = ultima
    ? textoDosCards(cards, etapaDosCards)
    : resultado.text?.trim() || 'Pode me contar um pouco mais?';

  return { texto, cards, busca, etapaDosCards, buscasFeitas: resultados.length };
}

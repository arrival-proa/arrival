import { generateText, stepCountIs } from 'ai';
import { montarPrompt, NOMES_DAS_ETAPAS } from '../mcp/prompt.js';

const TEMPO_MAXIMO_MS = 48000;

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
  return valor == null ? 'preço não informado' : `R$ ${Number(valor).toFixed(2).replace('.', ',')}`;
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

export async function responder({ modelo, ferramentas, historico, estado, etapa, hoje }) {
  const permitidas = etapa === 'fim' ? Object.values(FERRAMENTA_DA_ETAPA) : [FERRAMENTA_DA_ETAPA[etapa]];
  const resultado = await generateText({
    model: modelo,
    system: montarPrompt({ hoje, etapa, resumo: resumirEstado(estado) }),
    messages: historico,
    tools: ferramentas,
    activeTools: permitidas.filter((nome) => ferramentas[nome]),
    stopWhen: stepCountIs(3),
    prepareStep: ({ steps }) =>
      steps.some((passo) => passo.toolResults?.length) ? { toolChoice: 'none' } : undefined,
    providerOptions: { google: { thinkingConfig: { thinkingLevel: 'low' } } },
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(TEMPO_MAXIMO_MS),
  });

  const resultados = resultado.steps.flatMap((passo) => passo.toolResults ?? []);
  const cards = resultados.flatMap((item) => lerResultado(item.output ?? item.result)).slice(0, 6);
  const ultima = resultados.at(-1);
  const busca = ultima?.input ?? ultima?.args ?? null;
  const etapaDosCards = ultima ? etapaDaFerramenta(ultima.toolName) : null;
  const texto =
    resultado.text?.trim() ||
    (cards.length ? 'Encontrei estas opções. Qual você prefere?' : 'Pode me contar um pouco mais?');

  return { texto, cards, busca, etapaDosCards, buscasFeitas: resultados.length };
}

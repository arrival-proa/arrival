import { createMCPClient } from '@ai-sdk/mcp';
import { google } from '@ai-sdk/google';
import { tool } from 'ai';
import { supabaseAdmin, usuarioDaRequisicao, registrarErro, json } from '../lib/supabase.js';
import { ferramentas as ferramentasDoMcp } from '../mcp/ferramentas.js';
import { lerPedidoDeViagem } from '../lib/pedido.js';
import {
  responder,
  marcarOrcamento,
  textoDosCards,
  FERRAMENTA_DA_ETAPA,
  custoTotal,
  formatarReais,
  proximaEtapa,
  estadoInicial,
  lerOrcamento,
  ETAPAS,
  ETAPAS_COM_VARIAS_ESCOLHAS,
} from '../lib/ari.js';
import { NOMES_DAS_ETAPAS } from '../mcp/prompt.js';

const LIMITE_DO_TEXTO = 1000;
const MENSAGENS_NO_CONTEXTO = 16;

function enderecoDoMcp() {
  if (process.env.MCP_SERVER_URL) return process.env.MCP_SERVER_URL;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}/api/mcp`;
  return 'http://localhost:3000/api/mcp';
}

function dataDeHojeIso() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

function hojeEmBrasilia() {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

async function buscarOuCriarConversa(banco, usuario, conversaId, primeiraMensagem) {
  if (conversaId) {
    const { data } = await banco
      .from('conversas')
      .select('*')
      .eq('id', conversaId)
      .eq('usuario_id', usuario.id)
      .maybeSingle();
    if (data) return data;
  }

  const { data, error } = await banco
    .from('conversas')
    .insert({ usuario_id: usuario.id, titulo: primeiraMensagem.slice(0, 60), estado: estadoInicial() })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

function aplicarSelecao(estado, etapa, selecao) {
  const selecoes = { ...(estado.selecoes ?? {}) };
  if (selecao.pular) {
    selecoes[etapa] = { pulada: true };
    return { estado: { ...estado, selecoes }, texto: `Quero pular a etapa de ${NOMES_DAS_ETAPAS[etapa]}.` };
  }
  if (Array.isArray(selecao.cards) && ETAPAS_COM_VARIAS_ESCOLHAS.includes(etapa)) {
    const cards = selecao.cards.filter((card) => card?.titulo).slice(0, 8);
    selecoes[etapa] = { cards, busca: selecao.busca ?? null };
    const nomes = cards.map((card) => card.titulo).join(', ');
    return { estado: { ...estado, selecoes }, texto: `Escolhi: ${nomes}.` };
  }
  selecoes[etapa] = { card: selecao.card, busca: selecao.busca ?? null };
  return { estado: { ...estado, selecoes }, texto: `Escolhi: ${selecao.card.titulo}.` };
}

const TIPO_DA_ETAPA = {
  voo: 'voos',
  hotel: 'hospedagem',
  restaurante: 'restaurantes',
  experiencia: 'experiencias',
};

function cardsDaSelecao(selecao) {
  return selecao.cards ?? (selecao.card ? [selecao.card] : []);
}

function somarDias(dataIso, dias) {
  const data = new Date(`${dataIso}T12:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

function argumentosDaProximaBusca(estado, etapa) {
  const selecoes = estado.selecoes ?? {};
  const voo = selecoes.voos?.busca;
  const hospedagem = selecoes.hospedagem;
  const cidade = hospedagem?.busca?.local ?? voo?.cidadeDestino ?? null;
  if (etapa === 'hospedagem' && voo?.ida && voo?.cidadeDestino) {
    return {
      local: voo.cidadeDestino,
      entrada: voo.ida,
      saida: voo.volta ?? somarDias(voo.ida, 3),
      adultos: voo.adultos ?? 1,
    };
  }
  if (etapa === 'restaurantes' && cidade) {
    return { local: hospedagem?.card?.titulo ? `${hospedagem.card.titulo}, ${cidade}` : cidade };
  }
  if (etapa === 'experiencias' && cidade) return { local: cidade };
  return null;
}

function textoDaRevisao(estado) {
  const total = custoTotal(estado);
  const orcamento = Number(estado.orcamento) || 0;
  let situacao = '';
  if (orcamento && total <= orcamento) {
    situacao = ` O total estimado é ${formatarReais(total)}, dentro do seu orçamento de ${formatarReais(orcamento)}.`;
  } else if (orcamento) {
    situacao = ` O total estimado é ${formatarReais(total)}, ${formatarReais(total - orcamento)} acima do seu orçamento de ${formatarReais(orcamento)}.`;
  } else if (total) {
    situacao = ` O total estimado é ${formatarReais(total)}.`;
  }
  return `Tudo escolhido! Confira o resumo da viagem abaixo.${situacao} Se quiser trocar algo, é só me dizer. Se estiver tudo certo, toque em Gerar roteiro.`;
}

async function respostaSemIa(estado, etapa, argumentosProntos = null) {
  if (etapa === 'fim') return { texto: textoDaRevisao(estado), cards: [], busca: null, buscasFeitas: 0 };
  const argumentos = argumentosProntos ?? argumentosDaProximaBusca(estado, etapa);
  const ferramenta = ferramentasDoMcp.find((item) => item.nome === FERRAMENTA_DA_ETAPA[etapa]);
  const validos = argumentos && ferramenta?.parametros.safeParse(argumentos);
  if (!validos?.success) return null;
  const cards = marcarOrcamento(await ferramenta.executar(validos.data), estado);
  return {
    texto: textoDosCards(cards, etapa, estado),
    cards,
    busca: validos.data,
    etapaDosCards: etapa,
    buscasFeitas: 1,
  };
}

async function maisOpcoes(estado, etapa, pedido) {
  const etapaDaBusca = FERRAMENTA_DA_ETAPA[pedido?.etapa] ? pedido.etapa : etapa;
  const ferramenta = ferramentasDoMcp.find((item) => item.nome === FERRAMENTA_DA_ETAPA[etapaDaBusca]);
  const pagina = (Number(pedido?.busca?.pagina) || 1) + 1;
  const argumentos = ferramenta?.parametros.safeParse({ ...(pedido?.busca ?? {}), pagina });
  if (!argumentos?.success) return null;
  const cards = marcarOrcamento(await ferramenta.executar(argumentos.data), estado);
  const texto = cards.length
    ? textoDosCards(cards, etapaDaBusca, estado).replace(/^(Encontrei|Separei) /, 'Aqui estão mais ')
    : 'Essas eram todas as opções que encontrei para essa busca. Me diga algo mais específico (bairro, tipo, faixa de preço) e eu busco de novo.';
  return { texto, cards, busca: argumentos.data, etapa: etapaDaBusca };
}

const MODELOS_RESERVA = ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-2.5-flash'];

function ehTempoEsgotado(erro) {
  return /timeout|abort/i.test(`${erro?.name} ${erro?.cause?.name} ${erro?.message}`);
}

function ferramentasLocais() {
  return Object.fromEntries(
    ferramentasDoMcp.map(({ nome, descricao, parametros, executar }) => [
      nome,
      tool({
        description: descricao,
        inputSchema: parametros,
        execute: async (args) => ({
          content: [{ type: 'text', text: JSON.stringify(await executar(args)) }],
        }),
      }),
    ]),
  );
}

async function abrirFerramentas() {
  try {
    const cliente = await Promise.race([
      createMCPClient({
        transport: {
          type: 'http',
          url: enderecoDoMcp(),
          headers: { Authorization: `Bearer ${process.env.MCP_SERVER_TOKEN}` },
        },
      }),
      new Promise((_, falhar) => setTimeout(() => falhar(new Error('MCP sem resposta')), 8000)),
    ]);
    return { ferramentas: await cliente.tools(), fechar: () => cliente.close() };
  } catch (erro) {
    await registrarErro('mcp', erro);
    return { ferramentas: ferramentasLocais(), fechar: async () => {} };
  }
}

async function salvarMensagem(banco, conversaId, autor, texto, dados = null) {
  const { error } = await banco
    .from('mensagens')
    .insert({ conversa_id: conversaId, autor, texto: texto.slice(0, 8000), dados });
  if (error) throw error;
}

export async function POST(request) {
  const usuario = await usuarioDaRequisicao(request);
  if (!usuario) return json({ erro: 'Faça login para conversar com a Ari.' }, 401);

  let entrada;
  try {
    entrada = await request.json();
  } catch {
    return json({ erro: 'Pedido inválido.' }, 400);
  }

  const mensagem = String(entrada.mensagem ?? '')
    .trim()
    .slice(0, LIMITE_DO_TEXTO);
  const selecao = entrada.selecao ?? null;
  const pedidoDeMais = entrada.maisOpcoes ?? null;
  if (!mensagem && !selecao && !pedidoDeMais) return json({ erro: 'Escreva uma mensagem.' }, 400);
  const selecaoValida =
    selecao?.pular || selecao?.card?.titulo || selecao?.cards?.some?.((card) => card?.titulo);
  if (selecao && !selecaoValida) return json({ erro: 'Escolha inválida.' }, 400);

  const banco = supabaseAdmin();

  try {
    const conversa = await buscarOuCriarConversa(
      banco,
      usuario,
      entrada.conversaId,
      mensagem || 'Nova viagem',
    );
    if (conversa.estado?.viagemId) {
      return json(
        {
          erro: 'Este roteiro já foi gerado e está salvo no Histórico. Revisar um roteiro com a Ari é um recurso dos planos pagos, que chega em breve. Para planejar outra viagem, comece uma nova conversa.',
          roteiroFechado: true,
        },
        409,
      );
    }

    let estado = conversa.estado ?? estadoInicial();
    let etapa = ETAPAS.includes(conversa.etapa_atual) ? conversa.etapa_atual : 'voos';
    let textoDoUsuario = mensagem;
    const orcamento = lerOrcamento(mensagem);
    if (orcamento) estado = { ...estado, orcamento };

    if (selecao && !selecao.pular && etapa !== 'fim') {
      const deOutraEtapa = cardsDaSelecao(selecao).some(
        (card) => card?.tipo && TIPO_DA_ETAPA[card.tipo] !== etapa,
      );
      if (deOutraEtapa) {
        return json(
          { erro: 'Essa opção é de uma etapa que já passou. Escolha entre as opções mais recentes.' },
          400,
        );
      }
    }

    if (pedidoDeMais) textoDoUsuario = 'Quero ver outras opções.';

    if (selecao) {
      const aplicada = aplicarSelecao(estado, etapa, selecao);
      estado = aplicada.estado;
      textoDoUsuario = aplicada.texto;
      etapa = proximaEtapa(etapa, estado);
    }

    await salvarMensagem(banco, conversa.id, 'usuario', textoDoUsuario, selecao ? { selecao: true } : null);

    const { data: buscasRestantes } = await banco.rpc('buscas_disponiveis', { p_usuario: usuario.id });
    if ((etapa !== 'fim' || pedidoDeMais) && (buscasRestantes ?? 0) <= 0) {
      const aviso =
        'Você usou todas as buscas do seu plano neste período. Veja os planos para continuar planejando, ou volte no próximo mês.';
      await salvarMensagem(banco, conversa.id, 'ari', aviso, { etapa, limite: true });
      await banco.from('conversas').update({ etapa_atual: etapa, estado }).eq('id', conversa.id);
      return json({
        conversaId: conversa.id,
        titulo: conversa.titulo,
        etapa,
        estado,
        limite: true,
        mensagem: { texto: aviso, cards: [] },
      });
    }

    if (pedidoDeMais) {
      const extra = await maisOpcoes(estado, etapa, pedidoDeMais);
      if (!extra) return json({ erro: 'Não consegui repetir essa busca. Me diga o que você procura.' }, 400);
      await banco.rpc('registrar_buscas', { p_usuario: usuario.id, p_quantidade: 1 });
      await salvarMensagem(banco, conversa.id, 'ari', extra.texto, {
        etapa: extra.etapa,
        cards: extra.cards,
        busca: extra.busca,
      });
      await banco.from('conversas').update({ etapa_atual: extra.etapa, estado }).eq('id', conversa.id);
      return json({
        conversaId: conversa.id,
        titulo: conversa.titulo,
        etapa: extra.etapa,
        estado,
        buscasRestantes: Math.max((buscasRestantes ?? 0) - 1, 0),
        mensagem: { texto: extra.texto, cards: extra.cards, busca: extra.busca },
      });
    }

    const { data: anteriores } = await banco
      .from('mensagens')
      .select('autor, texto')
      .eq('conversa_id', conversa.id)
      .order('criado_em', { ascending: false })
      .limit(MENSAGENS_NO_CONTEXTO);

    const historico = (anteriores ?? [])
      .reverse()
      .map(({ autor, texto }) => ({ role: autor === 'usuario' ? 'user' : 'assistant', content: texto }));

    const pedido = !selecao && etapa === 'voos' ? lerPedidoDeViagem(mensagem, dataDeHojeIso()) : null;
    let resposta = null;
    if (selecao) resposta = await respostaSemIa(estado, etapa);
    else if (pedido) resposta = await respostaSemIa(estado, etapa, pedido);
    if (!resposta) {
      const { ferramentas, fechar } = await abrirFerramentas();
      const modelos = [...new Set([process.env.GEMINI_MODEL || 'gemini-3.5-flash', ...MODELOS_RESERVA])];
      let ultimoErro;
      try {
        const inicio = Date.now();
        for (const nomeDoModelo of modelos) {
          const restante = 80000 - (Date.now() - inicio);
          if (restante < 8000) break;
          try {
            resposta = await responder({
              modelo: google(nomeDoModelo),
              ferramentas,
              historico,
              buscarAgora: Boolean(selecao),
              estado,
              etapa,
              hoje: hojeEmBrasilia(),
              tempoMaximo: Math.min(35000, restante),
            });
            break;
          } catch (erro) {
            ultimoErro = erro;
            await registrarErro(`gemini ${nomeDoModelo}`, erro);
          }
        }
      } finally {
        await fechar();
      }
      if (!resposta) throw ultimoErro;
    }

    if (etapa === 'fim' && resposta.etapaDosCards && resposta.cards.length) {
      etapa = resposta.etapaDosCards;
    }

    if (resposta.buscasFeitas) {
      await banco.rpc('registrar_buscas', { p_usuario: usuario.id, p_quantidade: resposta.buscasFeitas });
    }

    await salvarMensagem(banco, conversa.id, 'ari', resposta.texto, {
      etapa,
      cards: resposta.cards,
      busca: resposta.busca,
    });
    await banco.from('conversas').update({ etapa_atual: etapa, estado }).eq('id', conversa.id);

    return json({
      conversaId: conversa.id,
      titulo: conversa.titulo,
      etapa,
      estado,
      buscasRestantes: Math.max((buscasRestantes ?? 0) - resposta.buscasFeitas, 0),
      mensagem: { texto: resposta.texto, cards: resposta.cards, busca: resposta.busca },
    });
  } catch (erro) {
    if (ehTempoEsgotado(erro)) {
      await registrarErro('tempo', erro);
      return json({ erro: 'A busca demorou mais que o normal. Tente de novo em instantes.' }, 504);
    }
    const origem = /gemini|google|generativelanguage|model/i.test(erro?.message ?? '') ? 'gemini' : 'outro';
    await registrarErro(origem, erro);
    return json({ erro: 'A Ari teve um problema para responder. Tente de novo em instantes.' }, 502);
  }
}

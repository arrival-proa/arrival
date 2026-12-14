import { createMCPClient } from '@ai-sdk/mcp';
import { google } from '@ai-sdk/google';
import { supabaseAdmin, usuarioDaRequisicao, registrarErro, json } from '../lib/supabase.js';
import { responder, proximaEtapa, estadoInicial, ETAPAS } from '../lib/ari.js';
import { NOMES_DAS_ETAPAS } from '../mcp/prompt.js';

const LIMITE_DO_TEXTO = 1000;
const MENSAGENS_NO_CONTEXTO = 16;

function enderecoDoMcp() {
  if (process.env.MCP_SERVER_URL) return process.env.MCP_SERVER_URL;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}/api/mcp`;
  return 'http://localhost:3000/api/mcp';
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
  selecoes[etapa] = { card: selecao.card, busca: selecao.busca ?? null };
  return { estado: { ...estado, selecoes }, texto: `Escolhi: ${selecao.card.titulo}.` };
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
  if (!mensagem && !selecao) return json({ erro: 'Escreva uma mensagem.' }, 400);
  if (selecao && !selecao.pular && !selecao.card?.titulo) return json({ erro: 'Escolha inválida.' }, 400);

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

    if (selecao) {
      const aplicada = aplicarSelecao(estado, etapa, selecao);
      estado = aplicada.estado;
      textoDoUsuario = aplicada.texto;
      etapa = proximaEtapa(etapa, estado);
    }

    await salvarMensagem(banco, conversa.id, 'usuario', textoDoUsuario, selecao ? { selecao: true } : null);

    const { data: buscasRestantes } = await banco.rpc('buscas_disponiveis', { p_usuario: usuario.id });
    if (etapa !== 'fim' && (buscasRestantes ?? 0) <= 0) {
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

    const { data: anteriores } = await banco
      .from('mensagens')
      .select('autor, texto')
      .eq('conversa_id', conversa.id)
      .order('criado_em', { ascending: false })
      .limit(MENSAGENS_NO_CONTEXTO);

    const historico = (anteriores ?? [])
      .reverse()
      .map(({ autor, texto }) => ({ role: autor === 'usuario' ? 'user' : 'assistant', content: texto }));

    const clienteMcp = await createMCPClient({
      transport: {
        type: 'http',
        url: enderecoDoMcp(),
        headers: { Authorization: `Bearer ${process.env.MCP_SERVER_TOKEN}` },
      },
    });

    let resposta;
    try {
      resposta = await responder({
        modelo: google(process.env.GEMINI_MODEL || 'gemini-3.5-flash'),
        ferramentas: await clienteMcp.tools(),
        historico,
        estado,
        etapa,
        hoje: hojeEmBrasilia(),
      });
    } finally {
      await clienteMcp.close();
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
    if (/timeout|abort/i.test(`${erro?.name} ${erro?.cause?.name} ${erro?.message}`)) {
      await registrarErro('tempo', erro);
      return json({ erro: 'A busca demorou mais que o normal. Tente de novo em instantes.' }, 504);
    }
    const origem = /gemini|google|generativelanguage|model/i.test(erro?.message ?? '') ? 'gemini' : 'outro';
    await registrarErro(origem, erro);
    return json({ erro: 'A Ari teve um problema para responder. Tente de novo em instantes.' }, 502);
  }
}

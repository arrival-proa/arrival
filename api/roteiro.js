import { google } from '@ai-sdk/google';
import { supabaseAdmin, usuarioDaRequisicao, registrarErro, json } from '../lib/supabase.js';
import { dadosDaViagem, planoAutomatico, planoComIA, itensDoPlano } from '../lib/roteiro.js';

export async function POST(request) {
  const usuario = await usuarioDaRequisicao(request);
  if (!usuario) return json({ erro: 'Faça login para gerar o roteiro.' }, 401);

  const { conversaId } = await request.json().catch(() => ({}));
  if (!conversaId) return json({ erro: 'Conversa não informada.' }, 400);

  const banco = supabaseAdmin();
  const { data: conversa } = await banco
    .from('conversas')
    .select('*')
    .eq('id', conversaId)
    .eq('usuario_id', usuario.id)
    .maybeSingle();
  if (!conversa) return json({ erro: 'Conversa não encontrada.' }, 404);

  const estado = conversa.estado ?? {};
  if (estado.viagemId) return json({ erro: 'Este roteiro já foi gerado e está salvo no Histórico.' }, 409);
  const escolhidas = Object.values(estado.selecoes ?? {}).filter((item) => item && !item.pulada);
  if (!escolhidas.length)
    return json({ erro: 'Escolha pelo menos uma opção antes de gerar o roteiro.' }, 400);

  const viagem = dadosDaViagem(estado);

  let plano;
  try {
    plano = await planoComIA(google(process.env.GEMINI_MODEL || 'gemini-3.5-flash'), estado, viagem);
  } catch (erro) {
    await registrarErro('gemini', erro);
    plano = planoAutomatico(estado, viagem);
  }

  const linha = {
    usuario_id: usuario.id,
    conversa_id: conversa.id,
    titulo: viagem.titulo.slice(0, 120),
    destino: viagem.destino.slice(0, 120),
    data_ida: viagem.dataIda,
    data_volta: viagem.dataVolta,
    custo_total: viagem.custoTotal || null,
  };

  try {
    const { data: nova, error } = await banco.from('viagens').insert(linha).select('id').single();
    if (error) {
      if (error.hint === 'limite_roteiros' || /Limite de/.test(error.message)) {
        return json({ erro: 'Você chegou ao limite de roteiros do seu plano neste mês.' }, 429);
      }
      throw error;
    }
    const viagemId = nova.id;

    const itens = itensDoPlano(plano, estado, viagemId);
    if (itens.length) {
      const { error } = await banco.from('itens_viagem').insert(itens);
      if (error) throw error;
    }

    await banco
      .from('conversas')
      .update({ estado: { ...estado, viagemId } })
      .eq('id', conversa.id);
    await banco.from('mensagens').insert({
      conversa_id: conversa.id,
      autor: 'ari',
      texto: `Pronto! Seu roteiro para ${viagem.destino} está salvo no Histórico. Para planejar outra viagem, comece uma nova conversa.`,
      dados: { etapa: 'fim', roteiro: viagemId },
    });

    return json({ viagemId, titulo: linha.titulo });
  } catch (erro) {
    await registrarErro('banco', erro);
    return json({ erro: 'Não foi possível salvar o roteiro. Tente de novo.' }, 500);
  }
}

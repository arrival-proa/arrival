import { supabase } from './supabase.js';

export const LIMITE_DE_CONVERSAS = 10;

export async function listarConversas() {
  const { data, error } = await supabase
    .from('conversas')
    .select('id, titulo, etapa_atual, atualizado_em')
    .order('atualizado_em', { ascending: false })
    .limit(LIMITE_DE_CONVERSAS);
  if (error) throw error;
  return data ?? [];
}

export async function buscarConversa(id) {
  const { data, error } = await supabase
    .from('conversas')
    .select('id, titulo, etapa_atual, estado')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function buscarMensagens(conversaId) {
  const { data, error } = await supabase
    .from('mensagens')
    .select('id, autor, texto, dados, criado_em')
    .eq('conversa_id', conversaId)
    .order('criado_em', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function renomearConversa(id, titulo) {
  const { error } = await supabase
    .from('conversas')
    .update({ titulo: titulo.slice(0, 120) })
    .eq('id', id);
  if (error) throw error;
}

export async function excluirConversa(id) {
  const { error } = await supabase.from('conversas').delete().eq('id', id);
  if (error) throw error;
}

export function avisarQueConversasMudaram() {
  document.dispatchEvent(new CustomEvent('arrival:conversas'));
}

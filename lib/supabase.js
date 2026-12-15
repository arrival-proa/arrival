import { createClient } from '@supabase/supabase-js';

let cliente;

export function supabaseAdmin() {
  cliente ??= createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cliente;
}

export async function usuarioDaRequisicao(request) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await supabaseAdmin().auth.getUser(token);
  return error ? null : data.user;
}

export async function registrarErro(origem, erro) {
  const base = ['serpapi', 'gemini', 'banco', 'outro'].find((nome) => origem.startsWith(nome)) ?? 'outro';
  const mensagem = `${base === origem ? '' : `[${origem}] `}${erro?.message ?? erro}`.slice(0, 500);
  console.error(`[${origem}]`, mensagem);
  try {
    await supabaseAdmin().from('erros').insert({ origem: base, mensagem });
  } catch {}
}

export function json(corpo, status = 200) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

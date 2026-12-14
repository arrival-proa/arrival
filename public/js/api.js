import { supabase } from './supabase.js';

export class ErroDaAri extends Error {
  constructor(mensagem, status) {
    super(mensagem);
    this.status = status;
  }
}

export async function tokenDeAcesso() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function chamarApi(caminho, corpo) {
  const token = await tokenDeAcesso();
  if (!token) throw new ErroDaAri('Faça login para continuar.', 401);

  let resposta;
  try {
    resposta = await fetch(caminho, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(corpo),
    });
  } catch {
    throw new ErroDaAri('Sem conexão com o servidor. Verifique sua internet.', 0);
  }

  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) {
    const padrao =
      resposta.status === 504
        ? 'A busca demorou mais que o normal. Tente de novo em instantes.'
        : 'A Ari não conseguiu responder. Tente de novo.';
    throw new ErroDaAri(dados.erro || padrao, resposta.status);
  }
  return dados;
}

export function falarComAri(corpo) {
  return chamarApi('/api/chat', corpo);
}

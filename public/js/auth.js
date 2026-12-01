// js/auth.js · login, cadastro, sair, redefinir senha e proteção das páginas.
//
// Outras telas usam:
//   import { exigirLogin, buscarPerfil, sair } from './auth.js';
//   const { usuario, perfil } = await exigirLogin();   // manda para o login se não estiver logado
//
// Em login.html e cadastro.html este arquivo também liga os formulários.

import { supabase } from './supabase.js';
import { PAGINA_INICIAL, PAGINA_LOGIN } from './config.js';
import { mostrarAviso, ligarMostrarSenha, ligarJanelaTermos, definirCarregando, traduzirErro } from './ui.js';

/* ==========================================================
   FUNÇÕES PARA AS OUTRAS TELAS
   ========================================================== */

// Usuário logado agora (ou null).
export async function usuarioAtual() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user ?? null;
}

// Linha da tabela perfis do usuário logado (nome, foto_url, plano, admin...).
export async function buscarPerfil(usuario) {
  if (!usuario) return null;
  const { data, error } = await supabase.from('perfis').select('*').eq('id', usuario.id).single();
  if (error) {
    console.warn('Não foi possível ler o perfil:', error.message);
    return null;
  }
  return data;
}

// Para páginas que só funcionam logado (histórico, perfil, admin).
// Quem não está logado vai para o login e volta para cá depois.
export async function exigirLogin({ somenteAdmin = false } = {}) {
  const usuario = await usuarioAtual();
  if (!usuario) {
    const voltarPara = encodeURIComponent(location.pathname.split('/').pop() + location.search);
    location.replace(`${PAGINA_LOGIN}?voltar=${voltarPara}`);
    return new Promise(() => {}); // a página está saindo: não continua o código
  }

  const perfil = await buscarPerfil(usuario);
  if (somenteAdmin && !perfil?.admin) {
    location.replace(PAGINA_INICIAL);
    return new Promise(() => {});
  }
  return { usuario, perfil };
}

export async function sair() {
  await supabase.auth.signOut();
  location.href = PAGINA_INICIAL;
}

// Endereço completo de uma página do site (funciona no Live Server, na Vercel e nos previews).
function enderecoDe(pagina) {
  return new URL(pagina, location.href).href;
}

// Para onde ir depois de entrar: ?voltar=perfil.html ou a página inicial.
// Só aceita páginas do próprio site.
function destinoDepoisDoLogin() {
  const voltar = new URLSearchParams(location.search).get('voltar');
  return voltar && /^[\w-]+\.html(\?.*)?$/.test(voltar) ? voltar : PAGINA_INICIAL;
}

async function entrarComGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: enderecoDe(destinoDepoisDoLogin()) },
  });
  if (error) alert(traduzirErro(error));
}

/* ==========================================================
   LOGIN (login.html): entrar, recuperar senha e nova senha
   ========================================================== */

const blocos = {
  entrar: document.getElementById('bloco-entrar'),
  recuperar: document.getElementById('bloco-recuperar'),
  'nova-senha': document.getElementById('bloco-nova-senha'),
};

function mostrarBloco(nome) {
  Object.entries(blocos).forEach(([chave, bloco]) => {
    if (bloco) bloco.hidden = chave !== nome;
  });
  blocos[nome]?.querySelector('input')?.focus();
}

if (blocos.entrar) {
  const modo = new URLSearchParams(location.search).get('modo');
  mostrarBloco(blocos[modo] ? modo : 'entrar');

  // O link do e-mail de redefinir senha abre esta página já com uma sessão temporária
  supabase.auth.onAuthStateChange((evento) => {
    if (evento === 'PASSWORD_RECOVERY') mostrarBloco('nova-senha');
  });

  // Entrar
  const formEntrar = document.getElementById('formulario-entrar');
  const erroEntrar = document.getElementById('erro-entrar');

  formEntrar.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const botao = formEntrar.querySelector('button[type="submit"]');
    mostrarAviso(erroEntrar, '');
    definirCarregando(botao, true, 'Entrando...');

    const { error } = await supabase.auth.signInWithPassword({
      email: formEntrar.email.value.trim(),
      password: formEntrar.senha.value,
    });

    definirCarregando(botao, false);
    if (error) return mostrarAviso(erroEntrar, traduzirErro(error), 'erro');
    location.href = destinoDepoisDoLogin();
  });

  // Recuperar senha: manda o e-mail com o link
  const formRecuperar = document.getElementById('formulario-recuperar');
  const erroRecuperar = document.getElementById('erro-recuperar');
  const avisoRecuperar = document.getElementById('aviso-recuperar');

  formRecuperar.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const botao = formRecuperar.querySelector('button[type="submit"]');
    mostrarAviso(erroRecuperar, '');
    definirCarregando(botao, true, 'Enviando...');

    const { error } = await supabase.auth.resetPasswordForEmail(formRecuperar.email.value.trim(), {
      redirectTo: enderecoDe(`${PAGINA_LOGIN}?modo=nova-senha`),
    });

    definirCarregando(botao, false);
    if (error) return mostrarAviso(erroRecuperar, traduzirErro(error), 'erro');
    formRecuperar.hidden = true;
    avisoRecuperar.hidden = false;
  });

  // Nova senha (depois de clicar no link do e-mail)
  const formNovaSenha = document.getElementById('formulario-nova-senha');
  const erroNovaSenha = document.getElementById('erro-nova-senha');

  formNovaSenha.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const botao = formNovaSenha.querySelector('button[type="submit"]');
    mostrarAviso(erroNovaSenha, '');
    definirCarregando(botao, true, 'Salvando...');

    const { error } = await supabase.auth.updateUser({ password: formNovaSenha.senha.value });

    definirCarregando(botao, false);
    if (error) return mostrarAviso(erroNovaSenha, traduzirErro(error), 'erro');
    location.href = PAGINA_INICIAL;
  });
}

/* ==========================================================
   CADASTRO (cadastro.html)
   ========================================================== */

const formularioCadastro = document.getElementById('formulario-cadastro');

if (formularioCadastro) {
  const campoEmail = document.getElementById('cadastro-email');
  const campoNome = document.getElementById('cadastro-nome');
  const campoSenha = document.getElementById('cadastro-senha');
  const campoTermos = document.getElementById('cadastro-termos');
  const erroCadastro = document.getElementById('erro-cadastro');
  const sucessoCadastro = document.getElementById('sucesso-cadastro');
  const botaoCadastro = formularioCadastro.querySelector('button[type="submit"]');

  function mostrarErro(campo, idErro, mensagem) {
    const erro = document.getElementById(idErro);
    campo.setAttribute('aria-invalid', 'true');
    erro.textContent = mensagem;
    erro.hidden = false;
  }

  function limparErro(campo, idErro) {
    const erro = document.getElementById(idErro);
    campo.removeAttribute('aria-invalid');
    erro.textContent = '';
    erro.hidden = true;
  }

  // Cada regra devolve a mensagem de erro, ou '' se estiver tudo certo
  const regras = [
    [
      campoEmail,
      'erro-email',
      () => {
        if (!campoEmail.value.trim()) return 'Informe seu endereço de email.';
        if (campoEmail.validity.typeMismatch) return 'Informe um endereço de email válido.';
        return '';
      },
    ],
    [campoNome, 'erro-nome', () => (campoNome.value.trim() ? '' : 'Informe seu nome completo.')],
    [
      campoSenha,
      'erro-senha',
      () => {
        if (!campoSenha.value) return 'Informe uma senha.';
        if (campoSenha.value.length < 8) return 'A senha deve ter no mínimo 8 caracteres.';
        return '';
      },
    ],
    [campoTermos, 'erro-termos', () => (campoTermos.checked ? '' : 'Você precisa aceitar os termos de uso.')],
  ];

  function validar(campo, idErro, regra) {
    limparErro(campo, idErro);
    const mensagem = regra();
    if (mensagem) mostrarErro(campo, idErro, mensagem);
    return !mensagem;
  }

  // Depois do primeiro erro, a mensagem atualiza enquanto a pessoa digita
  regras.forEach(([campo, idErro, regra]) => {
    const evento = campo.type === 'checkbox' ? 'change' : 'input';
    campo.addEventListener(evento, () => {
      if (campo.hasAttribute('aria-invalid')) validar(campo, idErro, regra);
    });
  });

  formularioCadastro.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (botaoCadastro.disabled) return;

    mostrarAviso(erroCadastro, '');
    mostrarAviso(sucessoCadastro, '');

    const tudoCerto = regras.map((regra) => validar(...regra)).every(Boolean);
    if (!tudoCerto) {
      formularioCadastro.querySelector('[aria-invalid="true"]').focus();
      return;
    }

    definirCarregando(botaoCadastro, true, 'Criando conta...');

    const { data, error } = await supabase.auth.signUp({
      email: campoEmail.value.trim(),
      password: campoSenha.value,
      options: {
        // O banco copia estes dados para a tabela perfis (função criar_perfil)
        data: { nome: campoNome.value.trim(), termos_aceitos_em: new Date().toISOString() },
        emailRedirectTo: enderecoDe(PAGINA_INICIAL),
      },
    });

    definirCarregando(botaoCadastro, false);

    if (error) return mostrarAviso(erroCadastro, traduzirErro(error), 'erro');

    // Com "Confirm email" ligado, o Supabase não devolve sessão: falta clicar no link
    if (!data.session) {
      formularioCadastro.reset();
      mostrarAviso(
        sucessoCadastro,
        'Conta criada! Enviamos um link de confirmação para o seu e-mail. Confirme para entrar.',
        'sucesso',
      );
      return;
    }
    location.href = PAGINA_INICIAL;
  });
}

/* ==========================================================
   Comum ao login e ao cadastro
   ========================================================== */

if (blocos.entrar || formularioCadastro) {
  ligarMostrarSenha();
  ligarJanelaTermos();
  document
    .querySelectorAll('.botao-google')
    .forEach((botao) => botao.addEventListener('click', entrarComGoogle));

  // Já está logado? Não precisa ver o login de novo (exceto no "criar nova senha")
  const modo = new URLSearchParams(location.search).get('modo');
  if (modo !== 'nova-senha') {
    usuarioAtual().then((usuario) => {
      if (usuario) location.replace(destinoDepoisDoLogin());
    });
  }
}

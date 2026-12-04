import { supabase } from './supabase.js';
import { PAGINA_INICIAL, PAGINA_LOGIN } from './config.js';
import { mostrarAviso, ligarMostrarSenha, ligarJanelaTermos, definirCarregando, traduzirErro } from './ui.js';

export async function usuarioAtual() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user ?? null;
}

export async function buscarPerfil(usuario) {
  if (!usuario) return null;
  const { data, error } = await supabase.from('perfis').select('*').eq('id', usuario.id).single();
  if (error) {
    console.warn('Não foi possível ler o perfil:', error.message);
    return null;
  }
  return data;
}

export async function exigirLogin({ somenteAdmin = false } = {}) {
  const usuario = await usuarioAtual();
  if (!usuario) {
    const voltarPara = encodeURIComponent(location.pathname.split('/').pop() + location.search);
    location.replace(`${PAGINA_LOGIN}?voltar=${voltarPara}`);
    return new Promise(() => {});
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

function enderecoDe(pagina) {
  return new URL(pagina, location.href).href;
}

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

  supabase.auth.onAuthStateChange((evento) => {
    if (evento === 'PASSWORD_RECOVERY') mostrarBloco('nova-senha');
  });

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
        data: { nome: campoNome.value.trim(), termos_aceitos_em: new Date().toISOString() },
        emailRedirectTo: enderecoDe(PAGINA_INICIAL),
      },
    });

    definirCarregando(botaoCadastro, false);

    if (error) return mostrarAviso(erroCadastro, traduzirErro(error), 'erro');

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

if (blocos.entrar || formularioCadastro) {
  ligarMostrarSenha();
  ligarJanelaTermos();
  document
    .querySelectorAll('.botao-google')
    .forEach((botao) => botao.addEventListener('click', entrarComGoogle));

  const modo = new URLSearchParams(location.search).get('modo');
  if (modo !== 'nova-senha') {
    usuarioAtual().then((usuario) => {
      if (usuario) location.replace(destinoDepoisDoLogin());
    });
  }
}

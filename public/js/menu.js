import { supabase } from './supabase.js';
import { usuarioAtual, buscarPerfil, sair } from './auth.js';
import { iniciais } from './ui.js';
import { listarConversas, renomearConversa, excluirConversa } from './conversas.js';

const NOMES_DOS_PLANOS = { gratuito: 'Plano Essencial', pro: 'Plano Pro', crew: 'Plano Crew' };
const CHAVE_MENU_ABERTO = 'arrival_sidebar_aberta';

const sidebar = document.getElementById('menu-lateral');
const botaoAlternar = document.querySelector('.menu-lateral__alternar');
const listaConversas = document.getElementById('lista-conversas');
const telaPequena = window.matchMedia('(max-width: 64rem)');

function lerStorage(chave) {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function salvarStorage(chave, valor) {
  try {
    localStorage.setItem(chave, valor);
  } catch {}
}

function aplicarEstadoSidebar(aberta, { animar = true } = {}) {
  if (!sidebar) return;
  if (!animar) sidebar.classList.add('sem-transicao');
  sidebar.classList.toggle('aberto', aberta);
  botaoAlternar?.setAttribute('aria-expanded', String(aberta));
  if (!animar) {
    sidebar.offsetHeight;
    requestAnimationFrame(() => sidebar.classList.remove('sem-transicao'));
  }
}

botaoAlternar?.addEventListener('click', () => {
  const vaiAbrir = !sidebar.classList.contains('aberto');
  aplicarEstadoSidebar(vaiAbrir);
  if (!telaPequena.matches) salvarStorage(CHAVE_MENU_ABERTO, String(vaiAbrir));
});

document.addEventListener('keydown', (evento) => {
  if (evento.key !== 'Escape') return;
  if (document.querySelector('.conversa__mais[aria-expanded="true"]')) return;
  if (sidebar?.classList.contains('aberto') && telaPequena.matches) {
    aplicarEstadoSidebar(false);
    botaoAlternar?.focus();
  }
});

document.addEventListener('click', (evento) => {
  if (telaPequena.matches && sidebar?.classList.contains('aberto') && !sidebar.contains(evento.target)) {
    aplicarEstadoSidebar(false);
  }
});

function idDaConversaAberta() {
  return new URLSearchParams(location.search).get('conversa');
}

function criarIcone(nome) {
  const icone = document.createElement('span');
  icone.className = `icone icone--${nome} icone--pequeno`;
  icone.setAttribute('aria-hidden', 'true');
  return icone;
}

function criarItemDeConversa(conversa) {
  const titulo = conversa.titulo || 'Nova viagem';
  const item = document.createElement('li');
  item.className = 'conversa';
  item.dataset.id = conversa.id;
  if (conversa.id === idDaConversaAberta()) item.classList.add('selecionada');

  const link = document.createElement('a');
  link.className = 'conversa__link';
  link.href = `index.html?conversa=${conversa.id}`;
  link.textContent = titulo;
  if (item.classList.contains('selecionada')) link.setAttribute('aria-current', 'page');

  const mais = document.createElement('button');
  mais.type = 'button';
  mais.className = 'conversa__mais';
  mais.setAttribute('aria-label', `Mais opções: ${titulo}`);
  mais.setAttribute('aria-haspopup', 'menu');
  mais.setAttribute('aria-expanded', 'false');
  mais.setAttribute('aria-controls', `opcoes-${conversa.id}`);
  mais.append(criarIcone('mais'));

  const opcoes = document.createElement('ul');
  opcoes.id = `opcoes-${conversa.id}`;
  opcoes.className = 'conversa__opcoes';
  opcoes.setAttribute('role', 'menu');
  opcoes.hidden = true;
  [
    ['renomear', 'Renomear'],
    ['excluir', 'Excluir'],
  ].forEach(([acao, rotulo]) => {
    const linha = document.createElement('li');
    linha.setAttribute('role', 'none');
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.setAttribute('role', 'menuitem');
    botao.dataset.acao = acao;
    botao.append(criarIcone(acao), ` ${rotulo}`);
    linha.append(botao);
    opcoes.append(linha);
  });

  item.append(criarIcone('conversa'), link, mais, opcoes);
  return item;
}

function mostrarListaVazia(texto) {
  const vazio = document.createElement('li');
  vazio.className = 'conversa conversa--vazia';
  vazio.textContent = texto;
  listaConversas.replaceChildren(vazio);
}

async function carregarConversas(usuario) {
  if (!listaConversas) return;
  if (!usuario) return mostrarListaVazia('Entre para ver suas conversas.');
  try {
    const conversas = await listarConversas();
    if (!conversas.length) return mostrarListaVazia('Suas conversas com a Ari aparecem aqui.');
    listaConversas.replaceChildren(...conversas.map(criarItemDeConversa));
  } catch {
    mostrarListaVazia('Não foi possível carregar as conversas.');
  }
}

function fecharOpcoes() {
  document.querySelectorAll('.conversa__mais[aria-expanded="true"]').forEach((botao) => {
    botao.setAttribute('aria-expanded', 'false');
    document.getElementById(botao.getAttribute('aria-controls'))?.setAttribute('hidden', '');
  });
}

function abrirOpcoes(botao) {
  const opcoes = document.getElementById(botao.getAttribute('aria-controls'));
  if (!opcoes) return;
  opcoes.hidden = false;
  botao.setAttribute('aria-expanded', 'true');

  const caixa = botao.getBoundingClientRect();
  const cabeEmbaixo = caixa.bottom + 4 + opcoes.offsetHeight < window.innerHeight;
  opcoes.style.left = `${caixa.left - 6}px`;
  opcoes.style.top = cabeEmbaixo ? `${caixa.bottom + 4}px` : `${caixa.top - opcoes.offsetHeight - 4}px`;
  opcoes.querySelector('button')?.focus();
}

function iniciarRenomear(item) {
  const link = item.querySelector('.conversa__link');
  if (!link || item.querySelector('.conversa__renomear')) return;
  const tituloAtual = link.textContent.trim();

  const campo = document.createElement('input');
  campo.type = 'text';
  campo.className = 'conversa__renomear';
  campo.value = tituloAtual;
  campo.maxLength = 60;
  campo.setAttribute('aria-label', 'Novo nome da conversa');
  link.hidden = true;
  link.after(campo);
  campo.focus();
  campo.select();

  let concluido = false;
  async function concluir(salvar) {
    if (concluido) return;
    concluido = true;
    const novo = campo.value.trim();
    campo.remove();
    link.hidden = false;
    if (!salvar || !novo || novo === tituloAtual) return;
    link.textContent = novo;
    try {
      await renomearConversa(item.dataset.id, novo);
    } catch {
      link.textContent = tituloAtual;
    }
  }

  campo.addEventListener('keydown', (evento) => {
    evento.stopPropagation();
    if (evento.key === 'Enter') concluir(true);
    if (evento.key === 'Escape') concluir(false);
  });
  campo.addEventListener('blur', () => concluir(true));
}

async function excluir(item) {
  const titulo = item.querySelector('.conversa__link')?.textContent ?? 'esta conversa';
  if (!confirm(`Excluir "${titulo}"? As mensagens dela serão apagadas.`)) return;
  try {
    await excluirConversa(item.dataset.id);
    const eraAberta = item.dataset.id === idDaConversaAberta();
    item.remove();
    if (eraAberta) location.href = 'index.html';
    if (!listaConversas.querySelector('.conversa:not(.conversa--vazia)')) {
      mostrarListaVazia('Suas conversas com a Ari aparecem aqui.');
    }
  } catch {
    alert('Não foi possível excluir a conversa. Tente de novo.');
  }
}

listaConversas?.addEventListener('click', (evento) => {
  const botaoMais = evento.target.closest('.conversa__mais');
  if (botaoMais) {
    const jaAberto = botaoMais.getAttribute('aria-expanded') === 'true';
    fecharOpcoes();
    if (!jaAberto) abrirOpcoes(botaoMais);
    return;
  }

  const botaoAcao = evento.target.closest('[data-acao]');
  if (!botaoAcao) return;
  fecharOpcoes();
  const item = botaoAcao.closest('.conversa');
  if (botaoAcao.dataset.acao === 'renomear') iniciarRenomear(item);
  if (botaoAcao.dataset.acao === 'excluir') excluir(item);
});

document.addEventListener('click', (evento) => {
  if (!evento.target.closest('.conversa__mais, .conversa__opcoes')) fecharOpcoes();
});

document.addEventListener('keydown', (evento) => {
  if (evento.key !== 'Escape') return;
  const aberto = document.querySelector('.conversa__mais[aria-expanded="true"]');
  if (!aberto) return;
  fecharOpcoes();
  aberto.focus();
});

listaConversas?.addEventListener('scroll', fecharOpcoes);
window.addEventListener('resize', fecharOpcoes);

function preencherRodapeUsuario(perfil, usuario) {
  document.querySelector('.menu-lateral__usuario')?.setAttribute('data-logado', String(Boolean(usuario)));
  if (!usuario) return;

  const nome = perfil?.nome || usuario.email;
  document.querySelectorAll('.usuario__nome').forEach((el) => (el.textContent = nome));
  document
    .querySelectorAll('.usuario__plano')
    .forEach((el) => (el.textContent = NOMES_DOS_PLANOS[perfil?.plano] ?? ''));
  document.querySelectorAll('.usuario__foto').forEach((el) => {
    el.style.backgroundImage = perfil?.foto_url ? `url("${encodeURI(perfil.foto_url)}")` : '';
    el.textContent = perfil?.foto_url ? '' : iniciais(nome);
  });
}

function pedirAceiteDosTermos(usuario) {
  const janela = document.createElement('dialog');
  janela.className = 'janela';
  janela.setAttribute('aria-labelledby', 'titulo-aceite');

  const titulo = document.createElement('h2');
  titulo.id = 'titulo-aceite';
  titulo.textContent = 'Antes de continuar';

  const texto = document.createElement('p');
  texto.textContent =
    'Para usar o Arrival, aceite os termos de uso e a política de privacidade. ' +
    'Guardamos seu nome, e-mail, foto, conversas e roteiros só para o serviço funcionar.';

  const form = document.createElement('form');
  form.method = 'dialog';
  const recusar = document.createElement('button');
  recusar.type = 'button';
  recusar.className = 'botao botao--contorno';
  recusar.textContent = 'Sair';
  const aceitar = document.createElement('button');
  aceitar.type = 'submit';
  aceitar.className = 'botao botao--principal';
  aceitar.textContent = 'Li e aceito';
  form.append(recusar, ' ', aceitar);

  janela.append(titulo, texto, form);
  document.body.append(janela);
  janela.addEventListener('cancel', (evento) => evento.preventDefault());
  recusar.addEventListener('click', sair);
  form.addEventListener('submit', async () => {
    await supabase
      .from('perfis')
      .update({ termos_aceitos_em: new Date().toISOString() })
      .eq('id', usuario.id);
  });
  janela.showModal();
}

document.getElementById('botao-sair')?.addEventListener('click', sair);

async function iniciarMenu() {
  const abertoSalvo = lerStorage(CHAVE_MENU_ABERTO) === 'true';
  aplicarEstadoSidebar(abertoSalvo && !telaPequena.matches, { animar: false });

  const usuario = await usuarioAtual();
  const perfil = await buscarPerfil(usuario);
  preencherRodapeUsuario(perfil, usuario);
  const itemAdmin = document.getElementById('item-admin');
  if (itemAdmin) itemAdmin.hidden = !perfil?.admin;
  await carregarConversas(usuario);
  document.addEventListener('arrival:conversas', () => carregarConversas(usuario));

  if (usuario && perfil && !perfil.termos_aceitos_em) pedirAceiteDosTermos(usuario);
}

iniciarMenu();

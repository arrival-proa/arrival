import { supabase } from './supabase.js';
import { usuarioAtual, buscarPerfil } from './auth.js';
import { falarComAri, chamarApi } from './api.js';
import { criarCard, criarRevisao } from './cards.js';
import { atualizarProgresso } from './progresso.js';
import { buscarConversa, buscarMensagens, avisarQueConversasMudaram } from './conversas.js';

const CHAVE_RASCUNHO = 'arrival_rascunho';
const CHAVE_DICAS_VISTAS = 'arrival_dicas_vistas';
const ETAPAS_COM_BUSCA = ['voos', 'hospedagem', 'restaurantes', 'experiencias'];

const inicio = document.querySelector('.inicio');
const boasVindas = document.getElementById('boas-vindas');
const secaoConversa = document.getElementById('conversa');
const lista = document.getElementById('lista-mensagens');
const formulario = document.getElementById('formulario-chat');
const campo = document.getElementById('campo-mensagem');
const botaoEnviar = formulario.querySelector('button[type="submit"]');
const mensagemInicial = document.getElementById('mensagem-inicial');

const sessao = {
  usuario: null,
  perfil: null,
  conversaId: null,
  etapa: 'voos',
  estado: { selecoes: {} },
  enviando: false,
  fechada: false,
};

function lerLocal(chave) {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function precisaVerDicas() {
  if (sessao.perfil) return !sessao.perfil.boas_vindas_vista;
  return lerLocal(CHAVE_DICAS_VISTAS) !== 'true';
}

async function marcarDicasComoVistas() {
  mensagemInicial.hidden = true;
  try {
    localStorage.setItem(CHAVE_DICAS_VISTAS, 'true');
  } catch {}
  if (sessao.usuario && sessao.perfil && !sessao.perfil.boas_vindas_vista) {
    sessao.perfil.boas_vindas_vista = true;
    await supabase.from('perfis').update({ boas_vindas_vista: true }).eq('id', sessao.usuario.id);
  }
}

mensagemInicial.querySelectorAll('.mensagem-inicial__exemplo').forEach((exemplo) => {
  exemplo.addEventListener('click', () => {
    campo.value = exemplo.textContent.trim();
    campo.focus();
  });
});

document.getElementById('fechar-mensagem-inicial').addEventListener('click', marcarDicasComoVistas);

function modoConversa() {
  inicio.classList.add('inicio--conversando');
  boasVindas.hidden = true;
  secaoConversa.hidden = false;
  mensagemInicial.hidden = true;
}

function rolarParaOFim() {
  secaoConversa.scrollTo({ top: secaoConversa.scrollHeight, behavior: 'smooth' });
}

function adicionarMensagemDoUsuario(texto) {
  const fragmento = document.getElementById('modelo-mensagem-usuario').content.cloneNode(true);
  fragmento.querySelector('.mensagem__texto').textContent = texto;
  lista.append(fragmento);
  rolarParaOFim();
}

function travarEscolhas(mensagem) {
  mensagem.querySelectorAll('.card__selecionar, .resposta__pular, .revisao__gerar').forEach((botao) => {
    botao.disabled = true;
  });
}

function adicionarMensagemDaAri({ texto, cards = [], etapa }, { interativa = false, classe } = {}) {
  const fragmento = document.getElementById('modelo-mensagem-ari').content.cloneNode(true);
  const item = fragmento.querySelector('.mensagem');
  if (classe) item.classList.add(classe);
  fragmento.querySelector('.resposta__texto').textContent = texto;

  const escolhaFeita = sessao.estado.selecoes?.[etapa]?.card?.id;
  const listaDeCards = fragmento.querySelector('.resposta__cards');
  cards.forEach((card) => {
    listaDeCards.append(
      criarCard(card, {
        escolhido: card.id === escolhaFeita,
        aoSelecionar: interativa ? (escolhido, artigo) => escolher(escolhido, artigo, item) : null,
      }),
    );
  });

  const pular = fragmento.querySelector('.resposta__pular');
  if (interativa && ETAPAS_COM_BUSCA.includes(etapa)) {
    pular.hidden = false;
    pular.addEventListener('click', () => {
      travarEscolhas(item);
      enviar({ selecao: { pular: true } }, 'Quero pular esta etapa.');
    });
  }

  if (etapa === 'fim' && interativa) {
    fragmento.querySelector('.resposta').append(criarRevisao(sessao.estado, gerarRoteiro));
  }

  lista.append(fragmento);
  rolarParaOFim();
  return item;
}

function mostrarCarregando() {
  return adicionarMensagemDaAri({ texto: 'A Ari está pensando' }, { classe: 'mensagem--carregando' });
}

function escolher(card, artigo, mensagem) {
  const busca = mensagem.dataset.busca ? JSON.parse(mensagem.dataset.busca) : null;
  travarEscolhas(mensagem);
  artigo.classList.add('card--escolhido');
  artigo.querySelector('.card__selecionar').textContent = 'Escolhido';
  enviar({ selecao: { card, busca } }, `Escolhi: ${card.titulo}.`);
}

function linkDoRoteiro(viagemId) {
  const link = document.createElement('a');
  link.className = 'botao botao--principal';
  link.href = `historico.html?roteiro=${viagemId}`;
  link.textContent = 'Ver roteiro no Histórico';
  return link;
}

async function gerarRoteiro(botao) {
  botao.disabled = true;
  botao.textContent = 'Gerando roteiro...';
  try {
    const { viagemId } = await chamarApi('/api/roteiro', { conversaId: sessao.conversaId });
    sessao.estado = { ...sessao.estado, viagemId };
    botao.textContent = 'Roteiro gerado';
    const item = adicionarMensagemDaAri({
      texto:
        'Pronto! Seu roteiro está salvo no Histórico. Para planejar outra viagem, comece uma nova conversa.',
    });
    item.querySelector('.resposta__acoes').append(linkDoRoteiro(viagemId));
    fecharConversa();
  } catch (erro) {
    botao.disabled = false;
    botao.textContent = 'Gerar roteiro';
    if (erro.status === 401) return irParaLogin();
    adicionarMensagemDaAri({ texto: erro.message }, { classe: 'mensagem--erro' });
  }
}

function irParaLogin() {
  try {
    sessionStorage.setItem(CHAVE_RASCUNHO, campo.value.trim());
  } catch {}
  location.href = `login.html?voltar=${encodeURIComponent(`index.html${location.search}`)}`;
}

function travarFormulario(travar) {
  sessao.enviando = travar;
  const bloquear = travar || sessao.fechada;
  formulario.querySelectorAll('textarea, button').forEach((controle) => {
    controle.disabled = bloquear;
  });
  if (!bloquear) campo.focus();
}

function fecharConversa() {
  sessao.fechada = true;
  campo.value = '';
  campo.placeholder = 'Roteiro pronto! Para planejar outra viagem, comece uma nova conversa.';
  travarFormulario(false);
}

async function enviar(corpo, textoNaTela) {
  if (sessao.enviando || sessao.fechada) return;
  if (!sessao.usuario) return irParaLogin();

  modoConversa();
  if (sessao.perfil && !sessao.perfil.boas_vindas_vista) marcarDicasComoVistas();
  adicionarMensagemDoUsuario(textoNaTela);
  travarFormulario(true);
  const carregando = mostrarCarregando();

  try {
    const resposta = await falarComAri({ ...corpo, conversaId: sessao.conversaId });
    carregando.remove();

    const conversaNova = !sessao.conversaId;
    sessao.conversaId = resposta.conversaId;
    sessao.etapa = resposta.etapa;
    sessao.estado = resposta.estado ?? sessao.estado;

    if (conversaNova) {
      history.replaceState(null, '', `index.html?conversa=${resposta.conversaId}`);
      avisarQueConversasMudaram();
    }

    const item = adicionarMensagemDaAri(
      { texto: resposta.mensagem.texto, cards: resposta.mensagem.cards, etapa: resposta.etapa },
      { interativa: !resposta.limite },
    );
    if (resposta.mensagem.busca) item.dataset.busca = JSON.stringify(resposta.mensagem.busca);
    atualizarProgresso(sessao.etapa, sessao.estado);
  } catch (erro) {
    carregando.remove();
    if (erro.status === 401) return irParaLogin();
    adicionarMensagemDaAri({ texto: erro.message }, { classe: 'mensagem--erro' });
    if (erro.status === 409) fecharConversa();
  } finally {
    travarFormulario(false);
  }
}

formulario.addEventListener('submit', (evento) => {
  evento.preventDefault();
  const texto = campo.value.trim();
  if (!texto) return;
  if (!sessao.usuario) return irParaLogin();
  campo.value = '';
  enviar({ mensagem: texto }, texto);
});

campo.addEventListener('keydown', (evento) => {
  if (evento.key === 'Enter' && !evento.shiftKey && !evento.isComposing) {
    evento.preventDefault();
    formulario.requestSubmit();
  }
});

async function abrirConversa(id) {
  const conversa = await buscarConversa(id).catch(() => null);
  if (!conversa) {
    history.replaceState(null, '', 'index.html');
    return;
  }

  sessao.conversaId = conversa.id;
  sessao.etapa = conversa.etapa_atual;
  sessao.estado = conversa.estado ?? { selecoes: {} };
  modoConversa();

  const mensagens = await buscarMensagens(conversa.id);
  const ultimaDaAri = mensagens.findLast((mensagem) => mensagem.autor === 'ari');

  mensagens.forEach((mensagem) => {
    if (mensagem.autor === 'usuario') return adicionarMensagemDoUsuario(mensagem.texto);
    const dados = mensagem.dados ?? {};
    const interativa =
      mensagem === ultimaDaAri && dados.etapa === sessao.etapa && !dados.limite && !dados.roteiro;
    const item = adicionarMensagemDaAri(
      { texto: mensagem.texto, cards: dados.cards ?? [], etapa: dados.etapa },
      { interativa },
    );
    if (dados.busca) item.dataset.busca = JSON.stringify(dados.busca);
    if (dados.roteiro) item.querySelector('.resposta__acoes').append(linkDoRoteiro(dados.roteiro));
  });

  atualizarProgresso(sessao.etapa, sessao.estado);
  if (sessao.estado.viagemId) fecharConversa();
}

function primeiroNome(perfil, usuario) {
  const nome = perfil?.nome || usuario?.user_metadata?.full_name || '';
  return nome.trim().split(/\s+/)[0];
}

async function iniciarChat() {
  sessao.usuario = await usuarioAtual();
  sessao.perfil = await buscarPerfil(sessao.usuario);

  const nome = primeiroNome(sessao.perfil, sessao.usuario);
  if (nome) document.getElementById('nome-usuario').textContent = nome;

  const parametros = new URLSearchParams(location.search + location.hash.replace('#', '&'));
  if (parametros.get('error')) {
    history.replaceState(null, '', 'index.html');
    modoConversa();
    adicionarMensagemDaAri(
      { texto: 'Não foi possível entrar com o Google agora. Tente de novo ou entre com e-mail e senha.' },
      { classe: 'mensagem--erro' },
    );
    return;
  }

  const idDaUrl = parametros.get('conversa');
  if (idDaUrl && !sessao.usuario) return irParaLogin();
  if (idDaUrl) {
    await abrirConversa(idDaUrl);
  } else if (precisaVerDicas()) {
    mensagemInicial.hidden = false;
  }

  try {
    const rascunho = sessionStorage.getItem(CHAVE_RASCUNHO);
    if (rascunho && sessao.usuario) {
      campo.value = rascunho;
      sessionStorage.removeItem(CHAVE_RASCUNHO);
    }
  } catch {}

  campo.focus();
}

iniciarChat();

import { exigirLogin } from './auth.js';
import { listarRoteiros, criarRoteiro } from './roteiro.js';

const lista = document.getElementById('lista-roteiros');
const vazio = document.getElementById('historico-vazio');
const carregando = document.getElementById('historico-carregando');

function ligarAcoes(item) {
  const aviso = item.querySelector('.roteiro__aviso');
  item.querySelectorAll('.roteiro__pago').forEach((botao) => {
    botao.addEventListener('click', () => {
      aviso.hidden = false;
    });
  });
}

async function iniciarHistorico() {
  await exigirLogin();

  let roteiros = [];
  try {
    roteiros = await listarRoteiros();
  } catch {
    carregando.textContent = 'Não foi possível carregar seus roteiros. Recarregue a página.';
    return;
  }

  carregando.remove();
  if (!roteiros.length) {
    vazio.hidden = false;
    return;
  }

  const destaque = new URLSearchParams(location.search).get('roteiro');
  roteiros.forEach((viagem) => {
    const fragmento = criarRoteiro(viagem);
    const item = fragmento.firstElementChild;
    ligarAcoes(item);
    lista.append(fragmento);
    if (viagem.id === destaque) {
      const artigo = item.querySelector('.roteiro');
      artigo.classList.add('roteiro--destaque');
      artigo.querySelector('details').open = true;
      artigo.scrollIntoView({ block: 'start' });
    }
  });
}

iniciarHistorico();

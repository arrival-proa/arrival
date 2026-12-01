// js/planos.js · tela de planos.
// - Marca o plano atual de quem está logado (selo + botão desativado).
// - "Assinar" ainda não cobra nada: mostra o aviso "Em breve".

import { usuarioAtual, buscarPerfil } from './auth.js';

const aviso = document.getElementById('aviso-em-breve');
const TEXTO_DO_BOTAO = { gratuito: 'Plano grátis', pro: 'Assinar Pro', crew: 'Assinar Crew' };
const cards = document.querySelectorAll('.plano');

function marcarPlanoAtual(plano) {
  cards.forEach((card) => {
    const botao = card.querySelector('.plano__botao');
    const ehAtual = botao.dataset.plano === plano;

    card.classList.toggle('plano--atual', ehAtual);
    card.querySelector('.plano__selo')?.remove();

    if (ehAtual) {
      const selo = document.createElement('p');
      selo.className = 'selo plano__selo';
      selo.textContent = 'Plano atual';
      card.querySelector('.plano__nome').after(selo);
    }

    // O plano grátis não se "assina": fica desativado mesmo para quem já é Pro ou Crew
    const podeAssinar = !ehAtual && botao.dataset.plano !== 'gratuito';
    botao.disabled = !podeAssinar;
    botao.textContent = ehAtual ? 'Seu plano atual' : TEXTO_DO_BOTAO[botao.dataset.plano];
    botao.classList.toggle('botao--principal', podeAssinar);
  });
}

cards.forEach((card) => {
  card.querySelector('.plano__botao').addEventListener('click', () => {
    aviso.hidden = false;
    aviso.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
});

const usuario = await usuarioAtual();
const perfil = await buscarPerfil(usuario);
marcarPlanoAtual(perfil?.plano ?? 'gratuito');

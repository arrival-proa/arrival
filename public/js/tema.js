// js/tema.js · botão "Aparência": alterna entre tema escuro e claro e lembra a escolha.
//
// O tema salvo é aplicado logo no <head> de cada página (script pequeno antes do CSS)
// para a tela não piscar escura antes de ficar clara. Aqui só ligamos o botão.

const CHAVE = 'arrival_tema';
const raiz = document.documentElement;
const botao = document.getElementById('botao-tema');

function temaAtual() {
  return raiz.dataset.tema === 'claro' ? 'claro' : 'escuro';
}

function aplicar(tema) {
  if (tema === 'claro') raiz.dataset.tema = 'claro';
  else delete raiz.dataset.tema;

  // aria-pressed="true" = tema claro ligado
  botao?.setAttribute('aria-pressed', String(tema === 'claro'));
  botao?.setAttribute('title', tema === 'claro' ? 'Mudar para o tema escuro' : 'Mudar para o tema claro');

  try {
    localStorage.setItem(CHAVE, tema);
  } catch {
    // navegador sem localStorage (aba anônima bloqueada): o tema só não fica salvo
  }
}

aplicar(temaAtual());
botao?.addEventListener('click', () => aplicar(temaAtual() === 'claro' ? 'escuro' : 'claro'));

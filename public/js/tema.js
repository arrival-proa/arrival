const CHAVE = 'arrival_tema';
const raiz = document.documentElement;
const botao = document.getElementById('botao-tema');

function temaAtual() {
  return raiz.dataset.tema === 'claro' ? 'claro' : 'escuro';
}

function aplicar(tema) {
  if (tema === 'claro') raiz.dataset.tema = 'claro';
  else delete raiz.dataset.tema;

  botao?.setAttribute('aria-pressed', String(tema === 'claro'));
  botao?.setAttribute('title', tema === 'claro' ? 'Mudar para o tema escuro' : 'Mudar para o tema claro');

  try {
    localStorage.setItem(CHAVE, tema);
  } catch {}
}

aplicar(temaAtual());
botao?.addEventListener('click', () => aplicar(temaAtual() === 'claro' ? 'escuro' : 'claro'));

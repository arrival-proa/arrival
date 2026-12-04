const ORDEM = ['voos', 'hospedagem', 'restaurantes', 'experiencias', 'fim'];
const barra = document.getElementById('progresso');

export function atualizarProgresso(etapaAtual, estado) {
  if (!barra) return;
  barra.hidden = false;
  const posicaoAtual = ORDEM.indexOf(etapaAtual);

  barra.querySelectorAll('.progresso__etapa').forEach((item) => {
    const etapa = item.dataset.etapa;
    const posicao = ORDEM.indexOf(etapa);
    const escolha = estado?.selecoes?.[etapa];
    const feita = posicao < posicaoAtual || Boolean(escolha);

    item.classList.toggle('progresso__etapa--feita', feita);
    item.classList.toggle('progresso__etapa--pulada', Boolean(escolha?.pulada));
    if (etapa === etapaAtual) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
}

const Reconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;
const botao = document.getElementById('botao-voz');
const campo = document.getElementById('campo-mensagem');

if (Reconhecimento && botao && campo) {
  const reconhecimento = new Reconhecimento();
  reconhecimento.lang = 'pt-BR';
  reconhecimento.interimResults = true;
  reconhecimento.continuous = false;

  let textoAntes = '';
  let ouvindo = false;

  function marcar(ativo) {
    ouvindo = ativo;
    botao.setAttribute('aria-pressed', String(ativo));
    botao.setAttribute('aria-label', ativo ? 'Parar de ouvir' : 'Falar a mensagem');
  }

  botao.hidden = false;

  botao.addEventListener('click', () => {
    if (ouvindo) return reconhecimento.stop();
    textoAntes = campo.value.trim();
    try {
      reconhecimento.start();
      marcar(true);
    } catch {
      marcar(false);
    }
  });

  reconhecimento.addEventListener('result', (evento) => {
    const falado = Array.from(evento.results)
      .map((resultado) => resultado[0].transcript)
      .join('');
    campo.value = [textoAntes, falado].filter(Boolean).join(' ');
  });

  reconhecimento.addEventListener('end', () => {
    marcar(false);
    campo.focus();
  });

  reconhecimento.addEventListener('error', () => marcar(false));
}

// js/ui.js · pequenas ajudas de tela usadas em várias páginas.
// Regra do projeto: texto vindo de fora entra com textContent, nunca innerHTML.

// Mostra (ou esconde, com texto vazio) um aviso .aviso / .formulario__erro.
// tipo: 'info' | 'sucesso' | 'erro'
export function mostrarAviso(elemento, mensagem, tipo = 'info') {
  if (!elemento) return;
  elemento.textContent = mensagem || '';
  elemento.dataset.tipo = tipo;
  elemento.hidden = !mensagem;
}

// Liga todos os botões "mostrar senha" da página (.mostrar-senha + aria-controls).
export function ligarMostrarSenha() {
  document.querySelectorAll('.mostrar-senha').forEach((botao) => {
    const campo = document.getElementById(botao.getAttribute('aria-controls'));
    if (!campo) return;

    botao.addEventListener('click', () => {
      const mostrar = campo.type === 'password';
      campo.type = mostrar ? 'text' : 'password';
      botao.setAttribute('aria-pressed', String(mostrar));
      botao.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
    });
  });
}

// Liga a janela dos termos: abre pelo botão .botao-termos e fecha clicando fora.
export function ligarJanelaTermos() {
  const janela = document.getElementById('janela-termos');
  if (!janela) return;

  document.querySelectorAll('.botao-termos').forEach((botao) => {
    botao.addEventListener('click', () => janela.showModal());
  });

  janela.addEventListener('click', (evento) => {
    if (evento.target === janela) janela.close();
  });
}

// Botão em estado de "carregando": trava e troca o texto.
export function definirCarregando(botao, carregando, textoCarregando = 'Aguarde...') {
  if (!botao) return;
  if (!botao.dataset.textoOriginal) botao.dataset.textoOriginal = botao.textContent;
  botao.disabled = carregando;
  botao.setAttribute('aria-busy', String(carregando));
  botao.textContent = carregando ? textoCarregando : botao.dataset.textoOriginal;
}

// Traduz as mensagens de erro do Supabase Auth para português.
const ERROS = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/email not confirmed/i, 'Confirme seu e-mail antes de entrar. Procure o link na sua caixa de entrada.'],
  [/user already registered|already been registered/i, 'Já existe uma conta com este e-mail.'],
  [/password should be at least/i, 'A senha precisa ter pelo menos 8 caracteres.'],
  [/weak password|password is too weak/i, 'Senha fraca. Misture letras e números.'],
  [/same.*password|different from the old/i, 'A nova senha precisa ser diferente da atual.'],
  [/rate limit|too many requests|security purposes/i, 'Muitas tentativas. Espere um minuto e tente de novo.'],
  [/unable to validate email|invalid email/i, 'Informe um e-mail válido.'],
  [/failed to fetch|network/i, 'Sem conexão com o servidor. Verifique sua internet.'],
];

export function traduzirErro(erro) {
  const texto = erro?.message || String(erro || '');
  const encontrado = ERROS.find(([padrao]) => padrao.test(texto));
  return encontrado ? encontrado[1] : 'Algo deu errado. Tente de novo em instantes.';
}

// Iniciais para a foto padrão: "Ana Souza" → "AS"
export function iniciais(nome = '') {
  const [primeiro = '', segundo = ''] = nome.trim().split(/\s+/);
  return ((primeiro[0] || '?') + (segundo[0] || primeiro[1] || '')).toUpperCase();
}

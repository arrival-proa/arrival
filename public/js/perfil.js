// js/perfil.js · tela de perfil: foto, nome, e-mail, senha e plano atual.
// Salva no Supabase: nome e foto na tabela perfis; e-mail e senha no Auth;
// a foto vai para o bucket "avatares", na pasta com o id do usuário.

import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { mostrarAviso, ligarMostrarSenha, ligarJanelaTermos, definirCarregando, traduzirErro } from './ui.js';

const TIPOS_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp'];
const TAMANHO_MAX_MB = 8; // a foto é reduzida para 512x512 antes de enviar (fica bem abaixo dos 2 MB do bucket)
const NOMES_DOS_PLANOS = {
  gratuito: 'Plano Essencial',
  pro: 'Plano Arrival Pro',
  crew: 'Plano Arrival Crew',
};

const fotoImg = document.getElementById('perfil-foto');
const arquivoInput = document.getElementById('perfil-arquivo-foto');
const formPerfil = document.getElementById('formulario-perfil');
const nomeInput = document.getElementById('perfil-nome');
const emailInput = document.getElementById('perfil-email');
const senhaInput = document.getElementById('perfil-nova-senha');
const aviso = document.getElementById('aviso-perfil');
const planoTitulo = document.getElementById('plano-atual');
const secaoCrew = document.getElementById('secao-crew');
const botaoSalvar = formPerfil.querySelector('button[type="submit"]');

let fotoPendente = null; // Blob da foto nova, enviada só ao clicar em "Salvar alterações"

const { usuario, perfil } = await exigirLogin();

/* ---------- Preencher a tela ---------- */

nomeInput.value = perfil?.nome ?? '';
emailInput.value = usuario.email ?? '';
if (perfil?.foto_url) fotoImg.src = perfil.foto_url;
planoTitulo.textContent = NOMES_DOS_PLANOS[perfil?.plano] ?? NOMES_DOS_PLANOS.gratuito;
secaoCrew.hidden = perfil?.plano !== 'crew';

ligarMostrarSenha();
ligarJanelaTermos();

/* ---------- Foto: corta no meio, deixa quadrada e converte para WebP ---------- */

function processarImagemQuadrada(arquivo, tamanho = 512, qualidade = 0.85) {
  return new Promise((resolve, reject) => {
    const urlTemp = URL.createObjectURL(arquivo);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(urlTemp);
      const lado = Math.min(img.width, img.height);
      const sx = (img.width - lado) / 2;
      const sy = (img.height - lado) / 2;

      const canvas = document.createElement('canvas');
      canvas.width = tamanho;
      canvas.height = tamanho;
      canvas.getContext('2d').drawImage(img, sx, sy, lado, lado, 0, 0, tamanho, tamanho);
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Falha ao converter a imagem.'))),
        'image/webp',
        qualidade,
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(urlTemp);
      reject(new Error('Arquivo de imagem inválido.'));
    };

    img.src = urlTemp;
  });
}

arquivoInput.addEventListener('change', async () => {
  const arquivo = arquivoInput.files?.[0];
  arquivoInput.value = '';
  if (!arquivo) return;

  if (!TIPOS_PERMITIDOS.includes(arquivo.type)) {
    return mostrarAviso(aviso, 'Escolha uma imagem JPG, PNG ou WebP.', 'erro');
  }
  if (arquivo.size > TAMANHO_MAX_MB * 1024 * 1024) {
    return mostrarAviso(aviso, `A imagem pode ter no máximo ${TAMANHO_MAX_MB} MB.`, 'erro');
  }

  try {
    fotoPendente = await processarImagemQuadrada(arquivo);
    fotoImg.src = URL.createObjectURL(fotoPendente);
    mostrarAviso(aviso, 'Prévia pronta. Clique em "Salvar alterações".', 'info');
  } catch {
    mostrarAviso(aviso, 'Não foi possível ler essa imagem.', 'erro');
  }
});

async function enviarFoto(blob) {
  const caminho = `${usuario.id}/avatar.webp`;
  const { error } = await supabase.storage
    .from('avatares')
    .upload(caminho, blob, { upsert: true, contentType: 'image/webp' });
  if (error) throw error;

  // ?v= muda a cada envio para o navegador não mostrar a foto antiga guardada em cache
  const { data } = supabase.storage.from('avatares').getPublicUrl(caminho);
  return `${data.publicUrl}?v=${Date.now()}`;
}

/* ---------- Salvar ---------- */

formPerfil.addEventListener('submit', async (evento) => {
  evento.preventDefault();

  const nome = nomeInput.value.trim();
  const email = emailInput.value.trim();
  const novaSenha = senhaInput.value;

  if (!nome) {
    nomeInput.focus();
    return mostrarAviso(aviso, 'Preencha o seu nome.', 'erro');
  }
  if (!email || !emailInput.checkValidity()) {
    emailInput.focus();
    return mostrarAviso(aviso, 'Digite um e-mail válido.', 'erro');
  }
  if (novaSenha && novaSenha.length < 8) {
    senhaInput.focus();
    return mostrarAviso(aviso, 'A nova senha deve ter pelo menos 8 caracteres.', 'erro');
  }

  const mudouNome = nome !== (perfil?.nome ?? '');
  const mudouEmail = email !== usuario.email;
  if (!mudouNome && !mudouEmail && !fotoPendente && !novaSenha) {
    return mostrarAviso(aviso, 'Nenhuma alteração foi feita.', 'info');
  }

  definirCarregando(botaoSalvar, true, 'Salvando...');
  const avisos = [];

  try {
    // Nome e foto: tabela perfis
    const mudancas = {};
    if (mudouNome) mudancas.nome = nome;
    if (fotoPendente) mudancas.foto_url = await enviarFoto(fotoPendente);
    if (Object.keys(mudancas).length) {
      const { error } = await supabase.from('perfis').update(mudancas).eq('id', usuario.id);
      if (error) throw error;
      Object.assign(perfil, mudancas);
      fotoPendente = null;
    }

    // E-mail e senha: Auth do Supabase
    if (mudouEmail || novaSenha) {
      const dados = {};
      if (mudouEmail) dados.email = email;
      if (novaSenha) dados.password = novaSenha;
      const { error } = await supabase.auth.updateUser(dados);
      if (error) throw error;
      if (mudouEmail)
        avisos.push('Enviamos um link para o novo e-mail. A troca vale depois que você confirmar.');
      senhaInput.value = '';
    }

    mostrarAviso(aviso, ['Alterações salvas!', ...avisos].join(' '), 'sucesso');

    // Atualiza o rodapé do menu na hora
    document.querySelectorAll('.usuario__nome').forEach((el) => (el.textContent = perfil.nome));
    if (perfil.foto_url) {
      document.querySelectorAll('.usuario__foto').forEach((el) => {
        el.style.backgroundImage = `url("${encodeURI(perfil.foto_url)}")`;
        el.textContent = '';
      });
    }
  } catch (erro) {
    mostrarAviso(aviso, traduzirErro(erro), 'erro');
  } finally {
    definirCarregando(botaoSalvar, false);
  }
});

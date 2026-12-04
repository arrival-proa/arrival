import { exigirLogin } from './auth.js';
import { tokenDeAcesso } from './api.js';

const numero = new Intl.NumberFormat('pt-BR');
const quando = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});

function preencher(id, valor) {
  const elemento = document.getElementById(id);
  if (elemento) elemento.textContent = numero.format(valor ?? 0);
}

function linhaDaTabela(celulas) {
  const linha = document.createElement('tr');
  celulas.forEach((texto) => {
    const celula = document.createElement('td');
    celula.textContent = texto;
    if (celulas.length === 1) celula.colSpan = 3;
    linha.append(celula);
  });
  return linha;
}

async function carregarPainel() {
  const resposta = await fetch('/api/admin', {
    headers: { authorization: `Bearer ${await tokenDeAcesso()}` },
  });
  if (!resposta.ok) throw new Error(String(resposta.status));
  const dados = await resposta.json();

  preencher('admin-contas', dados.contas);
  preencher('admin-roteiros-hoje', dados.roteiros.hoje);
  preencher('admin-roteiros-mes', dados.roteiros.mes);
  preencher('admin-plano-gratuito', dados.planos.gratuito);
  preencher('admin-plano-pro', dados.planos.pro);
  preencher('admin-plano-crew', dados.planos.crew);
  preencher('admin-buscas-hoje', dados.buscas.hoje);
  preencher('admin-buscas-mes', dados.buscas.mes);
  preencher('funil-voos', dados.funil.voos);
  preencher('funil-hoteis', dados.funil.hoteis);
  preencher('funil-restaurantes', dados.funil.restaurantes);
  preencher('funil-experiencias', dados.funil.experiencias);
  preencher('funil-roteiro', dados.funil.roteiro);

  const medidor = document.getElementById('cota-serpapi');
  if (dados.serpapi) {
    medidor.max = dados.serpapi.total;
    medidor.high = Math.round(dados.serpapi.total * 0.9);
    medidor.low = Math.round(dados.serpapi.total * 0.7);
    medidor.value = dados.serpapi.usadas;
    medidor.textContent = `${dados.serpapi.usadas} de ${dados.serpapi.total}`;
    preencher('admin-serpapi-usadas', dados.serpapi.usadas);
    preencher('admin-serpapi-total', dados.serpapi.total);
  } else {
    document.getElementById('admin-serpapi-usadas').textContent = 'indisponível';
  }

  const tabela = document.getElementById('admin-erros');
  tabela.replaceChildren(
    ...(dados.erros.length
      ? dados.erros.map((erro) =>
          linhaDaTabela([quando.format(new Date(erro.quando)), erro.origem, erro.mensagem]),
        )
      : [linhaDaTabela(['Nenhum erro nas últimas 24 horas.'])]),
  );

  const atualizado = document.getElementById('admin-atualizado');
  atualizado.dateTime = dados.atualizadoEm;
  atualizado.textContent = quando.format(new Date(dados.atualizadoEm));
}

async function iniciarAdmin() {
  await exigirLogin({ somenteAdmin: true });
  try {
    await carregarPainel();
  } catch {
    document
      .getElementById('admin-erros')
      .replaceChildren(linhaDaTabela(['Não foi possível carregar os números agora.']));
  }
}

iniciarAdmin();

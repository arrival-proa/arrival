import { supabase } from './supabase.js';
import { formatarDia, formatarReais } from './cards.js';

const dataCompleta = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const diaDaSemana = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  timeZone: 'UTC',
});

export function formatarData(valor) {
  return valor
    ? dataCompleta.format(new Date(`${String(valor).slice(0, 10)}T00:00:00Z`)).replace(/\./g, '')
    : '';
}

export async function listarRoteiros() {
  const { data, error } = await supabase
    .from('viagens')
    .select(
      'id, titulo, destino, data_ida, data_volta, custo_total, conversa_id, criado_em, itens_viagem(tipo, dia, ordem, dados)',
    )
    .order('criado_em', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export function diasDoRoteiro(viagem) {
  const porDia = new Map();
  [...(viagem.itens_viagem ?? [])]
    .sort((a, b) => String(a.dia).localeCompare(String(b.dia)) || a.ordem - b.ordem)
    .forEach((item) => {
      const chave = item.dia ?? 'sem-data';
      if (!porDia.has(chave)) porDia.set(chave, []);
      porDia.get(chave).push(item);
    });
  return [...porDia.entries()].map(([dia, itens]) => ({ dia: dia === 'sem-data' ? null : dia, itens }));
}

function contarDias(viagem) {
  if (!viagem.data_ida || !viagem.data_volta) return null;
  return Math.round((new Date(viagem.data_volta) - new Date(viagem.data_ida)) / 86400000) + 1;
}

function criarAtividade(item) {
  const fragmento = document.getElementById('modelo-atividade').content.cloneNode(true);
  const dados = item.dados ?? {};
  const hora = fragmento.querySelector('.atividade__hora');
  hora.textContent = dados.hora ?? '';
  if (dados.hora) hora.dateTime = dados.hora;
  fragmento.querySelector('.atividade__nome').textContent = dados.nome ?? '';
  fragmento.querySelector('.atividade__descricao').textContent = dados.descricao ?? '';
  if (dados.link) {
    const link = fragmento.querySelector('.atividade__acao');
    link.href = dados.link;
    link.hidden = false;
  }
  return fragmento;
}

export function criarRoteiro(viagem) {
  const fragmento = document.getElementById('modelo-roteiro').content.cloneNode(true);
  const artigo = fragmento.querySelector('.roteiro');
  artigo.dataset.id = viagem.id;
  artigo.setAttribute('aria-label', viagem.titulo ?? 'Roteiro');

  fragmento.querySelector('.roteiro__titulo').textContent =
    viagem.titulo ?? `Roteiro de viagem ${viagem.destino}`;
  const dias = contarDias(viagem);
  fragmento.querySelector('.roteiro__info').textContent = [
    viagem.data_ida && `${formatarData(viagem.data_ida)} a ${formatarData(viagem.data_volta)}`,
    dias && `${dias} dia${dias > 1 ? 's' : ''}`,
    `criado em ${formatarData(viagem.criado_em)}`,
  ]
    .filter(Boolean)
    .join(' · ');

  const lista = fragmento.querySelector('.roteiro__dias');
  diasDoRoteiro(viagem).forEach(({ dia, itens }, posicao) => {
    const diaFragmento = document.getElementById('modelo-dia').content.cloneNode(true);
    diaFragmento.querySelector('.dia__numero').textContent = `Dia ${posicao + 1}`;
    const tempo = diaFragmento.querySelector('time');
    if (dia) {
      tempo.dateTime = dia;
      tempo.textContent = diaDaSemana.format(new Date(`${dia}T00:00:00Z`)).replace(/\./g, '');
    }
    const atividades = diaFragmento.querySelector('.dia__itens');
    itens.forEach((item) => atividades.append(criarAtividade(item)));
    lista.append(diaFragmento);
  });

  const custo = fragmento.querySelector('.roteiro__custo');
  if (viagem.custo_total) {
    custo.append('Custo estimado das escolhas: ');
    const valor = document.createElement('strong');
    valor.textContent = formatarReais(viagem.custo_total);
    custo.append(valor);
  } else {
    custo.remove();
  }

  return fragmento;
}

export { formatarDia };

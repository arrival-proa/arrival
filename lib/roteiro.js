import { generateText, Output } from 'ai';
import { z } from 'zod';

const ETAPA_DO_TIPO = {
  voo: 'voos',
  hotel: 'hospedagem',
  restaurante: 'restaurantes',
  experiencia: 'experiencias',
};
const MAXIMO_DE_DIAS = 14;

function escolha(estado, etapa) {
  const item = estado?.selecoes?.[etapa];
  return item && !item.pulada ? item : null;
}

function somarDias(data, dias) {
  const nova = new Date(`${data}T00:00:00Z`);
  nova.setUTCDate(nova.getUTCDate() + dias);
  return nova.toISOString().slice(0, 10);
}

function hojeEmBrasilia() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

export function dadosDaViagem(estado) {
  const voo = escolha(estado, 'voos');
  const hotel = escolha(estado, 'hospedagem');
  const lugar = escolha(estado, 'restaurantes') ?? escolha(estado, 'experiencias');

  const ida =
    voo?.card?.ida?.partida?.slice(0, 10) ??
    voo?.busca?.ida ??
    hotel?.busca?.entrada ??
    hotel?.card?.entrada ??
    null;
  const volta =
    voo?.card?.volta?.partida?.slice(0, 10) ??
    voo?.busca?.volta ??
    hotel?.busca?.saida ??
    hotel?.card?.saida ??
    null;
  const cidade =
    hotel?.busca?.local ??
    lugar?.busca?.local ??
    voo?.card?.ida?.destino ??
    voo?.busca?.destino ??
    'Minha viagem';
  const destino = String(cidade).split(',').at(-1).trim() || String(cidade);

  const inicio = ida ?? hojeEmBrasilia();
  let fim = volta && volta >= inicio ? volta : somarDias(inicio, 2);
  if (fim > somarDias(inicio, MAXIMO_DE_DIAS - 1)) fim = somarDias(inicio, MAXIMO_DE_DIAS - 1);

  const custo = Object.values(estado?.selecoes ?? {}).reduce(
    (soma, item) => soma + (Number(item?.card?.preco) || 0),
    0,
  );

  return {
    destino,
    titulo: `Roteiro de viagem ${destino}`,
    dataIda: inicio,
    dataVolta: fim,
    custoTotal: custo,
  };
}

function diasEntre(inicio, fim) {
  const dias = [];
  for (let data = inicio; data <= fim; data = somarDias(data, 1)) dias.push(data);
  return dias;
}

function atividadeDe(etapa, estado, extra) {
  const item = escolha(estado, etapa);
  if (!item) return null;
  return { referencia: etapa, ...extra, nome: extra.nome ?? item.card.titulo };
}

export function planoAutomatico(estado, viagem) {
  const dias = diasEntre(viagem.dataIda, viagem.dataVolta);
  const voo = escolha(estado, 'voos')?.card;
  const hotel = escolha(estado, 'hospedagem')?.card;
  const ultimo = dias.length - 1;

  return dias.map((data, posicao) => {
    const atividades = [];
    if (posicao === 0) {
      if (voo)
        atividades.push(
          atividadeDe('voos', estado, {
            hora: voo.ida?.chegada?.slice(11, 16) || '10:00',
            tipo: 'voo',
            nome: `Chegada em ${viagem.destino}`,
            descricao: `${voo.titulo}, voo ${voo.ida?.numeroVoo ?? ''}`.trim(),
          }),
        );
      if (hotel)
        atividades.push(
          atividadeDe('hospedagem', estado, {
            hora: '15:00',
            tipo: 'hotel',
            nome: `Check-in: ${hotel.titulo}`,
            descricao: hotel.endereco ?? '',
          }),
        );
      const jantar = atividadeDe('restaurantes', estado, {
        hora: '20:00',
        tipo: 'restaurante',
        descricao: 'Jantar',
      });
      if (jantar) atividades.push(jantar);
    } else if (posicao === 1 || (dias.length === 2 && posicao === ultimo)) {
      const passeio = atividadeDe('experiencias', estado, {
        hora: '10:00',
        tipo: 'experiencia',
        descricao: 'Passeio escolhido com a Ari',
      });
      if (passeio) atividades.push(passeio);
    }
    if (posicao > 0 && posicao < ultimo && !atividades.length) {
      atividades.push({
        hora: '10:00',
        tipo: 'experiencia',
        nome: 'Dia livre para explorar',
        descricao: `Conheça ${viagem.destino} no seu ritmo`,
      });
    }
    if (posicao === ultimo && posicao > 0) {
      if (hotel)
        atividades.push(
          atividadeDe('hospedagem', estado, {
            hora: '11:00',
            tipo: 'hotel',
            nome: `Check-out: ${hotel.titulo}`,
            descricao: '',
          }),
        );
      if (voo?.volta)
        atividades.push(
          atividadeDe('voos', estado, {
            hora: voo.volta.partida?.slice(11, 16) || '18:00',
            tipo: 'voo',
            nome: `Voo de volta para ${voo.volta.destino}`,
            descricao: `${voo.titulo}, voo ${voo.volta.numeroVoo ?? ''}`.trim(),
          }),
        );
    }
    return { data, atividades: atividades.filter(Boolean) };
  });
}

const esquema = z.object({
  dias: z.array(
    z.object({
      data: z.string().describe('AAAA-MM-DD'),
      atividades: z.array(
        z.object({
          hora: z.string().describe('HH:MM'),
          tipo: z.enum(['voo', 'hotel', 'restaurante', 'experiencia']),
          nome: z.string(),
          descricao: z.string(),
          referencia: z
            .enum(['voos', 'hospedagem', 'restaurantes', 'experiencias'])
            .nullable()
            .describe('Etapa da escolha usada, ou null para sugestão livre'),
        }),
      ),
    }),
  ),
});

export async function planoComIA(modelo, estado, viagem) {
  const escolhas = Object.entries(estado?.selecoes ?? {})
    .filter(([, item]) => item && !item.pulada)
    .map(([etapa, item]) => `- ${etapa}: ${JSON.stringify(item.card)}`)
    .join('\n');

  const { output } = await generateText({
    model: modelo,
    output: Output.object({ schema: esquema }),
    prompt: `Monte o roteiro dia a dia de uma viagem para ${viagem.destino}, de ${viagem.dataIda} a ${viagem.dataVolta}.
Use todas as escolhas abaixo nos dias e horários certos (voo de ida no primeiro dia, check-in depois da chegada, check-out e voo de volta no último dia).
Complete os dias com no máximo 3 sugestões curtas de atividades típicas do destino, marcadas com referencia null.
Descrições curtas, em português do Brasil. Não invente preços nem links.

Escolhas:
${escolhas || '- nenhuma escolha feita'}`,
  });

  const dias = output?.dias ?? [];
  if (!dias.length) throw new Error('Plano vazio');
  return dias.slice(0, MAXIMO_DE_DIAS);
}

export function itensDoPlano(plano, estado, viagemId) {
  const itens = [];
  plano.forEach(({ data, atividades }) => {
    atividades.forEach((atividade, ordem) => {
      const card = atividade.referencia ? escolha(estado, atividade.referencia)?.card : null;
      const tipo = ETAPA_DO_TIPO[atividade.tipo] ? atividade.tipo : 'experiencia';
      itens.push({
        viagem_id: viagemId,
        tipo,
        dia: /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : null,
        ordem,
        dados: {
          hora: /^\d{2}:\d{2}$/.test(atividade.hora) ? atividade.hora : null,
          nome: String(atividade.nome).slice(0, 120),
          descricao: String(atividade.descricao ?? '').slice(0, 300),
          link: card?.link ?? null,
          preco: card?.preco ?? null,
        },
      });
    });
  });
  return itens;
}

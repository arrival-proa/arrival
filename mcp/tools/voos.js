import {
  comReserva,
  consultarSerpApi,
  filtrarPorPreco,
  ordenarComVariedade,
  paginar,
  sementeDe,
} from './serpapi.js';

const COMPANHIAS = [
  { nome: 'LATAM', codigo: 'LA' },
  { nome: 'GOL', codigo: 'G3' },
  { nome: 'Azul', codigo: 'AD' },
  { nome: 'TAP Air Portugal', codigo: 'TP' },
  { nome: 'Air France', codigo: 'AF' },
];

function linkDoGoogleVoos({ origem, destino, ida, volta }) {
  const busca = `Voos de ${origem} para ${destino} em ${ida}${volta ? ` volta ${volta}` : ''}`;
  return `https://www.google.com/travel/flights?hl=pt-BR&curr=BRL&q=${encodeURIComponent(busca)}`;
}

function somarMinutos(dataHora, minutos) {
  const data = new Date(`${dataHora}:00Z`);
  data.setUTCMinutes(data.getUTCMinutes() + minutos);
  return data.toISOString().slice(0, 16);
}

function trechoDeExemplo({ origem, destino, data, hora, duracaoMin, escalas, companhia, numero }) {
  const partida = `${data}T${hora}`;
  return {
    origem,
    destino,
    partida,
    chegada: somarMinutos(partida, duracaoMin),
    duracaoMin,
    escalas,
    numeroVoo: `${companhia.codigo}${numero}`,
  };
}

function voosDeExemplo({ origem, destino, ida, volta, adultos }) {
  const semente = sementeDe(origem, destino, ida);
  const duracaoBase = 90 + (semente % 600);
  const horarios = ['06:10', '08:40', '11:30', '14:15', '17:20', '19:45', '22:05', '23:50'];

  return horarios.map((hora, posicao) => {
    const companhia = COMPANHIAS[(semente + posicao) % COMPANHIAS.length];
    const escalas = posicao % 3 === 2 ? 1 : 0;
    const duracaoMin = duracaoBase + escalas * 95;
    const precoPorPessoa = Math.round(
      (350 + (semente % 900) + posicao * 140 - escalas * 120) * (volta ? 1.8 : 1),
    );
    const co2Tipico = Math.round(duracaoMin * 1.6);
    const co2Kg = Math.round(co2Tipico * (0.85 + posicao * 0.12));
    const numero = 3000 + ((semente >>> posicao) % 6000);

    return {
      tipo: 'voo',
      id: `voo-${origem}-${destino}-${ida}-${posicao}`,
      titulo: `${companhia.nome} · ${origem} → ${destino}`,
      companhia: companhia.nome,
      logo: null,
      preco: precoPorPessoa * adultos,
      adultos,
      classe: 'Econômica',
      bagagem: 'Bagagem de mão inclusa',
      ida: trechoDeExemplo({ origem, destino, data: ida, hora, duracaoMin, escalas, companhia, numero }),
      volta: volta
        ? trechoDeExemplo({
            origem: destino,
            destino: origem,
            data: volta,
            hora: horarios[(posicao + 1) % 3],
            duracaoMin,
            escalas,
            companhia,
            numero: numero + 1,
          })
        : null,
      co2Kg,
      co2TipicoKg: co2Tipico,
      co2DiferencaPct: Math.round(((co2Kg - co2Tipico) / co2Tipico) * 100),
      link: linkDoGoogleVoos({ origem, destino, ida, volta }),
      dadoDeExemplo: true,
    };
  });
}

function trechoReal(segmentos, totalMin) {
  const primeiro = segmentos[0];
  const ultimo = segmentos.at(-1);
  return {
    origem: primeiro.departure_airport?.id,
    destino: ultimo.arrival_airport?.id,
    partida: primeiro.departure_airport?.time?.replace(' ', 'T'),
    chegada: ultimo.arrival_airport?.time?.replace(' ', 'T'),
    duracaoMin: totalMin,
    escalas: segmentos.length - 1,
    numeroVoo: primeiro.flight_number,
  };
}

function converterVooReal(opcao, posicao, busca, linkDaBusca) {
  const segmentos = opcao.flights ?? [];
  const carbono = opcao.carbon_emissions ?? {};
  const companhia = segmentos[0]?.airline ?? 'Companhia aérea';
  const ida = trechoReal(segmentos, opcao.total_duration);

  return {
    tipo: 'voo',
    id: `voo-${busca.origem}-${busca.destino}-${busca.ida}-${posicao}`,
    titulo: `${companhia} · ${ida.origem} → ${ida.destino}`,
    companhia,
    logo: opcao.airline_logo ?? segmentos[0]?.airline_logo ?? null,
    preco: opcao.price ?? null,
    adultos: busca.adultos,
    classe: segmentos[0]?.travel_class ?? 'Econômica',
    bagagem: null,
    ida,
    volta: null,
    idaEVolta: Boolean(busca.volta),
    co2Kg: carbono.this_flight ? Math.round(carbono.this_flight / 1000) : null,
    co2TipicoKg: carbono.typical_for_this_route ? Math.round(carbono.typical_for_this_route / 1000) : null,
    co2DiferencaPct: carbono.difference_percent ?? null,
    link: linkDaBusca ?? linkDoGoogleVoos(busca),
    dadoDeExemplo: false,
  };
}

export async function buscarVoos({
  origem,
  destino,
  ida,
  volta,
  adultos = 1,
  soDiretos = false,
  precoMaximo,
  pagina = 1,
}) {
  const busca = { origem: origem.toUpperCase(), destino: destino.toUpperCase(), ida, volta, adultos };

  const lista = await comReserva(
    async () => {
      const resposta = await consultarSerpApi({
        engine: 'google_flights',
        departure_id: busca.origem,
        arrival_id: busca.destino,
        outbound_date: ida,
        return_date: volta,
        type: volta ? 1 : 2,
        adults: adultos,
        stops: soDiretos ? 1 : undefined,
      });
      const opcoes = [...(resposta.best_flights ?? []), ...(resposta.other_flights ?? [])];
      const linkDaBusca = resposta.search_metadata?.google_flights_url ?? null;
      return opcoes.map((opcao, posicao) => converterVooReal(opcao, posicao, busca, linkDaBusca));
    },
    () => voosDeExemplo(busca),
  );

  const filtrada = soDiretos ? lista.filter((voo) => voo.ida.escalas === 0) : lista;
  return paginar(
    ordenarComVariedade(filtrarPorPreco(filtrada.length ? filtrada : lista, precoMaximo)),
    pagina,
  );
}

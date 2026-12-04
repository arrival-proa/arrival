import { comReserva, consultarSerpApi, filtrarPorPreco, numeroDe, sementeDe } from './serpapi.js';

function noitesEntre(entrada, saida) {
  const dias = Math.round((new Date(saida) - new Date(entrada)) / 86400000);
  return Math.max(dias, 1);
}

function linkDoMapa(nome, local) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${nome} ${local}`)}`;
}

const REDES =
  /\b(ibis|novotel|mercure|accor|hilton|marriott|sheraton|radisson|wyndham|hampton|holiday inn|best western|comfort|quality|bourbon|blue tree|transamerica|intercity|nacional inn|slaviero|tulip|windsor|atlantica|mcdonald'?s|burger king|outback|madero|coco bambu|subway|habib'?s|giraffas|spoleto|starbucks|kfc|pizza hut|domino'?s|bob'?s|china in box|applebee'?s|fogo de ch[aã]o)\b/i;

function ehNegocioLocal(nome) {
  return !REDES.test(nome ?? '');
}

function notaDeExemplo(semente, posicao) {
  return Math.round((4 + ((semente >>> posicao) % 9) / 10) * 10) / 10;
}

const NOMES_DE_HOTEL = ['Hotel Central', 'Pousada Jardim', 'Hotel Boulevard', 'Residence Vista'];
const COMODIDADES = ['Wi-Fi', 'Café da manhã', 'Ar-condicionado', 'Piscina', 'Academia', 'Recepção 24h'];

function hoteisDeExemplo({ local, entrada, saida, adultos }) {
  const semente = sementeDe(local, entrada);
  const noites = noitesEntre(entrada, saida);

  return NOMES_DE_HOTEL.map((nome, posicao) => {
    const porNoite = 180 + ((semente >>> posicao) % 420) + posicao * 60;
    return {
      tipo: 'hotel',
      id: `hotel-${semente}-${posicao}`,
      titulo: `${nome} ${local.split(',')[0]}`,
      endereco: local,
      preco: porNoite * noites,
      precoPorNoite: porNoite,
      noites,
      entrada,
      saida,
      adultos,
      nota: notaDeExemplo(semente, posicao),
      comodidades: COMODIDADES.slice(posicao % 3, (posicao % 3) + 3),
      imagem: null,
      link: `https://www.google.com/travel/hotels?q=${encodeURIComponent(`hotéis em ${local}`)}`,
      negocioLocal: true,
      dadoDeExemplo: true,
    };
  });
}

export async function buscarHoteis({ local, entrada, saida, adultos = 1, precoMaximo }) {
  const noites = noitesEntre(entrada, saida);

  const lista = await comReserva(
    async () => {
      const resposta = await consultarSerpApi({
        engine: 'google_hotels',
        q: local,
        check_in_date: entrada,
        check_out_date: saida,
        adults: adultos,
      });
      return (resposta.properties ?? []).slice(0, 4).map((hotel, posicao) => {
        const porNoite = hotel.rate_per_night?.extracted_lowest ?? null;
        const total = hotel.total_rate?.extracted_lowest ?? (porNoite ? porNoite * noites : null);
        return {
          tipo: 'hotel',
          id: `hotel-${sementeDe(hotel.name)}-${posicao}`,
          titulo: hotel.name,
          endereco: hotel.description ?? local,
          preco: total,
          precoPorNoite: porNoite,
          noites,
          entrada,
          saida,
          adultos,
          nota: hotel.overall_rating ?? null,
          comodidades: (hotel.amenities ?? []).slice(0, 3),
          imagem: hotel.images?.[0]?.thumbnail ?? null,
          link: hotel.link ?? `https://www.google.com/travel/hotels?q=${encodeURIComponent(hotel.name)}`,
          negocioLocal: ehNegocioLocal(hotel.name),
          dadoDeExemplo: false,
        };
      });
    },
    () => hoteisDeExemplo({ local, entrada, saida, adultos }),
  );

  return filtrarPorPreco(lista, precoMaximo);
}

const FAIXA_DE_PRECO = { $: 40, $$: 90, $$$: 180, $$$$: 320 };

function lugarReal(lugar, posicao, tipo, local) {
  return {
    tipo,
    id: `${tipo}-${lugar.place_id ?? sementeDe(lugar.title)}-${posicao}`,
    titulo: lugar.title,
    endereco: lugar.address ?? local,
    categoria: lugar.type ?? null,
    preco: FAIXA_DE_PRECO[lugar.price] ?? numeroDe(lugar.price),
    faixaDePreco: lugar.price ?? null,
    nota: lugar.rating ?? null,
    avaliacoes: lugar.reviews ?? null,
    imagem: lugar.thumbnail ?? null,
    link:
      lugar.website ??
      (lugar.place_id
        ? `https://www.google.com/maps/place/?q=place_id:${lugar.place_id}`
        : linkDoMapa(lugar.title, local)),
    negocioLocal: tipo === 'restaurante' && ehNegocioLocal(lugar.title),
    dadoDeExemplo: false,
  };
}

async function buscarNoMapa(consulta, tipo, local) {
  const resposta = await consultarSerpApi({ engine: 'google_maps', type: 'search', q: consulta });
  return (resposta.local_results ?? [])
    .slice(0, 4)
    .map((lugar, posicao) => lugarReal(lugar, posicao, tipo, local));
}

const NOMES_DE_RESTAURANTE = ['Bistrô da Praça', 'Cantina do Centro', 'Casa do Sabor', 'Terraço Gourmet'];
const REFEICOES = { cafe: 'café da manhã', almoco: 'almoço', jantar: 'jantar' };

export async function buscarRestaurantes({ local, refeicao, tipoCozinha }) {
  const descricao = [tipoCozinha, refeicao && REFEICOES[refeicao]].filter(Boolean).join(' para ');

  return comReserva(
    () => buscarNoMapa(`restaurante ${descricao} perto de ${local}`, 'restaurante', local),
    () => {
      const semente = sementeDe(local, descricao);
      return NOMES_DE_RESTAURANTE.map((nome, posicao) => ({
        tipo: 'restaurante',
        id: `restaurante-${semente}-${posicao}`,
        titulo: nome,
        endereco: local,
        categoria: tipoCozinha ? `Cozinha ${tipoCozinha}` : 'Restaurante',
        preco: [60, 95, 140, 210][posicao],
        faixaDePreco: ['$', '$$', '$$', '$$$'][posicao],
        nota: notaDeExemplo(semente, posicao),
        avaliacoes: 120 + ((semente >>> posicao) % 900),
        imagem: null,
        link: linkDoMapa(nome, local),
        negocioLocal: true,
        dadoDeExemplo: true,
      }));
    },
  );
}

const TIPOS_DE_EXPERIENCIA = {
  museu: ['Museu de Arte', 'Museu Histórico', 'Centro Cultural', 'Galeria Municipal'],
  ponto_turistico: ['Mirante', 'Praça Central', 'Catedral', 'Parque da Cidade'],
  passeio: ['Passeio de barco', 'Tour a pé pelo centro', 'Passeio de bicicleta', 'Trilha guiada'],
  shopping: ['Mercado Municipal', 'Feira de artesanato', 'Shopping Center', 'Rua de compras'],
};
const CONSULTAS = {
  museu: 'museus',
  ponto_turistico: 'pontos turísticos',
  passeio: 'passeios turísticos',
  shopping: 'compras',
};

export async function buscarExperiencias({ local, tipo }) {
  return comReserva(
    () => buscarNoMapa(`${CONSULTAS[tipo] ?? 'atrações turísticas'} em ${local}`, 'experiencia', local),
    () => {
      const semente = sementeDe(local, tipo ?? '');
      const nomes = TIPOS_DE_EXPERIENCIA[tipo] ?? [
        TIPOS_DE_EXPERIENCIA.ponto_turistico[0],
        TIPOS_DE_EXPERIENCIA.museu[0],
        TIPOS_DE_EXPERIENCIA.passeio[0],
        TIPOS_DE_EXPERIENCIA.shopping[0],
      ];
      const cidade = local.split(',').at(-1).trim();
      return nomes.map((nome, posicao) => ({
        tipo: 'experiencia',
        id: `experiencia-${semente}-${posicao}`,
        titulo: `${nome} de ${cidade}`,
        endereco: local,
        categoria: nome,
        preco: [0, 45, 120, 0][posicao],
        faixaDePreco: null,
        nota: notaDeExemplo(semente, posicao),
        avaliacoes: 300 + ((semente >>> posicao) % 2000),
        imagem: null,
        link: linkDoMapa(nome, cidade),
        dadoDeExemplo: true,
      }));
    },
  );
}

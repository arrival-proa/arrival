const DESTINOS = [
  ['sao paulo', 'GRU', 'São Paulo'],
  ['guarulhos', 'GRU', 'São Paulo'],
  ['campinas', 'VCP', 'Campinas'],
  ['rio de janeiro', 'GIG', 'Rio de Janeiro'],
  ['brasilia', 'BSB', 'Brasília'],
  ['belo horizonte', 'CNF', 'Belo Horizonte'],
  ['salvador', 'SSA', 'Salvador'],
  ['fortaleza', 'FOR', 'Fortaleza'],
  ['recife', 'REC', 'Recife'],
  ['natal', 'NAT', 'Natal'],
  ['maceio', 'MCZ', 'Maceió'],
  ['joao pessoa', 'JPA', 'João Pessoa'],
  ['porto alegre', 'POA', 'Porto Alegre'],
  ['curitiba', 'CWB', 'Curitiba'],
  ['florianopolis', 'FLN', 'Florianópolis'],
  ['foz do iguacu', 'IGU', 'Foz do Iguaçu'],
  ['manaus', 'MAO', 'Manaus'],
  ['belem', 'BEL', 'Belém'],
  ['porto seguro', 'BPS', 'Porto Seguro'],
  ['lisboa', 'LIS', 'Lisboa'],
  ['portugal', 'LIS', 'Lisboa'],
  ['porto', 'OPO', 'Porto'],
  ['madri', 'MAD', 'Madri'],
  ['madrid', 'MAD', 'Madri'],
  ['espanha', 'MAD', 'Madri'],
  ['barcelona', 'BCN', 'Barcelona'],
  ['paris', 'CDG', 'Paris'],
  ['franca', 'CDG', 'Paris'],
  ['londres', 'LHR', 'Londres'],
  ['inglaterra', 'LHR', 'Londres'],
  ['roma', 'FCO', 'Roma'],
  ['italia', 'FCO', 'Roma'],
  ['milao', 'MXP', 'Milão'],
  ['veneza', 'VCE', 'Veneza'],
  ['amsterda', 'AMS', 'Amsterdã'],
  ['berlim', 'BER', 'Berlim'],
  ['frankfurt', 'FRA', 'Frankfurt'],
  ['atenas', 'ATH', 'Atenas'],
  ['istambul', 'IST', 'Istambul'],
  ['dubai', 'DXB', 'Dubai'],
  ['cairo', 'CAI', 'Cairo'],
  ['cidade do cabo', 'CPT', 'Cidade do Cabo'],
  ['bangkok', 'BKK', 'Bangkok'],
  ['tailandia', 'BKK', 'Bangkok'],
  ['toquio', 'HND', 'Tóquio'],
  ['japao', 'HND', 'Tóquio'],
  ['sydney', 'SYD', 'Sydney'],
  ['nova york', 'JFK', 'Nova York'],
  ['nova iorque', 'JFK', 'Nova York'],
  ['miami', 'MIA', 'Miami'],
  ['orlando', 'MCO', 'Orlando'],
  ['los angeles', 'LAX', 'Los Angeles'],
  ['california', 'LAX', 'Los Angeles'],
  ['sao francisco', 'SFO', 'São Francisco'],
  ['las vegas', 'LAS', 'Las Vegas'],
  ['chicago', 'ORD', 'Chicago'],
  ['toronto', 'YYZ', 'Toronto'],
  ['cancun', 'CUN', 'Cancún'],
  ['cidade do mexico', 'MEX', 'Cidade do México'],
  ['buenos aires', 'EZE', 'Buenos Aires'],
  ['argentina', 'EZE', 'Buenos Aires'],
  ['santiago', 'SCL', 'Santiago'],
  ['chile', 'SCL', 'Santiago'],
  ['montevideu', 'MVD', 'Montevidéu'],
  ['lima', 'LIM', 'Lima'],
  ['bogota', 'BOG', 'Bogotá'],
];

const MESES = [
  'janeiro',
  'fevereiro',
  'marco',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const NUMEROS = { uma: 1, um: 1, duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8 };

function normalizar(texto) {
  return String(texto ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

function acharLugares(texto) {
  const achados = [];
  DESTINOS.forEach(([nome, iata, cidade]) => {
    const busca = new RegExp(`\\b${nome}\\b`, 'g');
    let resultado = busca.exec(texto);
    while (resultado) {
      const posicao = resultado.index;
      const coberto = achados.some((item) => posicao >= item.posicao && posicao < item.fim);
      if (!coberto) achados.push({ iata, cidade, posicao, fim: posicao + nome.length });
      resultado = busca.exec(texto);
    }
  });
  return achados.sort((a, b) => a.posicao - b.posicao);
}

function escolherRota(texto, lugares) {
  const antes = (lugar) => texto.slice(Math.max(0, lugar.posicao - 14), lugar.posicao);
  const origem = lugares.find((lugar) => /\b(de|do|da|desde)\s+$/.test(antes(lugar)));
  const destino = lugares.find(
    (lugar) => lugar !== origem && /\b(para|pra|pro|ate|a|em|conhecer)\s+(a\s+|o\s+)?$/.test(antes(lugar)),
  );
  if (origem && destino) return { origem, destino };
  if (lugares.length >= 2)
    return { origem: lugares[0], destino: lugares.find((l) => l.iata !== lugares[0].iata) };
  return null;
}

function dataIso(ano, mes, dia) {
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function anoProvavel(mes, dia, hoje) {
  const atual = Number(hoje.slice(0, 4));
  return dataIso(atual, mes, dia) >= hoje ? atual : atual + 1;
}

function acharDatas(texto, hoje) {
  const meses = MESES.join('|');
  let partes = texto.match(
    new RegExp(
      `(\\d{1,2})\\s*de\\s*(${meses})\\s*(?:a|ate|e|-)\\s*(\\d{1,2})\\s*de\\s*(${meses})(?:\\s*de\\s*(\\d{4}))?`,
    ),
  );
  if (partes) {
    const [, diaIda, mesIda, diaVolta, mesVolta, ano] = partes;
    const mi = MESES.indexOf(mesIda) + 1;
    const mv = MESES.indexOf(mesVolta) + 1;
    const anoIda = ano ? Number(ano) - (mv < mi ? 1 : 0) : anoProvavel(mi, Number(diaIda), hoje);
    const anoVolta = mv < mi ? anoIda + 1 : anoIda;
    return { ida: dataIso(anoIda, mi, diaIda), volta: dataIso(anoVolta, mv, diaVolta) };
  }
  partes = texto.match(
    new RegExp(`(\\d{1,2})\\s*(?:a|ate|e|-)\\s*(\\d{1,2})\\s*de\\s*(${meses})(?:\\s*de\\s*(\\d{4}))?`),
  );
  if (partes) {
    const [, diaIda, diaVolta, nomeDoMes, ano] = partes;
    const mes = MESES.indexOf(nomeDoMes) + 1;
    const anoFinal = ano ? Number(ano) : anoProvavel(mes, Number(diaIda), hoje);
    return { ida: dataIso(anoFinal, mes, diaIda), volta: dataIso(anoFinal, mes, diaVolta) };
  }
  partes = texto.match(
    /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s*(?:a|ate|-)\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/,
  );
  if (partes) {
    const [, diaIda, mesIda, anoIda, diaVolta, mesVolta, anoVolta] = partes;
    const completar = (ano) => (ano ? (ano.length === 2 ? 2000 + Number(ano) : Number(ano)) : null);
    const anoBase =
      completar(anoIda) ?? completar(anoVolta) ?? anoProvavel(Number(mesIda), Number(diaIda), hoje);
    const anoFim = completar(anoVolta) ?? (Number(mesVolta) < Number(mesIda) ? anoBase + 1 : anoBase);
    return { ida: dataIso(anoBase, mesIda, diaIda), volta: dataIso(anoFim, mesVolta, diaVolta) };
  }
  return null;
}

function acharPessoas(texto) {
  const partes = texto.match(
    /\b(\d{1,2}|uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito)\s+(pessoas?|adultos?|viajantes?)\b/,
  );
  if (partes) return Number(partes[1]) || NUMEROS[partes[1]];
  if (/\b(casal|eu e (minha|meu)|nos dois|nos duas)\b/.test(texto)) return 2;
  if (/\b(sozinh[oa]|so eu)\b/.test(texto)) return 1;
  return null;
}

export function lerPedidoDeViagem(mensagem, hoje) {
  const texto = normalizar(mensagem);
  const rota = escolherRota(texto, acharLugares(texto));
  const datas = acharDatas(texto, hoje);
  const adultos = acharPessoas(texto);
  if (!rota?.origem || !rota?.destino || !datas || !adultos) return null;
  if (datas.ida < hoje || datas.volta < datas.ida) return null;
  return {
    origem: rota.origem.iata,
    destino: rota.destino.iata,
    cidadeDestino: rota.destino.cidade,
    ida: datas.ida,
    volta: datas.volta,
    adultos,
  };
}

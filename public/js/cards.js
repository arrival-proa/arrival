const reais = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});
const diaCurto = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const diaLongo = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

export const NOMES_DAS_ETAPAS = {
  voos: 'Voo',
  hospedagem: 'Hospedagem',
  restaurantes: 'Restaurante',
  experiencias: 'Experiência',
};

export function formatarReais(valor) {
  return valor == null || Number.isNaN(Number(valor)) ? 'Consultar' : reais.format(valor);
}

function data(valor) {
  return new Date(`${String(valor).slice(0, 10)}T00:00:00Z`);
}

export function formatarDia(valor, formato = diaCurto) {
  return valor ? formato.format(data(valor)).replace('.', '') : '';
}

function hora(valor) {
  return valor ? String(valor).slice(11, 16) : '';
}

function duracao(minutos) {
  if (!minutos) return '';
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return `${horas}h${String(resto).padStart(2, '0')}`;
}

function etiqueta(texto) {
  const item = document.createElement('li');
  item.textContent = texto;
  return item;
}

function seloNegocioLocal() {
  const item = etiqueta('Negócio local');
  item.className = 'etiqueta-local';
  const icone = document.createElement('span');
  icone.className = 'icone icone--local icone--mini';
  icone.setAttribute('aria-hidden', 'true');
  item.prepend(icone);
  return item;
}

function seloDoOrcamento(card) {
  if (card.acimaDoOrcamento) {
    const valor = Number(card.acimaDoOrcamento) > 0 ? ` em ${formatarReais(card.acimaDoOrcamento)}` : '';
    const item = etiqueta(`Acima do orçamento${valor}`);
    item.className = 'etiqueta-alerta';
    return item;
  }
  if (card.dentroDoOrcamento) {
    const item = etiqueta('Dentro do orçamento');
    item.className = 'etiqueta-ok';
    return item;
  }
  return null;
}

function linhaDeTrecho(rotulo, trecho) {
  const linha = document.createElement('tr');
  const cabeca = document.createElement('th');
  cabeca.scope = 'row';
  cabeca.textContent = rotulo;
  const colunas = [
    formatarDia(trecho.partida, diaLongo),
    trecho.numeroVoo ?? '',
    `${trecho.origem ?? ''} ${hora(trecho.partida)}`,
    `${trecho.destino ?? ''} ${hora(trecho.chegada)}`,
    duracao(trecho.duracaoMin),
    trecho.escalas ? `${trecho.escalas} escala${trecho.escalas > 1 ? 's' : ''}` : 'Direto',
  ].map((texto) => {
    const celula = document.createElement('td');
    celula.textContent = texto;
    return celula;
  });
  linha.append(cabeca, ...colunas);
  return linha;
}

export function textoDoCarbono(card) {
  if (card.co2Kg == null) return null;
  let texto = `${card.co2Kg} kg de CO₂`;
  if (card.co2DiferencaPct != null && card.co2DiferencaPct !== 0) {
    const sentido = card.co2DiferencaPct < 0 ? 'abaixo' : 'acima';
    texto += ` · ${Math.abs(card.co2DiferencaPct)}% ${sentido} da média da rota`;
  } else if (card.co2DiferencaPct === 0) {
    texto += ' · na média da rota';
  }
  return texto;
}

function criarCardVoo(card) {
  const fragmento = document.getElementById('modelo-card-voo').content.cloneNode(true);
  const artigo = fragmento.querySelector('.card-voo');

  if (card.logo) fragmento.querySelector('.card-voo__logo').src = card.logo;
  fragmento.querySelector('.card-voo__companhia').textContent = card.companhia ?? card.titulo;

  const etiquetas = fragmento.querySelector('.card-voo__etiquetas');
  const datas = [card.ida?.partida, card.volta?.partida].filter(Boolean).map((valor) => formatarDia(valor));
  if (datas.length) etiquetas.append(etiqueta(datas.join(' – ')));
  etiquetas.append(etiqueta(card.volta || card.idaEVolta ? 'ida e volta' : 'só ida'));
  if (card.classe) etiquetas.append(etiqueta(card.classe.toLowerCase()));
  if (card.bagagem) etiquetas.append(etiqueta(card.bagagem.toLowerCase()));
  if (card.adultos > 1) etiquetas.append(etiqueta(`${card.adultos} pessoas`));
  const orcamento = seloDoOrcamento(card);
  if (orcamento) etiquetas.append(orcamento);
  if (card.dadoDeExemplo) etiquetas.append(etiqueta('dado de exemplo'));

  fragmento.querySelector('.card-voo__preco').textContent = formatarReais(card.preco);

  const corpo = fragmento.querySelector('tbody');
  if (card.ida) corpo.append(linhaDeTrecho('Ida', card.ida));
  if (card.volta) corpo.append(linhaDeTrecho('Volta', card.volta));

  const carbono = textoDoCarbono(card);
  if (carbono) {
    const selo = fragmento.querySelector('.etiqueta-co2');
    selo.hidden = false;
    selo.querySelector('.etiqueta-co2__texto').textContent = carbono;
    if (card.co2DiferencaPct <= -10) selo.classList.add('etiqueta-co2--baixa');
    if (card.co2DiferencaPct >= 10) selo.classList.add('etiqueta-co2--alta');
  }

  fragmento.querySelector('.card__link').href = card.link;
  artigo.dataset.id = card.id;
  return fragmento;
}

function precoDoLugar(card) {
  const preco = document.createElement('span');
  const detalhe = document.createElement('small');

  if (card.tipo === 'hotel') {
    preco.textContent = formatarReais(card.preco);
    detalhe.textContent = card.precoPorNoite
      ? `${formatarReais(card.precoPorNoite)} por noite`
      : 'total da estadia';
  } else if (card.preco === 0) {
    preco.textContent = 'Grátis';
  } else if (card.preco != null) {
    preco.textContent = `~${formatarReais(card.preco)}`;
    detalhe.textContent = 'por pessoa';
  } else {
    preco.textContent = card.faixaDePreco ?? 'Consultar';
  }
  return detalhe.textContent ? [preco, detalhe] : [preco];
}

const TEXTO_DO_LINK = {
  hotel: 'Ver hospedagem',
  restaurante: 'Ver no mapa',
  experiencia: 'Ver no mapa',
};

function criarCardLugar(card) {
  const fragmento = document.getElementById('modelo-card-lugar').content.cloneNode(true);
  const artigo = fragmento.querySelector('.card-lugar');

  if (card.imagem) fragmento.querySelector('.card-lugar__imagem').src = card.imagem;
  fragmento.querySelector('.card-lugar__titulo').textContent = card.titulo;
  fragmento.querySelector('.card-lugar__info').textContent = [card.categoria, card.endereco]
    .filter(Boolean)
    .join(' · ');

  const etiquetas = fragmento.querySelector('.card-lugar__etiquetas');
  if (card.negocioLocal) etiquetas.append(seloNegocioLocal());
  if (card.nota)
    etiquetas.append(etiqueta(`★ ${card.nota}${card.avaliacoes ? ` (${card.avaliacoes})` : ''}`));
  if (card.noites) etiquetas.append(etiqueta(`${card.noites} noite${card.noites > 1 ? 's' : ''}`));
  (card.comodidades ?? []).forEach((item) => etiquetas.append(etiqueta(item)));
  const orcamento = seloDoOrcamento(card);
  if (orcamento) etiquetas.append(orcamento);
  if (card.dadoDeExemplo) etiquetas.append(etiqueta('dado de exemplo'));

  fragmento.querySelector('.card-lugar__preco').append(...precoDoLugar(card));

  const link = fragmento.querySelector('.card__link');
  link.href = card.link;
  link.firstChild.textContent = `${TEXTO_DO_LINK[card.tipo] ?? 'Ver no site'} `;

  artigo.dataset.id = card.id;
  return fragmento;
}

export function criarCard(card, { aoSelecionar, escolhido = false } = {}) {
  const fragmento = card.tipo === 'voo' ? criarCardVoo(card) : criarCardLugar(card);
  const artigo = fragmento.querySelector('article');
  const botao = fragmento.querySelector('.card__selecionar');

  if (escolhido) {
    artigo.classList.add('card--escolhido');
    botao.textContent = 'Escolhido';
  }

  if (aoSelecionar) {
    botao.addEventListener('click', () => aoSelecionar(card, artigo));
  } else {
    botao.disabled = !escolhido;
    if (!escolhido) botao.hidden = true;
  }
  return fragmento;
}

export function criarRevisao(estado, aoGerar) {
  const fragmento = document.getElementById('modelo-revisao').content.cloneNode(true);
  const lista = fragmento.querySelector('.revisao__itens');
  let total = 0;

  Object.entries(NOMES_DAS_ETAPAS).forEach(([etapa, nome]) => {
    const escolha = estado?.selecoes?.[etapa];
    const item = document.createElement('li');
    const rotulo = document.createElement('span');
    rotulo.className = 'revisao__etapa';
    rotulo.textContent = nome;
    const titulo = document.createElement('span');
    const preco = document.createElement('span');

    const escolhidos = escolha?.cards ?? (escolha?.card ? [escolha.card] : []);
    if (!escolha || escolha.pulada || !escolhidos.length) {
      titulo.textContent = 'Pulado';
      preco.textContent = '';
    } else {
      const soma = escolhidos.reduce((parcial, card) => parcial + (Number(card.preco) || 0), 0);
      titulo.textContent = escolhidos.map((card) => card.titulo).join(', ');
      preco.textContent = formatarReais(soma);
      total += soma;
    }
    item.append(rotulo, titulo, preco);
    lista.append(item);
  });

  fragmento.querySelector('.revisao__total').textContent = `Total estimado: ${formatarReais(total)}`;
  const situacao = fragmento.querySelector('.revisao__orcamento');
  if (estado?.orcamento) {
    const sobra = estado.orcamento - total;
    situacao.hidden = false;
    situacao.classList.toggle('revisao__orcamento--acima', sobra < 0);
    situacao.textContent =
      sobra < 0
        ? `Passou ${formatarReais(-sobra)} do orçamento de ${formatarReais(estado.orcamento)}`
        : `Dentro do orçamento de ${formatarReais(estado.orcamento)}: sobram ${formatarReais(sobra)}`;
  }
  const botao = fragmento.querySelector('.revisao__gerar');
  if (estado?.viagemId) botao.textContent = 'Atualizar roteiro';
  if (aoGerar) botao.addEventListener('click', () => aoGerar(botao));
  else botao.hidden = true;
  return fragmento;
}

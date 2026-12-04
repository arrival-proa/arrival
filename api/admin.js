import { supabaseAdmin, usuarioDaRequisicao, json } from '../lib/supabase.js';

const ORDEM_DAS_ETAPAS = ['voos', 'hospedagem', 'restaurantes', 'experiencias', 'fim'];

function inicioDoDia() {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  return { data: hoje, instante: `${hoje}T00:00:00-03:00` };
}

function inicioDoMes() {
  const { data } = inicioDoDia();
  return { data: `${data.slice(0, 7)}-01`, instante: `${data.slice(0, 7)}-01T00:00:00-03:00` };
}

async function contar(consulta) {
  const { count } = await consulta;
  return count ?? 0;
}

async function usoDaSerpApi() {
  if (!process.env.SERPAPI_KEY) return null;
  try {
    const resposta = await fetch(`https://serpapi.com/account.json?api_key=${process.env.SERPAPI_KEY}`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!resposta.ok) return null;
    const conta = await resposta.json();
    return { usadas: conta.this_month_usage ?? 0, total: conta.searches_per_month ?? 250 };
  } catch {
    return null;
  }
}

export async function GET(request) {
  const usuario = await usuarioDaRequisicao(request);
  if (!usuario) return json({ erro: 'Faça login.' }, 401);

  const banco = supabaseAdmin();
  const { data: perfil } = await banco.from('perfis').select('admin').eq('id', usuario.id).maybeSingle();
  if (!perfil?.admin) return json({ erro: 'Acesso só para administradores.' }, 403);

  const dia = inicioDoDia();
  const mes = inicioDoMes();
  const total = (tabela) => banco.from(tabela).select('*', { count: 'exact', head: true });

  const [
    contas,
    gratuito,
    pro,
    crew,
    roteirosHoje,
    roteirosMes,
    usoHoje,
    usoMes,
    conversasMes,
    erros,
    serpapi,
  ] = await Promise.all([
    contar(total('perfis')),
    contar(total('perfis').eq('plano', 'gratuito')),
    contar(total('perfis').eq('plano', 'pro')),
    contar(total('perfis').eq('plano', 'crew')),
    contar(total('viagens').gte('criado_em', dia.instante)),
    contar(total('viagens').gte('criado_em', mes.instante)),
    banco.from('uso_diario').select('buscas').eq('dia', dia.data),
    banco.from('uso_diario').select('buscas').gte('dia', mes.data),
    banco.from('conversas').select('etapa_atual').gte('criado_em', mes.instante),
    banco
      .from('erros')
      .select('quando, origem, mensagem')
      .gte('quando', new Date(Date.now() - 86400000).toISOString())
      .order('quando', { ascending: false })
      .limit(10),
    usoDaSerpApi(),
  ]);

  const somar = (resultado) => (resultado.data ?? []).reduce((soma, linha) => soma + (linha.buscas ?? 0), 0);
  const etapas = (conversasMes.data ?? []).map((linha) => ORDEM_DAS_ETAPAS.indexOf(linha.etapa_atual));
  const chegaram = (posicao) => etapas.filter((alcancada) => alcancada >= posicao).length;

  return json({
    atualizadoEm: new Date().toISOString(),
    contas,
    planos: { gratuito, pro, crew },
    roteiros: { hoje: roteirosHoje, mes: roteirosMes },
    buscas: { hoje: somar(usoHoje), mes: somar(usoMes) },
    serpapi,
    funil: {
      voos: chegaram(0),
      hoteis: chegaram(1),
      restaurantes: chegaram(2),
      experiencias: chegaram(3),
      roteiro: roteirosMes,
    },
    erros: erros.data ?? [],
  });
}

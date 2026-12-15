import { z } from 'zod';
import { buscarVoos } from './tools/voos.js';
import { buscarHoteis, buscarRestaurantes, buscarExperiencias } from './tools/lugares.js';

const data = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe('Data no formato AAAA-MM-DD');
const adultos = z.number().int().min(1).max(9).default(1).describe('Número de pessoas');
const precoMaximo = z
  .number()
  .positive()
  .optional()
  .describe('Valor máximo em reais (o orçamento que ainda sobra)');
const pagina = z
  .number()
  .int()
  .min(1)
  .max(5)
  .optional()
  .describe(
    'Página de resultados: deixe vazio na primeira busca e use 2, 3... para outras opções da mesma busca',
  );

export const ferramentas = [
  {
    nome: 'buscar_voos',
    titulo: 'Buscar voos',
    descricao:
      'Busca voos entre dois aeroportos. Use códigos IATA (ex.: GRU, GIG, CDG, LIS). Informe a volta para ida e volta. Cada voo traz a emissão de carbono.',
    parametros: z.object({
      origem: z.string().length(3).describe('Código IATA do aeroporto de origem'),
      destino: z.string().length(3).describe('Código IATA do aeroporto de destino'),
      cidadeDestino: z
        .string()
        .optional()
        .describe('Nome da cidade de destino como a pessoa disse, ex.: Los Angeles. Sempre preencha'),
      ida: data,
      volta: data.optional().describe('Data da volta, se for ida e volta'),
      adultos,
      soDiretos: z.boolean().default(false).describe('true para mostrar só voos sem escala'),
      precoMaximo,
      pagina,
    }),
    executar: buscarVoos,
  },
  {
    nome: 'buscar_hoteis',
    titulo: 'Buscar hospedagem',
    descricao: 'Busca hotéis e pousadas numa cidade ou bairro entre a data de entrada e a de saída.',
    parametros: z.object({
      local: z.string().min(2).describe('Cidade ou bairro, ex.: Le Marais, Paris'),
      tipo: z
        .string()
        .optional()
        .describe(
          'Só se a pessoa pediu: hotel, resort, hostel, pousada. Sem isso, traz uma mistura de opções',
        ),
      entrada: data,
      saida: data,
      adultos,
      precoMaximo,
      pagina,
    }),
    executar: buscarHoteis,
  },
  {
    nome: 'buscar_restaurantes',
    titulo: 'Buscar restaurantes',
    descricao: 'Busca restaurantes perto de um local de referência, normalmente a hospedagem escolhida.',
    parametros: z.object({
      local: z.string().min(2).describe('Endereço, bairro ou nome do lugar de referência'),
      refeicao: z.enum(['cafe', 'almoco', 'jantar']).optional(),
      tipoCozinha: z.string().optional().describe('Ex.: francesa, japonesa, vegetariana'),
      pagina,
    }),
    executar: buscarRestaurantes,
  },
  {
    nome: 'buscar_experiencias',
    titulo: 'Buscar experiências',
    descricao: 'Busca museus, pontos turísticos, passeios e compras numa cidade ou perto de um local.',
    parametros: z.object({
      local: z.string().min(2).describe('Cidade ou bairro'),
      tipo: z.enum(['museu', 'ponto_turistico', 'passeio', 'shopping']).optional(),
      pagina,
    }),
    executar: buscarExperiencias,
  },
];

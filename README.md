# Arrival

O Arrival é um agente de viagens com inteligência artificial. Você conversa com a **Ari**, conta para onde quer ir (ou pede sugestões), e ela monta a viagem em etapas: **voos, hospedagem, restaurantes e experiências**, sempre dentro do seu orçamento. Cada etapa traz opções reais em cards, com preço, link e, nos voos, a emissão de carbono. No fim, a Ari gera um **roteiro dia a dia**, com o custo total, que fica salvo no histórico.

O plano Essencial é gratuito, com até 4 roteiros e 40 buscas por mês. Baixar o roteiro em PDF, adicionar à agenda e continuar a conversa com a Ari são recursos dos planos pagos, que ainda estão em desenvolvimento.

O Arrival não vende nem reserva nada: a compra acontece no site oficial de cada opção.

**Acesse:** https://arrival-proa.vercel.app

## Vídeo de demonstração

[Assista ao vídeo do Arrival](LINK-DO-VIDEO)

## Equipe

| Integrante                      | Papel                                 |
| ------------------------------- | ------------------------------------- |
| Eduarda Vieira Santos           | PO, back-end MCP e DevOps             |
| Murilo Silva Marcolino          | Scrum Master, dados e login, e DevOps |
| Maria Clara Torres Ferraz       | UX/UI e front-end das telas           |
| João Pedro Apolinário Biudes    | UX/UI, CSS e JavaScript               |
| Gabriel Lucas Gonçalves Ramalho | Front-end JavaScript, dados e login   |
| Ryan Silva Soares               | Front-end JavaScript                  |

## Ferramentas

| Parte                   | Ferramenta                                              |
| ----------------------- | ------------------------------------------------------- |
| Front-end               | HTML, CSS e JavaScript (sem framework)                  |
| Inteligência artificial | Gemini, pelo Vercel AI SDK                              |
| Ferramentas da Ari      | Servidor MCP (Model Context Protocol) com `mcp-handler` |
| Buscas                  | SerpApi (Google Voos, Google Hotéis e Google Maps)      |
| Banco, login e arquivos | Supabase (Postgres, Auth e Storage)                     |
| Hospedagem e funções    | Vercel                                                  |
| Organização             | GitHub e Trello                                         |
| Design                  | Figma, Photoshop e Canva                                |

## Como rodar

Pré-requisitos: Node.js 22 e as contas do Supabase, Vercel, Google AI Studio e SerpApi.

```bash
git clone https://github.com/arrival-proa/arrival.git
cd arrival
npm install
npm i -g vercel
vercel link
vercel env pull .env.local
vercel dev
```

Abra http://localhost:3000.

As variáveis necessárias estão em `.env.example`. Com `USE_MOCK=true`, a Ari usa dados de exemplo e não gasta buscas da SerpApi. O banco é criado rodando `supabase/schema.sql` no SQL Editor do Supabase.

Para mexer só no visual, basta abrir a pasta `public/` com o Live Server do VS Code.

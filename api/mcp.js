import { createMcpHandler } from 'mcp-handler';
import { ferramentas } from '../mcp/ferramentas.js';

const comoTexto = async (promessa) => ({
  content: [{ type: 'text', text: JSON.stringify(await promessa) }],
});

const handler = createMcpHandler(
  (server) => {
    ferramentas.forEach(({ nome, titulo, descricao, parametros, executar }) => {
      server.registerTool(nome, { title: titulo, description: descricao, inputSchema: parametros }, (args) =>
        comoTexto(executar(args)),
      );
    });
  },
  { serverInfo: { name: 'arrival-ari', version: '1.0.0' } },
);

async function protegido(request) {
  const esperado = process.env.MCP_SERVER_TOKEN;
  if (!esperado || request.headers.get('authorization') !== `Bearer ${esperado}`) {
    return new Response('Não autorizado', { status: 401 });
  }
  return handler(request);
}

export { protegido as GET, protegido as POST, protegido as DELETE };

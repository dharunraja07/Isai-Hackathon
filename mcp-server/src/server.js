import { McpServer } from '@modelcontextprotocol/server';
import { SERVER_INFO, SERVER_INSTRUCTIONS } from './config/server.config.js';
import { registerAllPrompts } from './prompts/index.js';
import { registerAllResources } from './resources/index.js';
import { registerAllTools } from './tools/index.js';

export function createMcpServerInstance(services) {
  const server = new McpServer(
    {
      name: SERVER_INFO.name,
      version: SERVER_INFO.version,
    },
    {
      instructions: SERVER_INSTRUCTIONS,
    }
  );

  registerAllTools(server, services);
  registerAllResources(server, services);
  registerAllPrompts(server, services);

  return server;
}

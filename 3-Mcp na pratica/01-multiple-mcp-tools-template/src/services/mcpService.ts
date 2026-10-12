import { fileURLToPath } from 'node:url';
import { MultiServerMCPClient } from '@langchain/mcp-adapters';
import { z } from 'zod/v3';
import { getMongoDBTool } from '../tools/mongodbTool.ts';
import { getFsTool } from '../tools/fsTool.ts';

const aggregateInputSchema = z.object({
  connectionId: z.string(),
  database: z.string(),
  collection: z.string(),
  pipeline: z.array(z.record(z.unknown())),
  responseBytesLimit: z.number().positive().optional(),
});

let client: MultiServerMCPClient | undefined;

export const getMCPTools = async () => {
  client = new MultiServerMCPClient({
    mcpServers: {
      data: {
        transport: 'stdio',
        command: process.execPath,
        args: [fileURLToPath(new URL('../mcp/dataServer.ts', import.meta.url))],
      },
      ...getMongoDBTool(),
      ...getFsTool()
    },
    onMessage: (log, source) => {
      console.log(`${source.server} ${log.data}`);
    }
  });

  const tools = await client.getTools();

  // mongodb-mcp-server 2.x publishes a union for aggregation stages. The MCP
  // adapter simplifies that union for LLM compatibility and can accidentally
  // reject ordinary stages such as $group before they reach the MCP server.
  const aggregateTool = tools.find((tool) => tool.name === 'aggregate');
  if (aggregateTool) {
    aggregateTool.schema = aggregateInputSchema;
  }

  return tools;
};

export const closeMCPTools = async () => {
  if (client) {
    await client.close();
    client = undefined;
  }
};

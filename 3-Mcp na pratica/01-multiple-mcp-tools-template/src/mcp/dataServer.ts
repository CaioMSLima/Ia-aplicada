import { resolve, relative, isAbsolute, dirname } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import csv from 'csvtojson';
import { z } from 'zod/v3';

const workspaceRoot = resolve(process.cwd());

function resolveWorkspacePath(requestedPath: string) {
  const target = resolve(workspaceRoot, requestedPath);
  const pathFromRoot = relative(workspaceRoot, target);

  if (pathFromRoot.startsWith('..') || isAbsolute(pathFromRoot)) {
    throw new Error(`Path must stay inside the workspace: ${requestedPath}`);
  }

  return target;
}

const server = new McpServer({
  name: 'data-processing-tools',
  version: '1.0.0',
});

server.registerTool(
  'csv_to_json',
  {
    description: 'Convert CSV text into a JSON array.',
    inputSchema: {
      fileContent: z.string().min(1).describe('Raw CSV content'),
      fileName: z.string().optional().describe('Source filename for context'),
    },
  },
  async ({ fileContent }) => ({
    content: [{ type: 'text', text: JSON.stringify(await csv().fromString(fileContent)) }],
  }),
);

server.registerTool(
  'write_file',
  {
    description: 'Write UTF-8 text to a file inside the current workspace.',
    inputSchema: {
      path: z.string().min(1).describe('Workspace-relative destination path'),
      content: z.string().describe('Text to write'),
    },
  },
  async ({ path, content }) => {
    const target = resolveWorkspacePath(path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, 'utf8');
    return {
      content: [{ type: 'text', text: `Wrote ${content.length} characters to ${path}` }],
    };
  },
);

await server.connect(new StdioServerTransport());

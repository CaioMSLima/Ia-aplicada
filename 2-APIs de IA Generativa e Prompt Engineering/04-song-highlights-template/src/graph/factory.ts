import { OpenRouterService } from '../services/openrouterService.ts';
import { config } from '../config.ts';
import { buildChatGraph } from './graph.ts';
import { createMemoryService } from '../services/memoryServece.ts';
import { PreferencesService } from '../services/preferencesService.ts';

export async function buildGraph(dbPath: string = './preferences.db') {
  const llmClient = new OpenRouterService(config);

  const memoryService =  await createMemoryService();
  const preferencesServices = new PreferencesService(dbPath);

  const graph = buildChatGraph(
    llmClient,
    preferencesServices,
    memoryService
  );

  return {
    graph,
    preferencesServices,
    memoryService,
  };
}

// LangGraph Studio accepts an async graph factory. Creating the graph lazily
// lets us initialize its persistent checkpointer and store before compiling it.
export async function graph() {
  const built = await buildGraph();
  return built.graph;
}

export default graph;

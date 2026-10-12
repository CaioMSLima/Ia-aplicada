import type { Runtime } from '@langchain/langgraph';
import { OpenRouterService } from '../../services/openrouterService.ts';
import type { GraphState } from '../graph.ts';
import { ChatResponseSchema, getSystemPrompt, getUserPromptTemplate } from '../../prompts/v1/chatResponse.ts';
import { AIMessage, HumanMessage } from 'langchain';
import { PreferencesService } from '../../services/preferencesService.ts';
import { config } from '../../config.ts';
export function createChatNode(llmClient: OpenRouterService, preferencesService: PreferencesService) {
  return async (state: GraphState, runtime?: Runtime): Promise<Partial<GraphState>> => {
    const userId = String(runtime?.context?.userId) || state.userId || 'unknow'
    const userContext =  state.userContext ?? await preferencesService.getBasicInfo(userId)
    const systemPrompt = getSystemPrompt(userContext)

    const conversationHistory = state.messages
      .map((msg) => `${HumanMessage.isInstance(msg) ? 'User' : 'AI'}: ${msg.content}`)
      .join('\n');

    const userMessage = state.messages.at(-1)?.text as string;
    const userPrompt = getUserPromptTemplate(userMessage, conversationHistory);
    const result = await llmClient.generateStructured(
      systemPrompt,
      userPrompt,
      ChatResponseSchema
    );

    if(!result.success || !result.data) {
      if (result.rawContent) {
        const name = result.rawContent.match(/Nome:\s*([^\n\r]+)/i)?.[1]?.trim();
        const genresText = result.rawContent.match(/G[eê]neros favoritos:\s*([^\n\r]+)/i)?.[1];
        const favoriteGenres = genresText
          ?.split(/,|\be\b/i)
          .map((genre) => genre.replace(/[*_]/g, '').trim())
          .filter(Boolean);
        const message = result.rawContent
          .split(/\*\*Prefer[eê]ncias salvas:/i)[0]
          .trim();

        if (name || favoriteGenres?.length) {
          return {
            messages: [new AIMessage(message || result.rawContent)],
            extractedPreferences: { name, favoriteGenres },
            needsSummarization: false,
          };
        }
      }

      console.error('❌ Falha ao gerar resposta:', result.error);
      return {
        messages: [
          new AIMessage('Desculpe, ocorreu um erro ao gerar a resposta. Por favor, tente novamente mais tarde.')
        ]
      };
    }

    const response = result.data;
    const hasExtractedPreferences = Boolean(
      response.preferences && Object.keys(response.preferences).length > 0
    );

    // Calculate if summarization is needed based on total message count
    // After summarization, we keep 2 messages (1 user + 1 AI)
    // So we trigger summarizarion when we have 6+ messages (3 exchanges)
    // This gives: initial 2 + 4 new messages = 6 messages total

    // state.messages does not include the AI message produced below yet.
    const totalMessagesAfterResponse = state.messages.length + 1;
    const needsSummarization = totalMessagesAfterResponse >= config.maxMessagesToSummary;

    return {
      messages: [
        new AIMessage(response.message)
      ],
      // Prefer the extracted data over an inconsistent boolean returned by
      // the model. Structured outputs can contain preferences while the model
      // mistakenly sets shouldSavePreferences to false.
      extractedPreferences:
        response.shouldSavePreferences || hasExtractedPreferences
          ? response.preferences
          : undefined,
      needsSummarization
    };
  };
}


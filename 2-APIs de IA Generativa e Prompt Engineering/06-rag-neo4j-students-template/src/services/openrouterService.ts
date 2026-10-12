import { ChatOpenAI } from '@langchain/openai';
import { config } from '../config.ts';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import type { z } from 'zod/v3';

export type LLMResponse = {
  model: string;
  content: string;
};

export class OpenRouterService {
  private static requestQueue: Promise<void> = Promise.resolve();
  private static lastRequestAt = 0;
  private llmClient: ChatOpenAI;

  private async waitForRateLimitSlot(): Promise<void> {
    if (config.models[0] !== 'openrouter/free') return;

    const previousRequest = OpenRouterService.requestQueue;
    let releaseSlot!: () => void;
    OpenRouterService.requestQueue = new Promise<void>(resolve => {
      releaseSlot = resolve;
    });

    await previousRequest;
    try {
      const elapsed = Date.now() - OpenRouterService.lastRequestAt;
      const waitMs = Math.max(0, config.freeModelRequestIntervalMs - elapsed);
      if (waitMs > 0) {
        await new Promise(resolve => setTimeout(resolve, waitMs));
      }
      OpenRouterService.lastRequestAt = Date.now();
    } finally {
      releaseSlot();
    }
  }

  constructor() {
    this.llmClient = new ChatOpenAI({
      apiKey: config.apiKey,
      modelName: config.models[0],
      temperature: config.temperature,
      timeout: 45_000,
      maxRetries: 3,
      configuration: {
        baseURL: 'https://openrouter.ai/api/v1',
        defaultHeaders: {
          'HTTP-Referer': config.httpReferer,
          'X-OpenRouter-Title': config.xTitle,
        },
      },

      // Pass provider routing and models array to OpenRouter
      modelKwargs: {
        models: config.models,
        provider: config.provider,
      },
    });
  }

  async generateStructured<T extends Record<string, any>>(
    systemPrompt: string,
    userPrompt: string,
    schema: z.ZodSchema<T>,
  ) {
    try {

      const messages = [
        new SystemMessage(systemPrompt),
        new HumanMessage(userPrompt),
      ];

      console.log(`[OpenRouter] Calling ${config.models[0]}...`);
      const structuredModel = this.llmClient.withStructuredOutput<T>(schema, {
        name: 'structured_response',
        method: 'functionCalling',
        strict: true,
      });

      let validationError = 'The provider returned an empty structured response';
      for (let attempt = 1; attempt <= 2; attempt++) {
        await this.waitForRateLimitSlot();
        const response = await structuredModel.invoke(messages);
        const parsed = schema.safeParse(response);

        if (parsed.success) {
          console.log('[OpenRouter] Structured response received.');
          return {
            success: true,
            data: parsed.data,
          };
        }

        validationError = parsed.error.message;
        console.warn(`[OpenRouter] Invalid structured response (${attempt}/2).`);
      }

      return {
        success: false,
        error: `Invalid structured response: ${validationError}`,
      }
    } catch (error) {
      console.error('[OpenRouter] Structured generation failed:', error);

      return {
        success: false,
        error: error instanceof Error
          ? `${error.message}${error.stack ? `\n${error.stack}` : ''}`
          : String(error)
      };
    }
  }
}

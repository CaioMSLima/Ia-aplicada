import { ChatOpenAI } from '@langchain/openai';
import { config, type ModelConfig } from '../config.ts';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import type { z } from 'zod/v3';

export type LLMResponse = {
  model: string;
  content: string;
};

export class OpenRouterService {
  private llmClient: ChatOpenAI;
  private config: ModelConfig;

  constructor(configOverride?: ModelConfig) {
    this.config = configOverride ?? config;

    // Free OpenRouter models can spend more than a minute queued or generating.
    // Keep a single timeout at the client level so retries are managed by
    // ChatOpenAI instead of being preempted by a competing AbortSignal.
    const timeout = Number(process.env.OPENROUTER_TIMEOUT_MS ?? 120_000);

    this.llmClient = new ChatOpenAI({
      apiKey: this.config.apiKey,
      modelName: this.config.models[0],
      temperature: this.config.temperature,
      maxTokens: this.config.maxTokens,
      timeout,
      maxRetries: 2,
      configuration: {
        baseURL: 'https://openrouter.ai/api/v1',
        defaultHeaders: {
          'HTTP-Referer': this.config.httpReferer,
          'X-Title': this.config.xTitle,
        },
      },

      modelKwargs: {
        models: this.config.models,
        provider: this.config.provider,
      },
    });
  }

  async generateStructured<T extends Record<string, unknown>>(
    systemPrompt: string,
    userPrompt: string,
    schema: z.ZodSchema<T>,
  ) {
    let rawContent: string | undefined;
    try {
      const messages = [
        new SystemMessage(systemPrompt),
        new HumanMessage(userPrompt),
      ];

      const structuredClient = this.llmClient.withStructuredOutput(schema, {
        name: 'chat_response',
        method: 'jsonSchema',
        includeRaw: true,
      });
      const response = await structuredClient.invoke(messages);
      rawContent = response.raw.text;
      const parsed = schema.safeParse(response.parsed);

      if (!parsed.success) {
        return {
          success: false,
          error: parsed.error.message,
          rawContent,
        };
      }

      return {
        success: true,
        data: parsed.data,
        rawContent,
      };

    } catch (error) {
      console.error('🔴 LLM Error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        rawContent,
      };
    }
  }
}

import { ChatOpenAI } from '@langchain/openai';
import { config, type ModelConfig } from '../config.ts';
import z from 'zod/v3';
import { createAgent, HumanMessage, SystemMessage, toolStrategy } from 'langchain';

export class OpenRouterService {
    private config: ModelConfig;
    private llmClient: ChatOpenAI;
    constructor(configOverrride?: ModelConfig) {
        this.config = configOverrride ?? config;

        this.llmClient = new ChatOpenAI({
            apiKey: this.config.apiKey,
            model: this.config.models.at(0),
            temperature: this.config.temperature,
            maxTokens: this.config.maxTokens,
            configuration: {
                baseURL: 'https://openrouter.ai/api/v1',
                defaultHeaders: {
                    'HTTP-Referer': this.config.httpReferer,
                    'X-Title': this.config.xTitle,
                },
            },
            modelKwargs: {
                provider: {
                    sort: {
                        by: this.config.provider.sort.by,
                        partition: this.config.provider.sort.partition,
                    },
                },
            },
        });
    }
    async generateStructured<T>(
        systemPrompt: string,
        userPrompt: string,
        schema: z.ZodSchema<T>) {
        try {
            const agent = createAgent({
                model: this.llmClient,
                tools: [],
                responseFormat: toolStrategy(schema),
            })
            const messages = [
                new SystemMessage({ content: systemPrompt }),
                new HumanMessage({ content: userPrompt })]

            const data = await agent.invoke({ messages })
            return {
                success: true,
                data: data.structuredResponse,
            }
        } catch (error) {
            console.error('Error OpenRouterService:', error);
            return {
                success: false,
                error: error instanceof Error ? error.message : String(error),
            }
        }
    }
}

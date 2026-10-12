export type ModelConfig = {
  apiKey: string;
  httpReferer: string;
  xTitle: string;

  provider: {
    require_parameters: boolean;
    allow_fallbacks: boolean;
    sort: {
      by: string;
      partition: string;
    };
  };

  models: string[];
  temperature: number;
  maxTokens: number;

  memory: {
    dbUri: string;
  };

  maxMessagesToSummary: number
};

console.assert(process.env.OPENROUTER_API_KEY, 'OPENROUTER_API_KEY is not set in environment variables');

export const config: ModelConfig = {
  apiKey: process.env.OPENROUTER_API_KEY!,
  httpReferer: '',
  xTitle: 'IA Devs - Prompt Chaining Article Generator',
  models: [
    process.env.OPENROUTER_MODEL || 'openai/gpt-oss-20b:free',
    ...(process.env.OPENROUTER_FALLBACK_MODELS ?? 'openrouter/free')
      .split(',')
      .map((model) => model.trim())
      .filter(Boolean),
    // https://openrouter.ai/models?fmt=cards&max_price=0&order=throughput-high-to-low&supported_parameters=structured_outputs%2Cresponse_format
    // 'upstage/solar-pro-3:free',
    // 'gpt-oss-120b:free',
  ],
  provider: {
    require_parameters: true,
    allow_fallbacks: true,
    sort: {
      by: 'throughput', // Route to model with highest throughput (fastest response)
      partition: 'none',
    },
  },
  temperature: 0.7,
  // Structured output and reasoning models may consume part of this budget
  // before completing the JSON response.
  maxTokens: Number(process.env.OPENROUTER_MAX_TOKENS ?? 2048),
  memory: {
    dbUri: 'postgresql://postgres:mysecretpassword@localhost:5432/song_recommender',
  },
  maxMessagesToSummary: 6
};

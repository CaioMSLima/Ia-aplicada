export const config = {
  apiKey: process.env.OPENROUTER_API_KEY!,
  httpReferer: '',
  xTitle: 'IA Devs - Sales Analytics Reporter',
  models: [
    'openrouter/free',
  ],
  provider: {
    allow_fallbacks: true,
    sort: {
      by: 'throughput', // Route to model with highest throughput (fastest response)
      partition: 'none',
    },
  },
  temperature: 0.7,
  freeModelRequestIntervalMs: Number(process.env.OPENROUTER_FREE_REQUEST_INTERVAL_MS ?? 3250),
  neo4j: {
    uri: "neo4j://localhost:7687",
    username: "neo4j",
    password: "password",
  },
  maxCorrectionAttempts: 1,
  maxSubQuestions: 3,
};


export default config

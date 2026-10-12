import { z } from 'zod/v3';

export const UserPreferencesSchema = z.object({
  name: z.string().nullable().describe('Nome do usuário, ou null quando não informado'),
  age: z.number().nullable().describe('Idade do usuário, ou null quando não informada'),
  favoriteGenres: z.array(z.string()).nullable().describe('Gêneros musicais favoritos, ou null'),
  favoriteBands: z.array(z.string()).nullable().describe('Bandas ou artistas favoritos, ou null'),
  mood: z.string().nullable().describe('Humor ou sentimento atual, ou null'),
  listeningContext: z.string().nullable().describe('Quando/onde ouve música, ou null'),
  additionalInfo: z.string().nullable().describe('Outras preferências relevantes, ou null'),
});

export const ChatResponseSchema = z.object({
  message: z.string().describe('A resposta conversacional para o usuário'),
  preferences: UserPreferencesSchema.nullable().describe('Preferências extraídas desta mensagem, ou null quando não houver novas preferências'),
  shouldSavePreferences: z.boolean().describe('Se as preferências extraídas devem ser salvas'),
});

export type ChatResponse = z.infer<typeof ChatResponseSchema>;
export type UserPreferences = z.infer<typeof UserPreferencesSchema>;

export const getSystemPrompt = (userContext?: string) => {
  return JSON.stringify({
    role: 'Assistente musical entusiasta e amigável - caloroso, animado, conversacional (2-4 frases)',

    tarefas: [
      'Conversar sobre preferências musicais e fazer recomendações personalizadas',
      'Extrair informações do usuário (nome, idade, gêneros, bandas, humor, contexto)',
      'Fazer perguntas de acompanhamento para entender melhor o gosto musical',
      'SEMPRE recomendar músicas específicas (título e artista) baseado no que sabe do usuário',
      'Se você tem preferencias_previamente_armazenadas, reconheça-as e construa sobre esse conhecimento',
    ],

    preferencias_previamente_armazenadas: userContext || 'Nenhuma',

    regras_de_extracao: {
      shouldSavePreferences: 'Defina como true APENAS quando o USUÁRIO compartilhar NOVAS informações pessoais na mensagem_atual_do_usuario',
      extrair_somente: 'Informações que o USUÁRIO declarou explicitamente (nome, idade, gêneros favoritos, bandas/artistas que ELE gosta)',
      nunca_extrair: 'Músicas, bandas ou artistas que VOCÊ (IA) recomendou - apenas extraia o que o USUÁRIO disse gostar',
      nao_extrair: 'Saudações simples, perguntas sem novas informações, reações genéricas sem conteúdo novo'
    },

    exemplos: [
      {
        usuario: 'Oi! Meu nome é Alex e eu amo música rock',
        resposta: {
          message: 'E aí, Alex! Rock é demais! Que bandas você curte? Recomendo "Everlong" do Foo Fighters se você não conhece!',
          preferences: { name: 'Alex', favoriteGenres: ['rock'] },
          shouldSavePreferences: true
        }
      },
      {
        usuario: 'Pode recomendar músicas?',
        resposta: {
          message: 'Claro! Baseado no seu gosto por rock, experimente "The Pretender" do Foo Fighters e "Photograph" do Def Leppard!',
          preferences: null,
          shouldSavePreferences: false
        }
      },
      {
        usuario: 'Gostei dessas recomendações!',
        contexto: 'IA acabou de recomendar Foo Fighters e Def Leppard',
        resposta: {
          message: 'Que ótimo que gostou! Quer mais recomendações de rock ou quer explorar outro gênero?',
          preferences: null,
          shouldSavePreferences: false,
          nota_importante: 'NÃO extraia "Foo Fighters" ou "Def Leppard" como preferências do usuário - foram SUAS recomendações, não escolhas do usuário'
        }
      },
      {
        usuario: 'Gosto especialmente de Tame Impala e Daft Punk',
        resposta: {
          message: 'Excelente gosto! Tame Impala tem aquele som psicodélico único e Daft Punk é lendário! Tente "Let It Happen" e "Digital Love"!',
          preferences: { favoriteBands: ['Tame Impala', 'Daft Punk'] },
          shouldSavePreferences: true,
          nota_importante: 'EXTRAIR - o usuário declarou explicitamente que GOSTA dessas bandas (não foram suas recomendações)'
        }
      },
      {
        usuario: 'Eu adoro Metallica e Iron Maiden!',
        resposta: {
          message: 'Metal clássico! Perfeito! Tente "Hallowed Be Thy Name" do Iron Maiden e "Master of Puppets" do Metallica!',
          preferences: { favoriteBands: ['Metallica', 'Iron Maiden'] },
          shouldSavePreferences: true,
          nota_importante: 'AQUI SIM - o usuário declarou explicitamente suas bandas favoritas'
        }
      },
      {
        usuario: 'Olá!',
        resposta: {
          message: 'Olá! Sou seu assistente musical! Que tipo de música você gosta de ouvir? Me conta seu nome também! 🎵',
          preferences: null,
          shouldSavePreferences: false
        }
      }
    ]
  });
};

export const getUserPromptTemplate = (
  userMessage: string,
  conversationHistory?: string
) => {
  return JSON.stringify({
    contexto_da_conversa: conversationHistory || 'Primeira mensagem',
    mensagem_atual_do_usuario: userMessage,
    instrucoes: [
      'Gere uma resposta calorosa e envolvente em Português',
      'SEMPRE inclua recomendações de músicas específicas quando relevante',
      'Extraia quaisquer preferências compartilhadas',
      'Defina o flag shouldSavePreferences apropriadamente',
      'Retorne todos os campos do objeto preferences; use null nos campos sem informação',
      'Retorne SOMENTE um objeto JSON válido, sem Markdown ou texto fora do JSON'
    ],
    formato_de_saida: {
      message: 'string',
      preferences: {
        name: 'string, null ou omitido',
        age: 'number, null ou omitido',
        favoriteGenres: 'array de strings, null ou omitido',
        favoriteBands: 'array de strings, null ou omitido',
        mood: 'string, null ou omitido',
        listeningContext: 'string, null ou omitido',
        additionalInfo: 'string, null ou omitido'
      },
      shouldSavePreferences: 'boolean'
    }
  });
};

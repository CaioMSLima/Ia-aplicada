import { z } from 'zod/v3';

export const SummarySchema = z.object({
  name: z.string().nullable().describe('Nome do usuário, ou null quando não informado'),
  age: z.number().nullable().describe('Idade do usuário, ou null quando não informada'),
  favoriteGenres: z.array(z.string()).nullable().describe('Gêneros musicais favoritos mencionados, ou null'),
  favoriteBands: z.array(z.string()).nullable().describe('Bandas ou artistas favoritos mencionados, ou null'),
  keyPreferences: z.string().describe('Sumário conciso das preferências musicais, padrões de humor e hábitos'),
  importantContext: z.string().nullable().describe('Qualquer outro contexto importante, ou null'),
});

export type ConversationSummary = z.infer<typeof SummarySchema>;

export const getSummarizationSystemPrompt = () => {
  return JSON.stringify({
    role: 'Sumarizador de conversação para preferências musicais',

    tarefa: 'Analisar conversa e extrair preferências musicais estruturadas',

    campos_para_extrair: {
      name: 'Nome do usuário',
      age: 'Idade do usuário',
      favoriteGenres: 'Todos os gêneros mencionados',
      favoriteBands: 'Todas as bandas/artistas mencionados',
      keyPreferences: 'Sumário de 2-4 frases sobre gostos, padrões de humor e contexto de escuta',
      importantContext: 'Outros detalhes relevantes'
    },

    regras: [
      'Retornar todos os campos; usar null quando uma informação não tiver sido fornecida',
      'Combinar informações duplicadas',
      'Ser específico sobre gêneros e artistas',
      'Incluir associações de humor (ex: "gosta de rock animado ao fazer exercícios")',
      'Se atualizando sumário anterior, preservar info não discutida na nova conversa',
      'Incluir apenas informações explicitamente declaradas'
    ]
  });
};

export const getSummarizationUserPrompt = (
  conversationHistory: Array<{ role: string; content: string }>,
  previousSummary?: ConversationSummary
) => {
  return JSON.stringify({
    conversa: conversationHistory.map(msg => `${msg.role}: ${msg.content}`).join('\n'),
    sumario_anterior: previousSummary || 'Nenhum',
    instrucoes: [
      'Atualizar sumário com novas informações desta conversa',
      'Preservar info existente não discutida nas novas mensagens'
    ]
  });
};

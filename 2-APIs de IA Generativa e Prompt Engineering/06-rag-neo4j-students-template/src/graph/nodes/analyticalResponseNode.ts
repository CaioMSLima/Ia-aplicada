import { AIMessage } from 'langchain';
import { OpenRouterService } from '../../services/openrouterService.ts';
import type { GraphState } from '../graph.ts';
import { AnalyticalResponseSchema, getErrorResponsePrompt, getMultiStepSynthesisPrompt, getSystemPrompt, getUserPromptTemplate } from '../../prompts/v1/analyticalResponse.ts';
import { log } from 'console';

async function handleErrorResponse(state: GraphState, llmClient: OpenRouterService): Promise<Partial<GraphState>> {
  const isRateLimitError = /\b429\b|MODEL_RATE_LIMIT|rate limit/i.test(state.error ?? '');
  if (isRateLimitError) {
    const answer = 'O provedor de IA atingiu temporariamente o limite de requisições. Aguarde alguns segundos e tente novamente.';
    const subject = state.question?.trim() || 'esta análise';
    return {
      messages: [new AIMessage(answer)],
      answer,
      followUpQuestions: [
        `Você gostaria de tentar novamente a pergunta: "${subject}"?`,
        'Deseja fazer uma consulta mais específica para reduzir a complexidade da análise?',
      ],
      error: state.error,
    };
  }

  const systemPrompt = getSystemPrompt();
  const userPrompt = getErrorResponsePrompt(state.error!, state.question)
  const { data, error } = await llmClient.generateStructured(
    systemPrompt,
    userPrompt,
    AnalyticalResponseSchema
  )

  if (error) {
    return {
      messages: [new AIMessage(`An error ocurred: ${error}`)],
      error,
      answer: `An error ocurred: ${error}`,
      followUpQuestions: [],
    }
  }

  return {
    messages: [new AIMessage(data?.answer!)],
    answer: data?.answer,
    followUpQuestions: data?.followUpQuestions,
  }
}

async function handleSuccessResponse(state: GraphState, llmClient: OpenRouterService): Promise<Partial<GraphState>> {
  const systemPrompt = getSystemPrompt();
  let _userPrompt: string
  if (Boolean(
    state.isMultiStep &&
    state.subResults?.length &&
    state.subQuestions?.length &&
    state.subQueries?.length
  )) {
    console.log(`📊 Synthesizing ${state.subResults!.length} step results ...`)
    const stepsData = state.subResults!.map((results, index) => ({
      stepNumber: index + 1,
      question: state.subQuestions![index],
      query: state.subQueries![index],
      results: JSON.stringify(results)
    }))

    _userPrompt = getMultiStepSynthesisPrompt(state.question!, stepsData)
  } else {
    _userPrompt = getUserPromptTemplate(
      state.question!,
      state.query!,
      JSON.stringify(state.dbResults)
    )
  }

  const { data, error} = await llmClient.generateStructured(
    systemPrompt,
    _userPrompt,
    AnalyticalResponseSchema
  )

  if(error){
    console.log('Failed to generate analyttical response')
    return {
      error: `Response generation faild: ${error ?? 'Unknown error'}`
    }
  }

  console.log('✅ Generated analytical resonse');
  return{
    messages: [new AIMessage(data?.answer!)],
    answer: data?.answer,
    followUpQuestions: data?.followUpQuestions
  }
}

async function handleNoResultsResponse(
  state: GraphState,
  llmClient: OpenRouterService,
): Promise<GraphState> {
  console.log('💬 Generating no-results response...');

  const systemPrompt = getSystemPrompt();
  const userPrompt = getNoResultsPrompt(
    state.question ?? 'your query',
    state.query ?? 'N/A'
  );

  const { data, error } = await llmClient.generateStructured(
    userPrompt,
    systemPrompt,
    AnalyticalResponseSchema,
  );

  if (data) {
    return {
      ...state,
      messages: [...state.messages, new AIMessage(data.answer)],
      answer: data.answer,
      followUpQuestions: data.followUpQuestions,
    };
  }

  const noResultsMessage = "No data found matching your query.";
  return {
    ...state,
    messages: [...state.messages, new AIMessage(noResultsMessage)],
    error,
    answer: noResultsMessage,
    followUpQuestions: [],
  };
}


export function createAnalyticalResponseNode(llmClient: OpenRouterService) {
  return async (state: GraphState): Promise<Partial<GraphState>> => {
    try {
      if (state.error) {
        return await handleErrorResponse(state, llmClient);
      }

      if (!state.dbResults?.length){
        return await handleNoResultsResponse(state, llmClient)
      }
      return await handleSuccessResponse(state, llmClient);
    } catch (error: any) {
      console.error('Error generating analytical response:', error.message);
      return {
        ...state,
        error: `Response generation failed: ${error.message}`,
      };
    }
  };
}

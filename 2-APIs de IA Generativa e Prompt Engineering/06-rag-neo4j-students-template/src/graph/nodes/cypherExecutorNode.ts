import config from '../../config.ts';
import { Neo4jService } from '../../services/neo4jService.ts';
import type { GraphState } from '../graph.ts';

type QueryExecutionResult =
  | { results: any[]; error: string | null }
  | { results: null; error: string };

async function executeQuery(
  query: string,
  neo4jService: Neo4jService
): Promise<QueryExecutionResult> {
  try {
    const validation = await neo4jService.validateQuery(query);
    if (!validation.valid) {
      return {
        results: null,
        error: validation.error ?? 'Query validation failed - syntax or structure error'
      }
    }

    const results = await neo4jService.query(query)
    if (!results.length) {
      return {
        results: [],
        error: 'No results found'
      }
    }
    console.log(`✅ Retrieved ${results.length} result(s)`)
    return {
      results,
      error: null
    }
  } catch (error: any) {
    return {
      results: null,
      error: error?.message ?? 'Query execution error'
    }
  }
}
function hasMoreSteps(state: GraphState): boolean {
  if (!state.isMultiStep || !state.subQuestions?.length || state.currentStep === undefined) {
    return false
  }

  return state.currentStep < state.subQuestions.length;
}

function handleMultiStepProgression(state: GraphState, result: any[]) {
  const updatedSubResults = [
    ...state.subResults ?? [],
    result
  ]

  const nextStep = (state.currentStep ?? 0) + 1
  const multiStepState = {
    dbResults: result,
    subResults: updatedSubResults,
    currentStep: nextStep,
    needsCorrection: false,
    correctionAttempts: 0,
    validationError: undefined,
    error: undefined,
  }

  const totalSteps = state.subQuestions?.length ?? 0

  console.log(`✅ Step ${multiStepState.currentStep}/${totalSteps} completed`)
  if (hasMoreSteps({ ...state, ...multiStepState })) {
    console.log(`➡️ Moving to step ${nextStep}...`)
    return multiStepState
  }
  console.log(` All ${totalSteps}  steps completed - synthesizing results`)
  return multiStepState
}
export function createCypherExecutorNode(neo4jService: Neo4jService) {

  return async (state: GraphState): Promise<Partial<GraphState>> => {
    try {
      const { results, error } = await executeQuery(state.query!, neo4jService);

      if (error && results === null) {

        if ((state.correctionAttempts ?? 0) < config.maxCorrectionAttempts) {
          console.log('🔍 Will attempt to auto-correct query...');
          return {
            validationError: error,
            originalQuery: state.originalQuery ?? state.query,
            needsCorrection: true,
          }
        }

        return {
          ...state,
          error: `Invalid Cypher query - correction failed: ${error}`,
          needsCorrection: false,
        };
      }

      if (state.isMultiStep && state.subQuestions?.length && state.currentStep !== undefined) {
        const multiStepsStates = handleMultiStepProgression(state, results!)
        return {
          ...multiStepsStates
        }
      }

      if(!results?.length){
        return {
          dbResults: [],
          error: 'No results found'
        }
      }

      return {
        ...state,
        dbResults: results,
        needsCorrection: false,
      };
    } catch (error) {
      console.error('Error executing Cypher query:', error instanceof Error ? error.message : error);

      return {
        ...state,
        error: 'Invalid Cypher query - correction failed',
      };
    }

  }
};

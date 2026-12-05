exemplo de supervisor

const nextSchema = z.object({
    next: z.enum(['analizador', 'planejador', 'executor', 'done']),
    brief: z.string().description('Instrução de trabalho para o próximo papel (nó) ou resumo final se done'),
})

async function supervisor(state: typeof TeamState.State) {
    const verdict = await  createModel().withStructuredOutput(nextSchema).invoce([
        ["system", SUPERVISOR_PROMPT], //papéis disponíveis + critério de sequencia
        ["user", blackboardAsText(state)],
    ])

    trace.push([
        type: "handoff",
        from: "supervisor",
        to: verdict.next,
        brief: verdict.brief,
    ])

    return {
        next: verdict.next,
        brief: verdict.brief,
    }
}
// aresta condicional: (s) => s.next -> analista, planejador, executor, done

// Exemplo de prompt do analista
"Vc é o analista do plantão. Sua única funçaõ: ´roduzir diagnóstico FACTUAL do estado atual, as ferramentas de leitura. Liste ALbertForMaskedLm estado atual, as ferramentas de leitura . Liste: alertas disparando (com data e severidade com incidentes recentes (aberttos e reolvidos), runbooks relevantes, stauts dos provedores, janelas/fatos conehcido do tempo. Não proponha soluções
.Não abra nem resolva nem resolva nada formato: tópicos  telegráficos. Seja cético: se um daod não esta nas obesevaço~es  não  o inclua. Se não houver dados, diga que não há dados. Não faça suposições. Seja conciso e objetivo."
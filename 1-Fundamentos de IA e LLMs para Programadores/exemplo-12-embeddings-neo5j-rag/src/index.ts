import { HuggingFaceTransformersEmbeddings } from "@langchain/community/embeddings/huggingface_transformers";
import { type PretrainedOptions } from "@huggingface/transformers";
import { CONFIG } from "./config.ts";
import { DocumentProcessor } from "./documentProcessor.ts";
import { Neo4jVectorStore } from "@langchain/community/vectorstores/neo4j_vector";
import { ChatOpenAI } from "@langchain/openai";
import { AI } from "./ai.ts";
import { writeFile, mkdir } from 'node:fs/promises'


let _neo4jVectorStore = null;

async function clearAll(vectorStore: Neo4jVectorStore, nodelabel: string): Promise<void> {
    console.log("Clearing all documents with label:", nodelabel);
    await vectorStore.query(
        `MATCH (n:${nodelabel}) DETACH DELETE n`
    );
    console.log("All documents cleared.");

}
try {
    console.log("Starting document processing...");
    const documentProcessor = new DocumentProcessor(
        CONFIG.pdf.path,
        CONFIG.textSplitter
    );

    const documents = await documentProcessor.loadAndSplit();
    const embeddings = new HuggingFaceTransformersEmbeddings({
        model: CONFIG.embedding.modelName,
        pretrainedOptions: CONFIG.embedding.pretrainedOptions as PretrainedOptions,
    });

    const nlpModel = new ChatOpenAI({
        temperature: CONFIG.openRouter.temperature,
        maxRetries: CONFIG.openRouter.maxRetries,
        modelName: CONFIG.openRouter.nlpModel,
        openAIApiKey: CONFIG.openRouter.apiKey,
        configuration: {
            baseURL: CONFIG.openRouter.url,
            defaultHeaders: CONFIG.openRouter.defaultHeaders
        }
    })

    // const response1 = await embeddings.embedQuery("javascript");
    // const response = await embeddings.embedDocuments(documents.map((doc) => doc.pageContent));

    _neo4jVectorStore = await Neo4jVectorStore.fromExistingGraph(
        embeddings, CONFIG.neo4j
    );
    await clearAll(_neo4jVectorStore, CONFIG.neo4j.nodeLabel);
    for (const [index, document] of documents.entries()) {
        console.log(`Adding document ${index + 1}/${documents.length} to Neo4j...`);
        await _neo4jVectorStore.addDocuments([document]);
    }
    console.log("Data base populated with success.");
    const questions = ["What is the main topic of the document?", "O que é hot encodinge quando usar?"];

    const ai = new AI({
        nlpModel: nlpModel,
        debugLog: console.log,
        vectorStore: _neo4jVectorStore,
        promptConfig: CONFIG.promptConfig,
        templateText: CONFIG.templateText,
        topK: CONFIG.similarity.topK,
    });

    for (const index in questions) {
        const question = questions[index]
        console.log(`\n${'='.repeat(80)}`);
        console.log(`\nQuestion: ${question}`);
        console.log(`\n${'='.repeat(80)}`);

        const result = await ai.answerQuestion(question!);

        if (result.error) {
            console.log(`\n❌ Erro: ${result.error}\n`);
            continue
        }

        console.log(`\n${result.answer}\n`);
        await mkdir(CONFIG.output.answersFolder, { recursive: true })

        const fileName = `${CONFIG.output.answersFolder}/${CONFIG.output.fileName}-${index}-${Date.now()}.md`

        await writeFile(fileName, result.answer!)
    }

    // Cleanup
    console.log(`\n${'='.repeat(80)}`);
    console.log("✅ Processamento concluído com sucesso!\n");
} catch (error) {
    console.error("Error occurred:", error);
} finally {
    await _neo4jVectorStore?.close()
}

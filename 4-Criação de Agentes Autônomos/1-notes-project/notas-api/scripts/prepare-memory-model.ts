import { createEmbedder } from "../src/memory/embeddings.js";
await createEmbedder({ offline: false }).embed("Prepare the local embedding model.");
console.log("Cache preparado; execute npm run memory:check para validar offline.");

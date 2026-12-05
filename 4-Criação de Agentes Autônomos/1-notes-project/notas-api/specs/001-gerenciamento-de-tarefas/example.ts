import { randomUUID } from "node:crypto";
// Demonstração do domínio/service em memória, sem servidor ou arquivo.
import { InMemoryTaskStore } from "../../src/store/in-memory-task-store.js";
import { TaskService } from "../../src/service/task-service.js";

const service = new TaskService(new InMemoryTaskStore(), randomUUID);
const task = await service.create({ title: "Exemplo de tarefa" });
await service.complete(task.id);
console.log(await service.list({ filter: "done" }));

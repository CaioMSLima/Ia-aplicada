import { JsonTaskStore } from "../../store/json-task-store.js";
import { taskFileIO } from "../../store/task-file.js";

// Processo auxiliar de teste: pausa antes de publicar o novo arquivo.
const [path, id] = process.argv.slice(2);
if (!path || !id || !process.send) throw new Error("Fixture requer caminho, ID e IPC.");
const store = new JsonTaskStore(path, {
  ...taskFileIO,
  rename: async (from, to) => {
    await new Promise<void>(resolve => {
      process.once("message", message => { if (message === "release") resolve(); });
      process.send!({ event: "locked" });
    });
    await taskFileIO.rename(from, to);
  },
});
try {
  await store.insert({ id, title: "Processo concorrente", status: "open" });
} catch (error) {
  process.stderr.write(String(error));
  process.exitCode = 1;
} finally {
  if (process.connected) process.disconnect();
}

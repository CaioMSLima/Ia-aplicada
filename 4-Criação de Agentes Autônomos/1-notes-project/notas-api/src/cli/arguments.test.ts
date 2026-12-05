import assert from "node:assert/strict";
import { test } from "node:test";
import { ValidationError } from "../domain/errors.js";
import { defaultDataFile, parseArguments } from "./arguments.js";
import { resolve } from "node:path";
import { parseServerPort, prepareStartupEnvironment } from "../index.js";
import { testDirectory } from "../integration/test-directory.js";

const id = "123e4567-e89b-42d3-a456-426614174000";
test("CLI interpreta os quatro comandos e preserva título com espaços", () => {
  assert.deepEqual(parseArguments(["create", "--title", "  Comprar pão  "]), {
    command: "create", dataFile: defaultDataFile, title: "Comprar pão",
  });
  assert.deepEqual(parseArguments(["list"]), { command: "list", dataFile: defaultDataFile, filter: "all" });
  for (const filter of ["all", "open", "done"]) assert.equal(parseArguments(["list", "--filter", filter]).command, "list");
  for (const command of ["complete", "remove"]) {
    assert.deepEqual(parseArguments(["--data-file", "minhas tarefas.json", command, id]), {
      command, id, dataFile: resolve("minhas tarefas.json"),
    });
  }
});

test("CLI rejeita argumentos ausentes, extras, repetidos ou inválidos", () => {
  for (const args of [[], ["unknown"], ["create"], ["create", "--title"], ["create", "--title", " "],
    ["create", "--title", "Ok", "--title", "Outro"], ["list", "extra"], ["list", "--filter", "bad"],
    ["list", "--filter", ""], ["list", "--filter", "open", "--filter", "done"], ["list", "--bad", "x"],
    ["list", "--title", "Ok"], ["complete"], ["remove", "bad-id"], ["complete", id, "extra"],
    ["list", "--base-url", "file:///tmp"], ["list", "--base-url", "http://user:pass@localhost"],
    ["list", "--base-url", "http://localhost/path"], ["list", "--base-url", "http://localhost/?q=1"],
    ["list", "--base-url", "http://localhost", "--base-url", "http://localhost"]]) {
    assert.throws(() => parseArguments(args), ValidationError, JSON.stringify(args));
  }
});

test("configuração do servidor valida porta sem iniciar HTTP ao importar", () => {
  assert.equal(parseServerPort([]), 3000);
  assert.equal(parseServerPort(["--port", "0"]), 0);
  assert.equal(parseServerPort(["--port", "65535"]), 65535);
  for (const args of [["--port"], ["--port", "abc"], ["--port", "65536"], ["--port", "-1"], ["--host", "localhost"]]) {
    assert.throws(() => parseServerPort(args), ValidationError);
  }
});

test("startup usa roteador gratuito por padrão com chave e respeita modo local", async () => {
  assert.deepEqual(await prepareStartupEnvironment({ CHAT_MODE: "local" }), { CHAT_MODE: "local" });
  assert.deepEqual(await prepareStartupEnvironment({ OPENROUTER_API_KEY: " key " }), {
    CHAT_MODE: "llm", OPENROUTER_API_KEY: "key", OPENROUTER_MODEL: "openrouter/free",
  });
  assert.deepEqual(await prepareStartupEnvironment({ OPENROUTER_API_KEY: "key", OPENROUTER_MODEL: "custom/free" }), {
    CHAT_MODE: "llm", OPENROUTER_API_KEY: "key", OPENROUTER_MODEL: "custom/free",
  });
});

test("CLI resolve caminho personalizado e rejeita valores ausentes, vazios e repetidos", () => {
  assert.throws(() => parseArguments(["list", "--data-file", "bad" + String.fromCharCode(0)]), ValidationError);
  for (const value of ["arquivo.json", resolve("outro diretório/tarefas.json")]) assert.equal(parseArguments(["list", "--data-file", value]).dataFile, resolve(value));
  for (const args of [["list", "--data-file"], ["list", "--data-file", ""], ["list", "--data-file", "   "], ["list", "--data-file", "a", "--data-file", "b"]]) assert.throws(() => parseArguments(args), ValidationError);
});
test("arquivo padrão permanece ancorado na aplicação ao mudar diretório", async t => {
  const dir = await testDirectory(t);
  const previous = process.cwd();
  try {
    process.chdir(dir);
    assert.equal(parseArguments(["list"]).dataFile, defaultDataFile);
    assert.equal(parseArguments(["list", "--data-file", "local.json"]).dataFile, resolve(dir, "local.json"));
  } finally { process.chdir(previous); }
});

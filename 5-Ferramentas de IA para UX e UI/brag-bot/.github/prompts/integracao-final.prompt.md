---
description: Integre o bragGeneratorFlow ao Angular com Express e HttpClient e valide o build com SSR.
---

# Integração final (Micro-BFF, HttpClient e validação)

O fluxo `bragGeneratorFlow` já existe. A interface também já existe e usa um serviço com dados simulados.

## 1. Use o MCP do Genkit

Consulte o contexto local se necessário para confirmar a sintaxe.

## 2. Backend seguro em `server.ts`

- Modifique o arquivo `server.ts` do Angular.
- Logo após `const server = express();`, adicione `server.use(express.json());`.
- Crie a rota `server.post('/api/brag', async (req, res) => { ... })` **antes** da rota catch-all do Angular (`server.get('**')`).
- Dentro da rota, leia `req.body.definition`.
- Invoque `bragGeneratorFlow` passando exatamente o objeto `{ definition: req.body.definition }`.
- Retorne o resultado em JSON. Em caso de erro, retorne o status HTTP 500.

## 3. Configuração do Angular em `app.config.ts`

Modifique `src/app/app.config.ts` para fornecer o `HttpClient` com `provideHttpClient(withFetch())` para compatibilidade com SSR.

## 4. Atualização do serviço em `brag.service.ts`

Remova completamente o método que gera dados simulados. Injete o `HttpClient` e implemente `generateBrag(definition: string)` com o seguinte fluxo.

1. Defina o signal `loading` como `true`.
2. Faça um POST para `/api/brag` enviando `{ definition }`.
3. Em caso de sucesso, adicione o resultado da API ao signal da lista de brags.
4. Trate possíveis erros da requisição.
5. Defina `loading` como `false` ao finalizar, tanto em caso de sucesso quanto de erro.

## 5. Validação obrigatória do build

Após implementar todas as alterações, execute no terminal o comando de build do projeto, por exemplo, `npm run build`.

Verifique a saída do terminal. Se o Angular apontar erros de TypeScript, dependências ausentes, falhas de SSR ou qualquer outro erro de compilação, corrija o problema autonomamente e execute o build novamente. **Repita até que o build passe com sucesso.**

# Desenvolvimento local

Execute os comandos no PowerShell, na raiz de `cfp-platform` (onde ficam `package.json` e `nx.json`). Você precisa ter Node.js e npm instalados.

## Primeira execução

```powershell
npm.cmd ci
npx.cmd nx serve frontend
```

Abra **http://localhost:4200**. O target `frontend:serve` já inicia a API em **http://localhost:3000/api**. O frontend encaminha as requisições para `/api` ao backend pelo proxy de desenvolvimento. Use **Ctrl+C** no terminal para parar os servidores.

Nas próximas vezes, basta rodar o segundo comando. Os executáveis `.cmd` funcionam no PowerShell mesmo quando a execução dos scripts `.ps1` está bloqueada.

## Outras formas de iniciar

| O que iniciar | Comando |
| --- | --- |
| Apenas a API | `npx.cmd nx serve api` |
| API e frontend, selecionando os dois explicitamente | `npx.cmd nx run-many -t serve -p api frontend` |
| Frontend a partir do build estático | `npx.cmd nx run frontend:serve-static` |

O servidor estático é útil para conferir o build do frontend. Para desenvolver com a API e o proxy, use `serve frontend`.

## Build, testes e inspeção

| O que fazer | Comando |
| --- | --- |
| Gerar o build da API e do frontend | `npx.cmd nx run-many -t build -p api frontend` |
| Rodar os testes unitários dos dois projetos | `npx.cmd nx run-many -t test -p api frontend` |
| Rodar os testes de integração ponta a ponta da API | `npx.cmd nx run api-e2e:e2e` |
| Ver os targets da API | `npx.cmd nx show project api` |
| Ver os targets do frontend | `npx.cmd nx show project frontend` |

## Se o Nx disser que não encontrou o target

Use `serve` para iniciar os aplicativos. Se a mensagem mencionar o target `server`, corrija o nome no comando e remova qualquer barra invertida no final da linha.

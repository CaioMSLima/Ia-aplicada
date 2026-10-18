# Criação de Agentes Autônomos

Este diretório reúne os projetos e experimentos desenvolvidos no módulo de criação de agentes autônomos. A proposta é praticar o desenvolvimento de software com apoio de agentes de IA, organizando o trabalho em etapas de especificação, planejamento, definição de tarefas, implementação e revisão humana.

## Projeto atual: Notas API

O projeto [`1-notes-project/notas-api`](./1-notes-project/notas-api/) é uma aplicação de gerenciamento de tarefas com duas interfaces:

- **API HTTP local:** permite criar, listar, concluir e remover tarefas. Os dados ficam em memória e são apagados quando o servidor é reiniciado.
- **CLI:** oferece as mesmas operações sem iniciar o servidor e persiste os dados em um arquivo JSON.

As duas interfaces são independentes e mantêm coleções separadas.

### Funcionalidades

- Criar tarefas com título obrigatório.
- Listar todas as tarefas ou filtrar por abertas e concluídas.
- Concluir e remover tarefas.
- Validar entradas e informar erros de forma consistente.
- Persistir os dados da CLI em JSON, com validação do arquivo e proteção contra gravações simultâneas.
- Cobrir regras de negócio e integrações com testes automatizados.

### Tecnologias

- Node.js 22
- TypeScript com módulos ESM e modo strict
- `node:http` para o servidor HTTP
- Zod para validação de dados
- `node:test` e `tsx` para os testes

### Como executar

No PowerShell, a partir desta pasta:

```powershell
Set-Location .\1-notes-project\notas-api
npm ci
```

Inicie a API:

```powershell
npm run dev
```

Por padrão, o servidor fica disponível em `http://127.0.0.1:3000`.

Use a CLI em outro terminal:

```powershell
npm run cli -- create --title "Estudar agentes autônomos"
npm run cli -- list
npm run cli -- complete <id>
npm run cli -- remove <id>
```

Substitua `<id>` pelo identificador da tarefa. A CLI salva sua coleção em `data/cli-tasks.json`; ela não envia operações para a API.

### Verificações

Execute os comandos na pasta `1-notes-project/notas-api`:

```powershell
npm run typecheck
npm test
```

## Organização

```text
4-Criação de Agentes Autônomos/
├── README.md
└── 1-notes-project/
    └── notas-api/
        ├── src/       # Código da aplicação e testes
        ├── specs/     # Especificações, planos e tarefas
        ├── .github/   # Instruções e prompts de apoio ao desenvolvimento
        └── README.md  # Documentação técnica completa da aplicação
```

Para detalhes sobre os comandos, rotas HTTP, formato dos dados e tratamento de erros, consulte o [README técnico do Notas API](./1-notes-project/notas-api/README.md).

# Validação — Refletor de aprendizado

Data: 2026-10-29.

Implementado e comprovado:

- saída estruturada OpenRouter por JSON Schema estrito e validação local;
- aprendizado natural assíncrono após persistência do turno;
- barreira para segredos e pedidos de esquecimento;
- fila supervisionada com capacidade, timeout, drain, invalidação e fechamento;
- limite de 10 memórias por usuário;
- ao surgir a 11ª candidata, resumo relacionado é salvo atomicamente e as fontes antigas são excluídas;
- falha ou ausência de consolidação segura preserva as 10 existentes;
- documentação do comportamento natural e da consistência eventual.

Comandos executados:

```text
npm run typecheck
npm test
```

Resultado final: TypeScript sem erros; 181 testes passaram, 0 falharam, sem rede pública ou credenciais. Testes HTTP utilizaram somente loopback local; testes de modelo utilizaram fakes.

Pendente no escopo amplo da feature 010: exposição e autorização da ferramenta LLM `forget_preference`, seus testes de alvo e corrida, e revisão humana final. O pedido de esquecimento já é impedido de virar uma nova memória.

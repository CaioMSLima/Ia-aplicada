##Prompt

# COMANDO DE ENGENHARIA DE FLUXO

Atue como um Arquiteto de Soluções Sênior. Com base na análise de riscos e requisitos refinados que acabamos de gerar acima, crie o código para um Diagrama de Fluxo (Flowchart) utilizando a sintaxe **Mermaid.js**.

## Requisitos do Diagrama:

1. **Orientação:** Top-Down (`graph TD`).
2. **Cobertura:** Deve cobrir o "Caminho Feliz" (Sucesso) e TODOS os "Caminhos Infelizes" (Erros de API, Validação, Timeout, Falta de Saldo) identificados na análise anterior.
3. **Estados de Interface:** Represente claramente telas de *Loading*, *Empty State* e *Feedback de Erro*.
4. **Estilização Semântica:**
   - Use nós retangulares `[]` para Ações do Usuário ou Processos do Sistema.
   - Use losangos `{}` para Decisões de Lógica de Negócio (ex: "Tem saldo?", "API Online?").
   - **Importante:** Aplique estilos (classes) para diferenciar visualmente:
     - `classDef error fill:#f96,stroke:#333,stroke-width:2px;` (Para erros)
     - `classDef success fill:#9f6,stroke:#333,stroke-width:2px;` (Para sucesso)

##Resposta

Flowchart — Agendamento de Pix
O diagrama abaixo cobre o fluxo completo de agendamento, desde a seleção do contato até a execução ou cancelamento do Pix, incluindo os estados de interface e os principais caminhos de falha.

Incluí uma distinção importante: agendamento confirmado não significa pagamento realizado. A verificação definitiva de saldo ocorre na data de execução, embora o sistema também possa consultar o saldo durante a criação.

Criação do agendamento Pix

```mermaid
graph TD
    A[Iniciar Pix agendado] --> B[Loading contatos]
    B --> C{API respondeu}

    C -->|Nao| D[Erro ao carregar]
    D --> B

    C -->|Sim| E{Existem contatos}
    E -->|Nao| F[Empty State sem contatos]
    E -->|Sim| G[Selecionar contato]

    G --> H[Informar valor e data]
    H --> I{Dados validos}

    I -->|Nao| J[Erro de validacao]
    J --> H

    I -->|Sim| K{Data futura}
    K -->|Nao| L[Data invalida]
    L --> H

    K -->|Sim| M[Loading validar limite]
    M --> N{API respondeu}

    N -->|Nao| O[Erro na consulta]
    O --> M

    N -->|Sim| P{Limite disponivel}
    P -->|Nao| Q[Limite excedido]
    Q --> H

    P -->|Sim| R[Revisar agendamento]
    R --> S[Confirmar]
    S --> T{Autenticacao valida}

    T -->|Nao| U[Erro autenticacao]
    U --> S

    T -->|Sim| V[Loading criar agendamento]
    V --> W{Resultado da API}

    W -->|Erro| X[Erro ao agendar]
    W -->|Timeout| Y[Consultar status]
    Y --> Z{Status confirmado}

    Z -->|Nao| AA[Estado pendente]
    Z -->|Sim| AB[Agendamento criado]

    W -->|Sucesso| AB
    AB --> AC[Comprovante agendamento]

    classDef error fill:#f96,stroke:#333,stroke-width:2px;
    classDef success fill:#9f6,stroke:#333,stroke-width:2px;
    classDef loading fill:#dbeafe,stroke:#2563eb,stroke-width:2px;

    class D,J,L,O,Q,U,X,AA error;
    class AB,AC success;
    class B,M,V loading;
```
Cancelamento do agendamento

```mermaid
graph TD
    A[Consultar agendamentos] --> B[Loading lista]
    B --> C{API respondeu}

    C -->|Nao| D[Erro ao carregar]
    D --> A

    C -->|Sim| E{Existem agendamentos}
    E -->|Nao| F[Empty State]

    E -->|Sim| G[Exibir agendamentos]
    G --> H{Pode cancelar}

    H -->|Nao| I[Cancelamento indisponivel]
    H -->|Sim| J[Botao cancelar]

    J --> K{Confirmar cancelamento}
    K -->|Nao| G
    K -->|Sim| L[Loading cancelamento]

    L --> M{Cancelamento confirmado}
    M -->|Sim| N[Agendamento cancelado]
    M -->|Nao| O[Erro ou estado incerto]
    O --> A

    classDef error fill:#f96,stroke:#333,stroke-width:2px;
    classDef success fill:#9f6,stroke:#333,stroke-width:2px;
    classDef loading fill:#dbeafe,stroke:#2563eb,stroke-width:2px;

    class D,O error;
    class N success;
    class B,L loading;
```

Execução do Pix agendado
```mermaid
graph TD
    A[Chegou data de execucao] --> B{Agendamento ativo}

    B -->|Nao| C[Nao executar]
    B -->|Sim| D{Saldo suficiente}

    D -->|Nao| E[Erro saldo insuficiente]
    E --> F[Notificar usuario]

    D -->|Sim| G[Executar Pix]
    G --> H{Resultado da API}

    H -->|Sucesso| I[Pix realizado]
    I --> J[Comprovante pagamento]

    H -->|Erro| K[Pix nao realizado]
    K --> L[Notificar falha]

    H -->|Timeout| M[Consultar transacao]
    M --> N{Status definitivo}

    N -->|Pago| I
    N -->|Falhou| K
    N -->|Pendente| O[Aguardar reconciliacao]
    O --> M

    classDef error fill:#f96,stroke:#333,stroke-width:2px;
    classDef success fill:#9f6,stroke:#333,stroke-width:2px;

    class E,K,L error;
    class I,J success;
```


    Observações arquiteturais
Há quatro pontos que precisam ser considerados antes de transformar o diagrama em implementação:
1. Limite diário: a decisão Limite disponível? depende da definição do PO sobre o que entra no cálculo. A verificação precisa ser atômica no backend.
2. Saldo insuficiente: não se deve presumir que o dinheiro ficará reservado no momento do agendamento. O fluxo contempla a verificação no momento da execução.
3. Timeout e idempotência: um timeout não significa que a operação falhou. A consulta deve usar identificadores persistentes, evitando duplicidade de agendamentos ou pagamentos.
4. Cancelamento e execução concorrentes: o backend deve garantir uma transição de estado consistente para impedir que um agendamento seja marcado como cancelado enquanto seu Pix é efetivado.
Importante: os retornos para tentativa de autenticação, consulta de status e reprocessamento são fluxos conceituais. Em produção, devem ter limites de tentativas, tratamento de expiração e mecanismos de reconciliação. A política de novas tentativas de pagamento também precisa ser definida.

O diagrama está adequado como base de refinamento técnico, mas as regras de limite, cancelamento e tentativas de execução ainda dependem de decisão de negócio.
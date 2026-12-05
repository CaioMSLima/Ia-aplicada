# Ferramentas de IA para UX e UI

Projeto prático de engenharia de prompts que usa modelos de linguagem (LLMs), como o Google Gemini no Google AI Studio, para analisar requisitos, mapear fluxos de interface, priorizar feedback e padronizar mensagens de sistema. O agendamento de Pix é um dos casos de estudo.

## Arquitetura do pipeline

1. **Preparar as entradas.** O [briefing de agendamento de Pix](doc/briefing-bruto.md) reúne as regras de negócio do caso de estudo. Para trabalhar com feedback ou outros conjuntos de dados, use o [prompt de sanitização](prompts/sanatizar%20datasets.md) como referência e remova ou substitua dados pessoais antes de enviar o material ao LLM.
2. **Analisar os requisitos.** O [prompt de análise](data/analista%20de%20requisitos.md) identifica caminhos de erro, conflitos entre regras de negócio e estados de interface, como carregamento, vazio e erro.
3. **Mapear o fluxo de interface.** O [arquivo de fluxogramas](doc/flow%20chart.md) contém instruções e exemplos em Mermaid.js para representar as decisões e os caminhos da jornada.
4. **Classificar feedback.** O [prompt de Product Manager](data/product%20manager.md) classifica relatos por categoria e severidade e propõe ações. O [exemplo de backlog](report/backlog.json) mostra os campos esperados. Cada `original_ref` aponta para o `id` de um registro do [dataset sanitizado](data/feedback-sanitizado.json), que pode ser usado para reproduzir a classificação.
5. **Padronizar mensagens de sistema.** O [prompt de UX Writer](prompts/ux%20writer.md) orienta a criação de mensagens claras e acionáveis em português do Brasil. O [exemplo de localização](report/pt-Br.json) serve como referência para a saída.

## Como utilizar

1. Clone o repositório e entre na pasta do projeto.

   ```bash
   git clone https://github.com/CaioMSLima/Ia-aplicada.git
   cd "Ia-aplicada/5-Ferramentas de IA para UX e UI"
   ```

2. Escolha um arquivo de [`prompts/`](prompts/) e copie as instruções para o Google AI Studio ou para o motor de LLM de sua preferência. Para análise de requisitos ou classificação de feedback, use os prompts correspondentes em [`data/`](data/).
3. Adicione uma entrada fictícia ou previamente sanitizada e execute o prompt. Para testar a análise de requisitos, use o briefing de agendamento de Pix.
4. Revise a resposta antes de reutilizá-la. Se o resultado for integrado a outro sistema, valide o JSON gerado. Os exemplos em `report/` podem ser lidos diretamente por um parser JSON.

## Stack tecnológico

- **Engenharia de Prompt** para definir papéis, regras e formatos de saída.
- **Google Gemini e Google AI Studio** para executar e testar os prompts.
- **Markdown** para organizar briefings, prompts e documentação.
- **JSON** para estruturar tickets e mensagens de localização.
- **Mermaid.js** para representar fluxos e decisões de interface.
- **Data Sanitization (LGPD)** para reduzir a exposição de dados pessoais nas entradas.

Spec 01
: Interface Visual UNIPDS e Mock de Dados

Contexto: Projeto Angular 21 com Tailwind CSS. O Genkit e o MCP já estão instalados.



Objetivos de Interface e Roteamento:

1. Acesse [https://unipds.com.br/org-pos-ia/](https://unipds.com.br/org-pos-ia/) e extraia a identidade visual.
2. Crie dois componentes standalone: `DashboardComponent` e `DetailComponent`. Configure o `app.routes.ts` para navegar entre eles (rota padrão para dashboard e `/detail/:id` para o detalhe).
3. Crie um `BragService` usando Angular Signals. Ele deve ter:
   - Um signal `brags` que guarda um array de conquistas.
   - Um signal `loading` (boolean).
   - Um método `generateMockBrag(prompt: string)` que simula uma chamada de rede (ex: `setTimeout` de 1.5s), ativa o loading, e depois adiciona um objeto JSON mockado estático (com Título, Contexto, Impacto e Tecnologias) na lista de `brags`.
4. No `DashboardComponent` (HTML):
   - Crie um Header com o título "Brag-Bot | Pós IA UNIPDS".
   - Crie um formulário com um `<textarea>` para a conquista bruta e um botão "Destilar Conquista". O botão deve mostrar um spinner ou mudar de texto enquanto `loading` for true.
   - Abaixo do formulário, use o laço `@for` do Angular para renderizar os *cards* das conquistas geradas. Cada card deve ser clicável, redirecionando para o `DetailComponent`.
5. No `DetailComponent` (HTML):
   - Renderize os detalhes completos da conquista (Contexto, Impacto, Métricas e Tecnologias) com um layout de leitura agradável. Adicione um botão para "Voltar ao Dashboard".  &#x20;



Teria como colocar todos os meus prompts em uma pasta de prompts para eu ter uma forma escrita de todos os pronpt que eu usei

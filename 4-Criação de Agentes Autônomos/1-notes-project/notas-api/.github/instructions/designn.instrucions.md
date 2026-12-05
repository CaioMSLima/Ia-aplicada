---
applyTo: "web/**"
---

# Diretrizes de design para a interface web

## Hierarquia visual

- Respeitar os componentes, padrões e tokens existentes antes de criar novas variações.
- Definir uma ação principal clara por contexto; usar estilos secundários para ações de apoio e destacar ações destrutivas de forma distinta.
- Organizar cada página com título descritivo, conteúdo principal e ações relacionadas. Usar títulos semânticos em uma sequência lógica, com um `h1` por página.
- Estabelecer hierarquia tipográfica consistente para títulos, corpo, legendas e metadados. Evitar diferenças arbitrárias de tamanho, peso e cor.
- Manter a ordem visual coerente com a ordem de leitura e de navegação por teclado, inclusive em telas pequenas.

## Espaçamento em escala

- Usar a escala de espaçamento existente. Se não houver uma, adotar tokens baseados em 4 px: 4, 8, 12, 16, 24, 32, 48 e 64 px, preferencialmente expressos em `rem`.
- Aplicar os mesmos tokens a margens, preenchimentos e espaçamentos entre elementos; evitar valores isolados sem justificativa.
- Aproximar elementos relacionados e separar grupos e seções com intervalos maiores.
- Manter alinhamentos, largura de leitura e respiros laterais consistentes. Adaptar grades e espaçamentos à largura disponível sem provocar rolagem horizontal na página.

## Estados vazios e feedback

- Diferenciar carregamento, ausência inicial de dados, busca sem resultados e erro; nunca representar falha como lista vazia.
- Explicar o estado com linguagem curta e específica e oferecer uma próxima ação útil quando houver: criar o primeiro item, limpar filtros ou tentar novamente.
- Preservar filtros e dados já preenchidos ao apresentar erros recuperáveis. Mostrar feedback de validação junto ao campo correspondente.
- Evitar chamadas para ações indisponíveis por falta de permissão. Explicar a limitação quando necessário.
- Identificar carregamento com texto acessível e `aria-busy` quando aplicável; anunciar atualizações relevantes sem mover o foco inesperadamente.

## Dark mode

- Usar tokens semânticos para fundo, superfície, texto, borda, foco e estados; evitar cores fixas espalhadas pelos componentes.
- Oferecer temas claro e escuro completos. Respeitar `prefers-color-scheme` como padrão e, se houver seletor de tema, persistir a escolha explícita do usuário.
- Verificar contraste em ambos os temas, incluindo placeholders, links, campos, mensagens, ícones e indicadores de foco.
- Diferenciar superfícies com cores e bordas adequadas; não depender apenas de sombras. Conferir imagens, gráficos e elementos sobrepostos em ambos os temas.
- Usar `color-scheme` para compatibilizar controles nativos com o tema ativo e evitar flashes do tema incorreto no carregamento.

## Acessibilidade

- Adotar WCAG 2.2 nível AA como referência. Priorizar HTML semântico: botões para ações, links para navegação, landmarks e rótulos associados aos campos.
- Garantir operação por teclado, ordem de foco previsível e foco visível que não fique encoberto. Não remover o contorno sem substituição equivalente.
- Garantir contraste mínimo de 4,5:1 para texto comum, 3:1 para texto grande e 3:1 para limites e indicadores visuais necessários à identificação de controles e estados.
- Não comunicar significado apenas por cor, posição ou ícone. Dar nome acessível a controles que exibem somente ícones e texto alternativo adequado às imagens; ocultar imagens decorativas das tecnologias assistivas.
- Associar erros e instruções aos campos, indicar obrigatoriedade e usar atributos como `aria-invalid` e `aria-describedby` quando necessários.
- Em diálogos, fornecer nome acessível, gerenciar o foco, mantê-lo no diálogo modal e devolvê-lo ao acionador ao fechar. Permitir fechamento por Escape quando apropriado.
- Usar anúncios acessíveis para feedback assíncrono, reservando alertas interruptivos para situações urgentes.
- Respeitar `prefers-reduced-motion`, permitir ampliação do texto em 200% e verificar reflow a 320 CSS px de largura, ressalvadas regiões que exigem duas dimensões, como tabelas extensas.
- Garantir alvos de interação de pelo menos 24 × 24 CSS px ou espaçamento equivalente conforme WCAG 2.2; preferir 44 × 44 CSS px para conforto em telas de toque.

## Verificação antes de concluir

- Conferir hierarquia, espaçamento e responsividade em telas estreitas e largas.
- Exercitar estados vazio, carregando, erro, sucesso e busca sem resultados quando aplicáveis.
- Conferir os temas claro e escuro, navegação por teclado, foco, nomes acessíveis e contraste. Complementar verificações automatizadas com inspeção manual.
- Seguir o fluxo de especificação, planejamento, tarefas e revisão humana exigido pelo projeto ao implementar funcionalidades; estas diretrizes não substituem esse fluxo.

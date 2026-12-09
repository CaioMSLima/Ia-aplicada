# Tasks

## 1. API de propostas

- [ ] 1.1 Registrar propostas validadas no serviço e adicionar GET na coleção. Verificar por HTTP a lista inicial vazia, o formato e a ordem das propostas aceitas, o HTTP 400 para propostas inválidas e a resposta original do POST válido.

## 2. Dashboard e navegação

- [ ] 2.1 Criar o componente standalone e consultar a API com HttpClient e Signals. Testar os estados de carregamento, erro, lista vazia e lista preenchida, incluindo os campos exibidos.
- [ ] 2.2 Registrar a rota do dashboard e ligar o formulário a ela. Verificar acesso direto, navegação por teclado e ausência de envio ao acionar o link.
- [ ] 2.3 Compartilhar os tokens visuais e revisar o formulário e a lista em telas estreitas e largas. Verificar contraste, foco visível e leitura de resumos longos.

## 3. Integração

- [ ] 3.1 Subir frontend e API, enviar uma proposta válida ao POST e confirmar que a lista exibe os dados. Repetir pelo formulário quando a integração HTTP de `add-cfp-feature` estiver disponível.

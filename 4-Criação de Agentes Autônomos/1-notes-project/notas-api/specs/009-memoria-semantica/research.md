# Pesquisa — Memória semântica

Data: 2026-10-27. Referências: [spec](./spec.md), [plano](./plan.md), [modelo](./data-model.md), [contratos](./contracts/README.md), [guia](./quickstart.md).

## Documentação e verificação

O skill Context7 foi lido; resolve-library-id selecionou /huggingface/transformers.js pela fonte oficial e correspondência ao pacote JavaScript, evitando a biblioteca Python. Duas query-docs separadas cobriram pipeline/cache e tokenização.

- [Pipeline e opções](https://github.com/huggingface/transformers.js/blob/main/packages/transformers/src/pipelines.js): revision, cache_dir, local_files_only, device e dtype.
- [Feature extraction](https://github.com/huggingface/transformers.js/blob/main/packages/transformers/src/pipelines/feature-extraction.js): pooling mean, normalize L2 e truncation interna do tokenizer. Não basta limitar caracteres para impedir truncamento.
- [Guia Node/cache](https://github.com/huggingface/transformers.js/blob/main/packages/transformers/docs/source/tutorials/node.md): primeiro download e reutilização local.
- [Metadata npm 4.3.2](https://registry.npmjs.org/@huggingface%2ftransformers/4.3.2): versão consultada em 2026-10-27, sem engines declarado; dependências incluem onnxruntime-node 1.30.0, sharp ^0.35.4 e onnxruntime-web.
- [Metadata do modelo](https://huggingface.co/api/models/Xenova/all-MiniLM-L6-v2): SHA 751bff37182d3f1213fa05d7196b954e230abad9.
- [Tokenizer fixado](https://huggingface.co/Xenova/all-MiniLM-L6-v2/blob/751bff37182d3f1213fa05d7196b954e230abad9/tokenizer_config.json): model_max_length 512.
- [Config fixada](https://huggingface.co/Xenova/all-MiniLM-L6-v2/blob/751bff37182d3f1213fa05d7196b954e230abad9/config.json): hidden_size 384 e max_position_embeddings 512.

Context7 usa fontes main; checar assinaturas no pacote 4.3.2 instalado na implementação. Ausência de engines no registry não comprova compatibilidade com Node 22. Os pesos não foram baixados e nenhuma dependência instalada nesta fase.

## Decisões e alternativas

| Decisão | Motivo |
| --- | --- |
| Modelo/revisão/pacote fixados | Scores precisam permanecer comparáveis em reaberturas |
| CPU fp32 | Inferência local sem exigir GPU e configuração explícita |
| Singleton de promessa lazy | Evita download no import e múltiplas cargas simultâneas |
| Cache por pipeline | Evita alterar env global em testes concorrentes |
| Float32LE via codec explícito | BLOB portátil sem depender de alinhamento de Buffer |
| Metadata auxiliar | Rejeita mistura de espaços sem mudar cinco colunas de memories |
| BEGIN IMMEDIATE depois de embed | Dedup atômica sem lock durante I/O/inferência |
| Limiares sem epsilon | Preserva > 0.92 e >= 0.3 exatos pedidos |
| Campo de fatos separado de message | Preserva autorização e texto original persistido |
| Sem endpoint novo | Pedido atual é Store + recall no chat; gestão via API programática |
| Teste semântico separado e obrigatório para CA-11 | Fake prova algoritmo, não significado real |
| Erro 503 em embedding indisponível | Distingue problema local do upstream LLM 502 |

Busca linear por usuário é suficiente para o escopo atual: índice filtra por user_id, vetor/score calculado em memória. Não adicionar extensão vetorial externa. Complexidade cresce com a quantidade de fatos; paginação/reindexação avançadas não fazem parte desta feature.

## Limites conhecidos

all-MiniLM-L6-v2 não é garantia universal em português. A fixture candidata em inglês “I enjoy jogging.”/“Running makes me happy.” tem vocabulário diferente, mas ainda não há score medido. Não substituir o modelo por outro para esconder falha de teste. Se necessário, escolher outra paráfrase relevante comprovada com zero tokens em comum e documentar essa decisão.

userId é identificador fornecido pelo cliente, não autenticação. ConversationId mantém seu contrato legado; esta feature não atribui proprietário às conversas. Forget remove a memória, não menções já presentes no histórico.

O sandbox falhou ao iniciar; comandos escalados autorizados permitiram leitura e consulta de metadata. Alterações anteriores em features 007/008, README e exemplo da 002 foram observadas e preservadas. Não rodamos suíte ou smoke nesta fase documental.

## Histórico e próximos pontos de verificação

- Specify: limiares, pacote/modelo, cinco colunas, paths e teste real definidos.
- Plan: revisão/pacote/codec/cache/concorrência/contratos escolhidos sem executar inferência.
- Implementação futura: confirmar instalação Windows/Node 22, validar tokenizer sem truncamento e registrar o score da fixture.
- Revisões humanas, tarefas e teste real permanecem pendentes.

## Execução posterior

A implementação foi autorizada por /speckit.implement. O pacote e o modelo real foram validados em Windows/Node 22, com cache offline e score observado 0.6627464558285222 para a fixture sem tokens comuns. Os registros anteriores descrevem o estado durante o planejamento; a situação atual está nas [evidências](./validation.md). Revisões humanas continuam pendentes.

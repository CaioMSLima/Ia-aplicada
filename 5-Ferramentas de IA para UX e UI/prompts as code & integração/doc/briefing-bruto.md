Descrição: Precisamos criar uma tela onde o utilizador possa agendar um Pix. Ele deve escolher o contacto, colocar o valor, selecionar a data e confirmar. Se der sucesso, mostra a tela de comprovante.   

Regras:   
- O limite diário é R$ 5.000,00.
- Não pode agendar para o mesmo dia (se for hoje, é Pix normal).
- Tem que ter um botão para cancelar o agendamento depois.


Resposta:
Análise de Requisitos — Agendamento de Pix
Requisito incompleto — Alto risco
O requisito descreve o fluxo principal, mas deixa de fora cenários importantes relacionados a saldo, limites, segurança, falhas de processamento e cancelamento.

O maior problema é que o fluxo considera que, após o utilizador confirmar, o agendamento sempre será realizado com sucesso. Em uma operação financeira, essa suposição é perigosa.
1. Análise de risco
Risco identificado	Impacto	Severidade
Não define se o limite de R$ 5.000 considera Pix realizados, agendados ou ambos	Pode permitir ultrapassar o limite diário	Crítico
Não especifica o comportamento quando não há saldo na data de execução	Pix pode não ser realizado	Crítico
Não define autenticação na confirmação	Possibilidade de agendamentos não autorizados	Crítico
Não define prazo para cancelar um agendamento	Cancelamento pode ocorrer durante a execução	Alto
Não trata confirmação duplicada	Pode criar dois agendamentos	Crítico
Não diferencia agendamento criado de Pix efetivamente pago	Comprovante pode induzir o utilizador ao erro	Alto
Não define comportamento em feriados ou fins de semana	Interface pode bloquear datas válidas	Moderado

2. Mapeamento de estados de UI
O Front-End precisa contemplar mais estados do que apenas formulário e comprovante.
Fluxo principal e caminhos alternativos

Estados necessários por componente
Componente	Estados que devem ser implementados
Seleção de contato	Carregando, lista disponível, lista vazia, erro ao buscar, contato inválido
Campo de valor	Vazio, válido, formato inválido, valor zero/negativo, limite excedido
Calendário	Data disponível, hoje bloqueado, data passada bloqueada, data inválida
Botão confirmar	Desabilitado, habilitado, processando
Autenticação	Aguardando, validando, recusada, expirada
Agendamento	Enviando, confirmado, rejeitado, resultado desconhecido
Comprovante	Carregando, disponível, indisponível, erro ao compartilhar
Cancelamento	Disponível, solicitando confirmação, processando, cancelado, falha, não permitido

Estados globais da tela
- Loading: carregamento inicial de contatos, limites e informações da conta.
- Empty State: utilizador sem contatos cadastrados ou sem agendamentos.
- Error State: falha de rede, serviço indisponível, timeout e erro inesperado.
- Success State: agendamento criado com identificador e dados confirmados.
- Pending/Unknown State: requisição enviada, mas sem confirmação do servidor. Não permitir uma nova tentativa sem consultar o estado anterior.
3. Cenários ocultos
Os seguintes casos precisam ser especificados e testados.
Checklist de cenários para QA e desenvolvimento

0/10

[ ] Valor acima do limite

Utilizador tenta agendar R$ 5.001,00.

Esperado: Bloquear confirmação e informar limite aplicável.


[ ] Limite acumulado

Já existem R$ 4.000 agendados para uma data e o utilizador tenta mais R$ 2.000.

Esperado: Consultar limite disponível e impedir se a regra considerar o acumulado.


[ ] Saldo insuficiente

Na data de execução, a conta não possui saldo.

Esperado: Definir status de falha, notificação e política de novas tentativas.


[ ] Data inválida

Utilizador tenta agendar para hoje, ontem ou data inexistente.

Esperado: Bloquear datas inválidas e orientar sobre Pix imediato.


[ ] Contato alterado

Chave Pix do contato foi removida ou alterada.

Esperado: Revalidar os dados do destinatário antes de confirmar.


[ ] Duplo clique

Utilizador clica duas vezes em Confirmar.

Esperado: Evitar solicitações simultâneas e exigir idempotência no backend.


[ ] Timeout

O servidor cria o agendamento, mas a resposta não chega.

Esperado: Consultar status por identificador antes de permitir nova tentativa.


[ ] Cancelamento tardio

Utilizador tenta cancelar quando o Pix está em execução.

Esperado: Consultar estado atual e rejeitar cancelamento quando não permitido.


[ ] Concorrência

Dois dispositivos criam agendamentos simultaneamente.

Esperado: Validar limites e concorrência no servidor, de forma atômica.


[ ] Data especial

Agendamento cai em sábado, feriado ou mudança de horário.

Esperado: Definir fuso horário, horário de execução e política de datas.



4. Regras de negócio conflitantes ou inseguras
RN01 — Limite diário ambíguo
A regra diz que o limite diário é R$ 5.000,00, mas não define a referência.

Exemplo: um utilizador agenda R$ 5.000 para amanhã e mais R$ 5.000 para depois de amanhã.

Isso é permitido?

Recomendação: definir se o limite é por data de execução, data de criação, transações efetivadas ou soma de operações. Também é necessário verificar os limites regulatórios e de segurança aplicáveis à instituição.
RN02 — Agendamento não é pagamento concluído
O requisito determina que, em caso de sucesso, seja exibido um comprovante.

Porém, o sucesso significa apenas que o agendamento foi registrado, não que o destinatário recebeu o dinheiro.

Recomendação: exibir "Comprovante de agendamento Pix", com status "Agendado", data prevista, valor, destinatário e identificador. O comprovante de pagamento deve ser disponibilizado após a efetivação.
RN03 — Cancelamento sem critérios
A regra exige um botão de cancelamento, mas não define quando ele aparece.

Recomendação: disponibilizar o botão apenas para agendamentos elegíveis. O backend deve validar novamente o status, pois a operação pode ter começado entre a exibição do botão e o clique.
RN04 — Falta de validação de segurança
O requisito não menciona autenticação, autorização ou prevenção de duplicidade.

Recomendação: exigir os controles de autenticação definidos pela instituição, validar a titularidade da conta e usar chave de idempotência na criação do agendamento. Nenhuma validação financeira deve depender exclusivamente do Front-End.
5. Perguntas que precisam ser respondidas pelo PO
Estas são as principais decisões pendentes. É possível preencher as respostas para organizar o refinamento.
1. Como funciona o limite diário de R$ 5.000?

Por data de execução

Por data de criação

Soma de Pix imediatos e agendados

Ainda não definido



2. O que acontece se não houver saldo no dia?

Falha imediatamente

Tenta novamente

Notifica e aguarda ação

Ainda não definido



3. Até quando é permitido cancelar?

Até o dia anterior

Até antes do processamento

Outra regra

Ainda não definido



4. Como o utilizador confirma o agendamento?

Senha ou biometria

Autenticação por risco

Somente botão de confirmação

Ainda não definido



5. É possível agendar para fins de semana e feriados?

Sim

Não

Depende da regra da instituição

Ainda não definido


 Copiar decisões para refinamento
6. Critérios de aceite sugeridos
ID	Critério
CA01	O utilizador só pode avançar com contato, valor e data válidos.
CA02	Datas anteriores ou iguais à data atual não podem ser selecionadas.
CA03	O limite aplicável deve ser validado no backend antes da criação.
CA04	O botão Confirmar deve apresentar estado de processamento e impedir envios simultâneos.
CA05	O agendamento só deve ser apresentado como confirmado após resposta conclusiva do backend.
CA06	O comprovante deve distinguir agendamento de pagamento efetivado.
CA07	O utilizador pode consultar os agendamentos e solicitar cancelamento quando elegível.
CA08	O cancelamento deve exigir confirmação e retornar o estado atualizado.
CA09	Em timeout ou resultado desconhecido, a interface deve consultar o status sem criar duplicidade.
CA10	Todas as operações devem respeitar autenticação, autorização e regras de segurança da instituição.

7. Recomendação para implementação
Eu não aprovaria esse requisito para desenvolvimento sem esclarecer pelo menos as regras de limite, saldo, cancelamento e autenticação.

Prioridade de implementação:
1. P0 — Obrigatório: validações financeiras, autorização, idempotência, confirmação, tratamento de timeout e regras de cancelamento.
2. P1 — Importante: estados de carregamento, mensagens de erro, histórico e consulta de agendamentos.
3. P2 — Melhoria: compartilhamento do comprovante, notificações e recursos adicionais de acessibilidade.
Conclusão: o fluxo feliz está descrito, mas ainda faltam contratos de API, regras financeiras e estados de interface para uma implementação segura. O próximo passo é obter as decisões do PO e transformar os critérios de aceite em cenários de teste automatizados.
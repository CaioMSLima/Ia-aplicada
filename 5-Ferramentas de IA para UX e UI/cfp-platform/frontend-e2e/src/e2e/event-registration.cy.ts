describe('Cadastro de eventos', () => {
  it('confirma o cadastro de um evento com dados válidos', () => {
    const eventDate = new Date();
    eventDate.setUTCDate(eventDate.getUTCDate() + 30);

    cy.visit('/event/new');
    cy.get('[name="name"]').type('Encontro de tecnologia E2E');
    cy.get('[name="address"]').type('Rua dos Testes, 123');
    cy.get('[name="capacity"]').type('100');
    cy.get('[name="date"]').type(eventDate.toISOString().slice(0, 10));
    cy.get('button[type="submit"]').click();

    cy.contains('Evento cadastrado com sucesso').should('be.visible');
  });

  it('exibe validação nativa nos quatro campos obrigatórios vazios', () => {
    cy.visit('/event/new');
    cy.get('button[type="submit"]').click();

    cy.get('form :invalid').should('have.length', 4);
    for (const name of ['name', 'address', 'capacity', 'date']) {
      cy.get(`[name="${name}"]:required:invalid`)
        .should('have.prop', 'validationMessage')
        .should('not.be.empty');
    }
  });
});

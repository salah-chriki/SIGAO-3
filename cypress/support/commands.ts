/// <reference types="cypress" />

declare namespace Cypress {
  interface Chainable {
    loginAs(role: string): Chainable;
  }
}

Cypress.Commands.add("loginAs", (role: string) => {
  const email = Cypress.env(`${role}_USER_EMAIL`);
  cy.session(`${role}-user-session`, () => {
    cy.visit("/login");
    cy.get('input[id="email"]').type(email);
    cy.get('input[id="password"]').type(Cypress.env("PASSWORD"));
    cy.get('button[type="submit"]').click();
    cy.url().should("not.include", "/login");
  });
});

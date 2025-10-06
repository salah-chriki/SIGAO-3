import { slowCypressDown } from "cypress-slow-down";
slowCypressDown();

describe("SM User Workflow - Step 2", () => {
  const email = Cypress.env("SM_USER_EMAIL");
  const password = Cypress.env("PASSWORD");

  // Setup session before all tests
  beforeEach(() => {
    cy.session("sm-user-session", () => {
      cy.visit("/login");
      cy.get('input[id="email"]').type(email);
      cy.get('input[id="password"]').type(password);
      cy.get('button[type="submit"]').click();
      cy.url().should("not.include", "/login");
    });
  });

  it("Should go to last DAO in VALIDATION SM and send it to CE for validation", () => {
    // Visit dashboard
    cy.visit("/dashboard");
    cy.url().should("include", "/dashboard");

    // Click on the last DAO in the 2nd kanban column ("Validation SM")
    cy.get(".space-x-6 > div").eq(1).find('a[href*="/dao/"]').first().click();

    // Verify we're on the DAO detail page
    cy.url().should("include", "/dao/");

    // Click on "Transmettre à la CE pour Validation" button
    cy.contains("Transmettre à la CE pour Validation").click();

    // In the dialog, fill the DAO reference with dynamic value
    const dynamicReference = `DAO-${Date.now()}`;
    cy.get('input[id="dao-reference"]').type(dynamicReference);

    // Confirm and transmit (keeping default date)
    cy.contains("Confirmer et Transmettre").click();

    // Validate that the transmission was successful
    cy.contains("Transmis!").should("be.visible");
    cy.contains("Le DAO a été envoyé à la Commission d'Évaluation.").should(
      "be.visible"
    );
  });
});

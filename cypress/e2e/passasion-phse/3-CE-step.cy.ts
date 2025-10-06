import { slowCypressDown } from "cypress-slow-down";
slowCypressDown();

describe("CE User Workflow - Step 3", () => {
  const email = Cypress.env("CE_USER_EMAIL");
  const password = Cypress.env("PASSWORD");

  // Setup session before all tests
  beforeEach(() => {
    cy.session("ce-user-session", () => {
      cy.visit("/login");
      cy.get('input[id="email"]').type(email);
      cy.get('input[id="password"]').type(password);
      cy.get('button[type="submit"]').click();
      cy.url().should("not.include", "/login");
    });
  });

  it("CE should validate DAO sent from SM", () => {
    // Visit dashboard
    cy.visit("/dashboard");
    cy.url().should("include", "/dashboard");

    // Click on the first DAO available for evaluation
    cy.get('a[href*="/dao/"]').first().click();

    // Verify we're on the DAO detail page
    cy.url().should("include", "/dao/");

    // Verify CE view is loaded
    cy.contains("Récapitulatif du DAO à évaluer").should("be.visible");

    // Click on "Valider le DAO" button
    cy.contains("Valider le DAO").click();

    // In the dialog, keep default date and confirm validation
    cy.get("button").contains("Confirmer").click();

    // Validate that the validation was successful
    cy.contains(
      "Le DAO a été validé et transmis au Service Marché pour publication."
    ).should("be.visible");
  });
});

import { slowCypressDown } from "cypress-slow-down";
slowCypressDown();

describe("CE User Workflow - Step 3", () => {
  // Setup session before all tests
  beforeEach(() => {
    cy.loginAs("CE");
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

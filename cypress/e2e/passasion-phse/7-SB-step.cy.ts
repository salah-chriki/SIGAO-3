import { slowCypressDown } from "cypress-slow-down";
slowCypressDown();

describe("SB User Workflow - Step 7", () => {
   // Setup session before all tests
  beforeEach(() => {
    cy.loginAs("SB")
  });

  it("SB should approve budget engagement for contract", () => {
    // Visit dashboard
    cy.visit("/dashboard");
    cy.url().should("include", "/dashboard");

    // Click on the first DAO that needs budget approval
    cy.get('a[href*="/dao/"]').first().click();

    // Verify we're on the DAO detail page
    cy.url().should("include", "/dao/");

    // Click on "Approuver l'Engagement" button
    cy.contains("Approuver l'Engagement").click();

    // Keep default date and confirm approval
    cy.get(".space-y-2 + div button").last().click();

    // Validate that the budget approval was successful
    cy.contains("Approuvé!").should("be.visible");
  });
});

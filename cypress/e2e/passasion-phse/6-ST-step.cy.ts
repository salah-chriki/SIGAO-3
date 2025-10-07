import { slowCypressDown } from "cypress-slow-down";
slowCypressDown();

describe("ST User Workflow - Step 6", () => {
   // Setup session before all tests
  beforeEach(() => {
    cy.loginAs("ST")
  });

  it("ST should apply technical signature to contract", () => {
    // Visit dashboard
    cy.visit("/dashboard");
    cy.url().should("include", "/dashboard");

    // Click on the first DAO that needs ST intervention (exclude the create button)
    cy.get('a[href*="/dao/"]').not('[href="/dao/new"]').first().click();

    // Verify we're on the DAO detail page
    cy.url().should("include", "/dao/");

    // Click on "Appliquer la Signature Technique" button
    cy.contains("Appliquer la Signature Technique").click();

    // Keep default date and confirm signature
    cy.get(".space-y-2 + div button").last().click();

    // Validate that the signature was applied successfully
    cy.contains("Signé!").should("be.visible");
  });
});

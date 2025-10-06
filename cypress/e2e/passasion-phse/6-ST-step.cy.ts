import { slowCypressDown } from "cypress-slow-down";
slowCypressDown();

describe("ST User Workflow - Step 6", () => {
  const email = Cypress.env("ST_USER_EMAIL");
  const password = Cypress.env("PASSWORD");

  // Setup session before all tests
  beforeEach(() => {
    cy.session("st-user-session", () => {
      cy.visit("/login");
      cy.get('input[id="email"]').type(email);
      cy.get('input[id="password"]').type(password);
      cy.get('button[type="submit"]').click();
      cy.url().should("not.include", "/login");
    });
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

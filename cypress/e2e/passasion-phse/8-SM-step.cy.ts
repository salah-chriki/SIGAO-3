import { slowCypressDown } from "cypress-slow-down";
slowCypressDown();

describe("SM User Workflow - Step 8", () => {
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

  it("SM should complete all contracting steps", () => {
    // Visit dashboard
    cy.visit("/dashboard");
    cy.url().should("include", "/dashboard");

    // Click on the first DAO in the 7th kanban column ("Contractualisation")
    cy.get(".space-x-6 > div").eq(6).find('a[href*="/dao/"]').first().click();

    // Verify we're on the DAO detail page
    cy.url().should("include", "/dao/");

    // Step 1: Approuver le Marché
    cy.contains("Approuver le Marché").click();
    cy.get(".space-y-2 + div button").last().click();
    cy.contains("Marché Approuvé").should("be.visible");

    // Step 2: Viser le Marché (if required)
    cy.get("body").then(($body) => {
      if ($body.text().includes("Viser le Marché")) {
        cy.contains("Viser le Marché").click();
        cy.get(".space-y-2 + div button").last().click();
        cy.contains("Marché Visé").should("be.visible");
      }
    });

    // Step 3: Notifier l'approbation au titulaire
    cy.contains("Notifier l'approbation au titulaire").click();
    cy.get(".space-y-2 + div button").last().click();
    cy.contains("Approbation Notifiée").should("be.visible");

    // Step 4: Confirmer Remise Marché
    cy.contains("Confirmer Remise Marché").click();
    cy.get(".space-y-2 + div button").last().click();
    cy.contains("Remise confirmée").should("be.visible");

    // Step 5: Confirmer Dépôt Caution
    cy.contains("Confirmer Dépôt Caution").click();
    cy.get(".space-y-2 + div button").last().click();
    cy.contains("Caution confirmée").should("be.visible");

    // Step 6: Élaborer l'Ordre de Service
    cy.contains("Élaborer l'Ordre de Service").click();
    cy.get(".space-y-2 + div button").last().click();
    cy.contains("Exécution Démarrée!").should("be.visible");
  });
});

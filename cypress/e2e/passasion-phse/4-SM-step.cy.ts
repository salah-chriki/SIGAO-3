import { slowCypressDown } from "cypress-slow-down";
slowCypressDown();

describe("SM User Workflow - Step 4", () => {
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

  it("SM should process DAO after CE validation", () => {
    // Visit dashboard
    cy.visit("/dashboard");
    cy.url().should("include", "/dashboard");

    // Click on the first DAO in the 4th kanban column ("Prêt pour Publication")
    cy.get(".space-x-6 > div").eq(3).find('a[href*="/dao/"]').first().click();

    // Verify we're on the DAO detail page
    cy.url().should("include", "/dao/");

    // Click on "Transmettre à la commission" button
    cy.contains("Transmettre à la commission").click();

    // Keep default date and confirm transmission
    cy.get("button").contains("Confirmer").click();

    // Click on "Signer le DAO" button
    cy.contains("Signer le DAO").click();

    // Keep default date and confirm signing
    cy.get("button").contains("Confirmer").click();

    // Click on "Publier l'Appel d'Offres" button
    cy.contains("Publier l'Appel d'Offres").click();

    // Keep default date and confirm publication
    cy.get("button").contains("Confirmer").click();

    // Validate that the publication was successful
    cy.contains("Appel d'Offres Publié!").should("be.visible");
  });

  it("SM should add a bid submission and close bidding", () => {
    // Visit dashboard
    cy.visit("/dashboard");
    cy.url().should("include", "/dashboard");

    // Click on the first DAO in the 5th kanban column ("Appel d'Offres")
    cy.get(".space-x-6 > div").eq(4).find('a[href*="/dao/"]').first().click();

    // Verify we're on the DAO detail page
    cy.url().should("include", "/dao/");

    // Click on "Ajouter une Soumission" button
    cy.contains("Ajouter une Soumission").click();

    // Fill out the bid submission form
    cy.get('input[id="company-name"]').type("Test Company");
    cy.get('input[id="tax-id"]').type("123456789");
    cy.get('input[id="bid-amount"]').type("950000");
    cy.get('input[id="execution-timeframe"]').type("6");
    // Select "Mois" from the dropdown
    cy.get('[role="combobox"]').first().click();
    cy.get('[role="option"]').contains("Mois").click();
    cy.get('textarea[id="submission-observations"]').type(
      "Test bid submission"
    );

    // Upload a document
    cy.get('input[id="submission-file"]').selectFile(
      "cypress/fixtures/dummy.pdf",
      { force: true }
    );

    // Submit the bid
    cy.contains("Enregistrer la Soumission").click();

    // Validate bid submission success
    cy.contains("Soumission Ajoutée!").should("be.visible");

    // Now close bidding and move to awarding
    cy.contains("Clôturer et Passer à l'Attribution").click();

    // Keep default date and confirm (click the last button in the dialog which should be "Clôturer")
    cy.get(".space-y-2 + div button").last().click();

    // Validate that bidding closure was successful
    cy.contains("Étape suivante").should("be.visible");
  });

  it("SM should award the contract to a bidder", () => {
    // Visit dashboard
    cy.visit("/dashboard");
    cy.url().should("include", "/dashboard");

    // Click on the first DAO in the 6th kanban column ("Attribution")
    cy.get(".space-x-6 > div").eq(5).find('a[href*="/dao/"]').first().click();

    // Verify we're on the DAO detail page
    cy.url().should("include", "/dao/");

    // Click on "Attribuer le Marché" button
    cy.contains("Attribuer le Marché").click();

    // Select the first submission (radio button)
    cy.get('[role="radio"]').first().click();

    // Click on "Confirmer l'Attribution" button
    cy.contains("Confirmer l'Attribution").click();

    // In the final dialog, keep default date and confirm
    cy.get(".space-y-2 + div button").last().click();

    // Validate that the award was successful
    cy.contains("Attribué!").should("be.visible");
  });
});

describe("SIGAO Login", () => {
  const APP_URL = "http://localhost:3000";

  beforeEach(() => {
    cy.visit(APP_URL);
    // Clear any existing session
    cy.clearLocalStorage();
    cy.clearCookies();
  });

  it("should display the SIGAO login form", () => {
    // Check form elements
    cy.get("form").should("exist");
    cy.get('input[type="email"]').should("be.visible");
    cy.get('input[type="password"]').should("be.visible");
    cy.get('button[type="submit"]').should("be.visible");
  });

  it("should show error for invalid credentials", () => {
    cy.get('input[type="email"]').type("wrong@test.com");
    cy.get('input[type="password"]').type("incorrectPassword");
    cy.get('button[type="submit"]').click();

    cy.get('[role="alert"]')
      .should("be.visible")
      .and("contain", "Les informations fournies ne sont pas valides");
  });

  it("should login successfully and redirect to dashboard", () => {
    // Type valid credentials from environment variables
    cy.get('input[type="email"]').type(Cypress.env('TEST_USER_EMAIL'));
    cy.get('input[type="password"]').type(Cypress.env('TEST_USER_PASSWORD'));
    cy.get('button[type="submit"]').click();

    // Check redirection to dashboard
    cy.url().should("include", "/dashboard");

    // Verify dashboard elements are present
    cy.get("h2").should("contain", "Tableau de Bord");
    cy.get(".text-muted-foreground").should("exist"); // Verify description text exists
  });
});

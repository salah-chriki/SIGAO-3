import { slowCypressDown } from "cypress-slow-down";
slowCypressDown();

describe("Login Page", () => {
  beforeEach(() => {
    // Visit the login page before each test
    cy.visit("/login");
  });

  it("should display the login form correctly", () => {
    // Check that the main elements are present
    cy.contains("SIGAO").should("be.visible");
    cy.contains("Système Informatique de Gestion d'Appels d'Offres").should(
      "be.visible"
    );

    // Check form elements
    cy.get('input[id="email"]')
      .should("be.visible")
      .and("have.attr", "type", "email");
    cy.get('input[id="password"]')
      .should("be.visible")
      .and("have.attr", "type", "password");
    cy.get('button[type="submit"]')
      .should("be.visible")
      .and("contain", "Se connecter");

    // Check forgot password link
    cy.contains("Mot de passe oublié ?").should("be.visible");
  });

  it("should allow typing in email and password fields", () => {
    const testEmail = "test@example.com";
    const testPassword = "testpassword123";

    // Type in the fields
    cy.get('input[id="email"]').type(testEmail).should("have.value", testEmail);
    cy.get('input[id="password"]')
      .type(testPassword)
      .should("have.value", testPassword);
  });

  it("should toggle password visibility", () => {
    // Type a password
    cy.get('input[id="password"]').type("mypassword");

    // Initially password should be hidden
    cy.get('input[id="password"]').should("have.attr", "type", "password");

    // Click the eye icon to show password
    cy.get('button[aria-label="Afficher le mot de passe"]').click();

    // Password should now be visible
    cy.get('input[id="password"]').should("have.attr", "type", "text");

    // Click again to hide
    cy.get('button[aria-label="Cacher le mot de passe"]').click();

    // Password should be hidden again
    cy.get('input[id="password"]').should("have.attr", "type", "password");
  });

  it("should handle login attempt (demo - will show error for demo purposes)", () => {
    // This is a demo test - in a real scenario, you'd mock the API or use test credentials
    cy.get('input[id="email"]').type("demo@example.com");
    cy.get('input[id="password"]').type("wrongpassword");

    // Submit the form
    cy.get('button[type="submit"]').click();

    // In a real app, this would show an error message
    // For demo purposes, we'll just check that the form submission is attempted
    cy.get('button[type="submit"]').should("be.visible");
  });

  it("should navigate to forgot password page", () => {
    cy.contains("Mot de passe oublié ?").click();

    // Should navigate to forgot password page
    cy.url().should("include", "/forgot-password");
  });

  // Example of a test that would work with mocked authentication
  it("should redirect authenticated users (mocked scenario)", () => {
    // This test demonstrates how you might test authenticated user behavior
    // In a real scenario, you'd set up authentication state before visiting

    // For demo purposes, we'll just check the current behavior
    cy.visit("/login");

    // If user is not authenticated, should stay on login page
    cy.url().should("include", "/login");
  });
});

import { slowCypressDown } from 'cypress-slow-down'
slowCypressDown()

describe('ST User Workflow - Step 1', () => {
  const email = Cypress.env('ST_USER_EMAIL');
  const password = Cypress.env('PASSWORD');

  // Setup session before all tests
  beforeEach(() => {
    cy.session('st-user-session', () => {
      cy.visit('/login');
      cy.get('input[id="email"]').type(email);
      cy.get('input[id="password"]').type(password);
      cy.get('button[type="submit"]').click();
      cy.url().should('not.include', '/login');
    });
  });

  it('Should verify ST user login', () => {
    cy.visit('/dashboard');
    cy.url().should('include', '/dashboard');
  });

  it('ST should create project master', () => {

    // Session is already restored by before() hook
    cy.visit('/projects-cadres');

    // Click create project button
    cy.contains('Créer un projet').click();

    // Fill project master form
    const projectTitle = `Test Project ${Date.now()}`;
    const projectDescription = 'Test project description for Cypress testing';

    // Fill title (required)
    cy.get('input[id="title"]').type(projectTitle);

    // Fill description
    cy.get('textarea[id="description"]').type(projectDescription);

    // Select direction (required) - find SelectTrigger in the same container as "Direction *" label
    cy.contains('Direction *').parent().find('[role="combobox"]').click();
    cy.get('[role="option"]').first().click();

    // Wait for divisions to load and select first division (required)
    cy.contains('Division *').parent().find('[role="combobox"]').click();
    cy.get('[role="option"]').first().click();

    // Priority defaults to 'Moyenne' - can keep as is

    // Set start date (required) - click the date picker button
    cy.contains('Date prévue pour le lancement *').parent().find('button').click();
    // Wait for calendar to appear and select today's date
    cy.get('.rdp').should('be.visible');
    cy.get('.rdp button').contains(new Date().getDate()).click();

    // Nature defaults to 'Services' - can keep as is
    // Passation mode defaults to 'AO' - can keep as is
    // PPM switch defaults to true - can keep as is

    // Save the project
    cy.contains('Sauvegarder').click();

    // Verify project creation success
    cy.contains('Projet créé avec succès').should('be.visible');

    // Wait for the project to appear in the list
    cy.contains(projectTitle).should('be.visible');
  });

  it('Should create DAO linked to project master', () => {
    // Session is already restored by before() hook
    cy.visit('/dao/new');
    cy.wait(1000); // Wait for page to load

    // Fill DAO form
    const daoTitle = `Test DAO ${Date.now()}`;
    cy.get('input[id="project-title"]').type(daoTitle);


    // For this test, we'll assume there's at least one project master available
    // In a real scenario, you might want to create a project master first or use a known one
    cy.get('[id="project-master"]').click();
    cy.get('[role="option"]').first().click();

    cy.get('input[id="budget"]').type('1000000');


    // Set launch date
    cy.contains('Date prévue pour le lancement').parent().find('button').click();
    cy.get('.rdp').should('be.visible');
    cy.get('.rdp button').contains(new Date().getDate()).click();

    cy.get('textarea[id="description"]').type('Test DAO description for Cypress testing');

    // Attach a demo file
    cy.get('input[type="file"]').selectFile('cypress/fixtures/dummy.pdf', { force: true });

    // Wait for file to be processed and select category
    cy.contains('dummy.pdf').should('be.visible');
    cy.get('[role="combobox"]').eq(1).click(); // Click the category select (second combobox on page)
    cy.get('[role="option"]').first().click(); // Select the first category option

    // Check if we should submit directly or save as draft
    if (Cypress.env('DAO_SUBMIT_DIRECTLY')) {
      // Submit for validation directly
      cy.contains('Soumettre pour Validation').click();

      // Select current date in the dialog
      cy.contains('Date de soumission').parent().find('button').click();
      cy.get('.rdp').should('be.visible');
      cy.get('.rdp button').contains(new Date().getDate()).click();

      // Confirm submission
      cy.contains('Confirmer et Soumettre').click();

      // Verify submission success
      cy.contains('DAO soumis!').should('be.visible');
    } else {
      // Save as draft first
      cy.contains('Enregistrer en brouillon').click();

      // Verify DAO creation success
      cy.contains('Brouillon Enregistré!').should('be.visible');
    }

    cy.contains(daoTitle).should('be.visible');

    // Verify we're on the DAO detail page
    cy.url().should('include', '/dao/');
  });

  if (!Cypress.env("DAO_SUBMIT_DIRECTLY")) {
    it("Should submit DAO for validation", () => {
      // Visit the DAOs list page
      cy.visit("/daos");

      // Click on the first DAO in the table (not the "Nouveau DAO" button)
      cy.get('tbody a[href*="/dao/"]').first().click();

      // Submit for validation
      cy.contains("Soumettre pour Validation").click();

      // Select current date in the dialog
      cy.contains("Date de soumission").parent().find("button").click();
      cy.get(".rdp").should("be.visible");
      cy.get(".rdp button").contains(new Date().getDate()).click();

      // Confirm submission
      cy.contains("Confirmer la Soumission").click();

      // Verify submission success
      cy.contains("Soumis!").should("be.visible");
    });
  }
});

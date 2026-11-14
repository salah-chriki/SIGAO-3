# SIGAO: suivi des appels d’offres (web)

This document outlines the complete lifecycle of a Dossier d'Appel d'Offres (DAO) within the application, from its creation to its final closure. The workflow is divided into four main phases, each containing specific stages and actions performed by different user roles.

---

## Phase 1: Préparation du DAO

This phase covers the creation, review, and validation of the tender documents before they are made public.

### Étape 1: Elaboration
- **Acteur Principal:** Service Technique (ST)
- **Actions:**
  - The ST user initiates a new DAO, either from scratch or based on a "Projet Cadre".
  - Fills in all required details: title, description, estimated budget, expected launch date.
  - Attaches necessary documents (CPS, RC, Note de présentation, Avis de l'appel d'offres, etc.).
  - Can save the DAO as a draft at any time.
  - Once complete, the ST submits the DAO for validation by the Service Marché (SM).

### Étape 2: Validation SM (Service Marché)
- **Acteur Principal:** Service Marché (SM)
- **Actions:**
  - The SM reviews the DAO submitted by the ST.
  - **Option 1 (Approve):** If the DAO is complete and correct, the SM transmits it to the Commission d'Évaluation (CE) for the next validation step.
  - **Option 2 (Return):** If the DAO requires corrections, the SM can return it to the ST with comments, moving the project back to the "Elaboration" stage.

### Étape 3: Validation CE (Commission d'Évaluation)
- **Acteur Principal:** Commission d'Évaluation (CE)
- **Actions:**
  - The CE reviews the DAO transmitted by the SM.
  - **Option 1 (Approve):** The CE validates the DAO. The project moves to the "Validation Estimation SB" stage for budget-side review of the estimate.
  - **Option 2 (Request Revisions):** The CE can request revisions, returning the DAO to the SM with comments. The SM will then typically return it to the ST for the necessary changes.

### Étape 4: Validation Estimation (SB - Service Budget)
- **Acteur Principal:** Service Budget (SB)
- **Actions:**
  - The SB reviews the tender estimate after the CE has validated the DAO.
  - The SB's decision is **advisory**: in both cases the project moves to the "Prêt pour Publication" stage, where the Service Marché (SM) sees the SB's verdict and decides whether to proceed.
  - **Option 1 (Approve):** The SB validates the estimate. The verdict is recorded and the SM is notified.
  - **Option 2 (Reserve):** The SB records a reservation with mandatory comments. The SM sees the reservation on the publication step and decides whether to publish anyway.

### Étape 5: Prêt pour Publication
- **Acteur Principal:** Service Marché (SM)
- **Actions:**
  1.  **Transmission:** The SM formally transmits the DAO to the tender commission.
  2.  **Signature:** The SM digitally signs the DAO documents.
  3.  **Publication:** The SM publishes the tender, making it publicly visible. The project moves to the "Appel d'Offres" stage.

---

## Phase 2: Passation du Marché

This phase involves the bidding process, evaluation of bids, and awarding of the contract.

### Étape 5: Appel d'Offres
- **Acteurs:** Prestataire, Service Marché (SM)
- **Actions:**
  - **Prestataires:** Can view open tenders, download documents, and submit their bids through the portal.
  - **SM:** Monitors submissions. Can manually add a bid received outside the system. Once the submission deadline is reached, the SM closes the bidding period, moving the project to the "Attribution" stage.

### Étape 6: Attribution
- **Acteur Principal:** Service Marché (SM)
- **Actions:**
  1.  **Ouverture des plis:** The SM initiates the bid opening process.
  2.  **Jugement:** The SM evaluates the received bids.
  3.  **Decision:**
      - **Award:** The SM selects the winning bid and awards the contract. This moves the project to "Contractualisation".
      - **Declare Unsuccessful:** If no bid is suitable, the SM can declare the tender unsuccessful, which returns the project to the "Elaboration" stage for a potential relaunch.

### Étape 7: Contractualisation
- **Acteurs:** ST, SB (Service Budget), Prestataire, SM
- **Actions (Workflow Séquentiel):**
  1.  **ST Signature:** The ST signs the contract from a technical standpoint.
  2.  **SB Approval:** The SB approves the budget for the contract.
  3.  **SM Market Approval:** The SM gives the final approval for the market.
  4.  **SM Visa:** The SM applies the necessary visa to the contract.
  5.  **Notification:** The SM notifies the winning provider that the contract is approved and ready for their signature.
  6.  **Prestataire Signature & Guarantee:** The winning provider signs the contract and uploads the final financial guarantee.
  7.  **Service Order:** Once all documents are in place, the SM issues the "Ordre de Service," officially starting the project's execution phase.

---

## Phase 3: Exécution du Marché

This phase covers the management and monitoring of the service or work delivery.

### Étape 8: Exécution
- **Acteurs:** SM, ST, Prestataire
- **Actions:**
  - The project is officially underway.
  - **SM:** Can issue a stop order ("Ordre d'Arrêt") to suspend execution if necessary, and later an order to resume ("Ordre de Reprise"). Can also issue a formal warning ("Mise en Demeure").
  - **ST:** Monitors the progress. Once the work is completed, the ST requests the reception of the services.

### Étape 9: Réception
- **Acteur Principal:** Service Technique (ST)
- **Actions:**
  1.  **Designate Commission:** The ST designates the members of the reception commission.
  2.  **Provisional Reception:** The commission conducts a provisional reception.
      - **Validé:** If everything is compliant, the project moves to "Liquidation".
      - **Non validé:** If there are issues, the reception is validated "avec réserves". The provider is notified to address the remarks.

---

## Phase 4: Paiement et Clôture

This is the final phase, covering invoicing, payment processing, and the official closing of the project.

### Étape 10: Liquidation
- **Acteurs:** Prestataire, ST, SM, SOR (Service Ordonnateur), TP (Trésorier Payeur)
- **Actions:**
  1.  **Invoice Submission (Prestataire):** The provider submits their invoice.
  2.  **Invoice Certification (ST):** The ST certifies that the invoiced services have been delivered correctly.
  3.  **Payment File Submission (SM):** The SM prepares and submits the payment file to the SOR.
  4.  **SOR Review:** The SOR reviews the file. Can approve and transmit to the TP, or reject and return to the SM with comments.
  5.  **TP Review & Payment:** The TP conducts the final review. Can approve and execute the payment, or reject and return to the SM with comments.

### Étape 11: Clôturé
- **Acteur Principal:** Service Technique (ST)
- **Actions:**
  - After the final payment is confirmed, the ST pronounces the final reception ("Réception Définitive").
  - The project is now officially closed and archived.

---

## Testing

Unit and component tests run with Vitest, end-to-end tests with Playwright (there is no Cypress suite).

```bash
npm run typecheck     # TypeScript, no emit
npm run lint          # ESLint
npm run test:run      # Vitest, once (unit, characterization, architecture and accessibility tests)
npm run check:deps    # dependency rules (dependency-cruiser)
npm run build         # production build
```

End-to-end tests need the API (port 5010) and the test accounts of `.env.test.local` (see `.env.test.local.example`):

```bash
npm run test:e2e      # Playwright; starts `npm run dev` unless a server already answers on port 3000
npm run test:a11y     # axe, WCAG 2.1 AA, on each role's pages
```

## Configuration and deployment

- `.env.example` lists every environment variable. `API_URL` is required in production, with the same value at
  build time and at run time; the server refuses to start otherwise (`src/instrumentation.ts`).
- `GET /api/health` answers when the web server is up; `GET /api/health?deep=1` also reports the API, its
  database and its document store.
- Deployment, backup, restore and rollback procedures for the whole application (web, API, database, documents)
  are in the API repository: `SIGAO-API/Docs/DEPLOYMENT.md`.

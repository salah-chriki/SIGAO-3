# Tenders Manager - Technical Specification

This document provides a comprehensive technical overview of the Tenders Manager application, detailing its architecture, components, data models, and workflows.

---

## 1. Pages & Screens

The application is structured using the Next.js App Router.

-   **`/` (Login Page)**: A Server Component that fetches the initial list of users and passes it to a client-side login form. Allows users to select a profile to simulate authentication.
-   **`/dashboard`**: The main landing page after login. A Server Component that reads the user's authentication cookie, determines their role, and renders the appropriate role-specific dashboard.
-   **`/dashboard/admin`**: The central dashboard for the Admin role.
-   **`/dashboard/admin/users`**: A screen for Admins to create, view, edit, and delete user accounts. The page is a Server Component fetching the user list, while the user management table and dialogs are a Client Component.
-   **`/dashboard/admin/daos`**: A supervision screen for Admins to view and filter all DAOs in the system. The page is a Server Component fetching all DAOs and related data, while the filtering UI and table are a Client Component.
-   **`/dashboard/admin/overview`**: A process overview screen showing a Kanban-like table of all projects across all stages and directions.
-   **`/dashboard/admin/reports`**: A reporting page with charts and analytics on project distribution and milestone delays.
-   **`/projects-cadres`**: A page for managing "Projets Cadres" (Framework Projects). The page is a Server Component, and the interactive table/dialogs are a Client Component.
-   **`/projects-cadres/[id]`**: Displays the detailed information for a specific Project Cadre and lists all associated DAOs.
-   **`/dao/new`**: A form for ST (Service Technique) users to create a new DAO. This is a Client Component due to its complex form state.
-   **`/dao/[id]`**: The core detail page for a single DAO. This is a Server Component that fetches the project data and renders the appropriate role-specific Client Component view based on the current user's role.
-   **`/daos`**: A list page displaying all DAOs associated with the current user's direction.
-   **`/tenders`**: A public-facing page (simulated) that would list all currently open tenders for external providers (`Prestataires`).

---

## 2. Navigation

-   **Primary Navigation**: The main header (`src/components/layout/header.tsx`) is a Client Component that contains navigation links. The links displayed are conditional based on the user's role, read from a client-side Zustand store.
-   **Authentication Flow**: Users start at the Login page (`/`). Upon selecting a user profile and clicking "Se connecter," a Server Action is called to set an authentication cookie. The user is then redirected to `/dashboard`.
-   **Role-Based Rendering**: Server Components on pages like `/dashboard` and `/dao/[id]` read the authentication cookie to fetch the current user's data, enabling them to render the correct UI or redirect as needed.
-   **List-to-Detail**: Users navigate from list pages (like `/daos` or `/projects-cadres`) to detail pages (`/dao/[id]`) using Next.js `<Link>` components, typically on table rows or cards.
-   **User Switching**: The `RoleSwitcher` component in the header calls a Server Action to update the authentication cookie, then triggers a page refresh to reload the application with the new user's context.

---

## 3. User Roles & Permissions

User roles determine what a user can see and do within the application.

-   **Admin**: God-mode. Full access to all data and functionality. Manages users, projects cadres, and can view any DAO at any stage. Accesses system-wide reports and overviews.
-   **ST (Service Technique)**: The initiator. Creates, drafts, and edits DAOs. Submits them for validation. Signs contracts technically. Manages the reception process and certifies invoices.
-   **SM (Service Marché)**: The central coordinator.
    -   Validates DAOs and sends them to the CE.
    -   Publishes tenders.
    -   Manually adds bids from providers.
    -   Awards contracts.
    -   Manages the entire contract signature and approval workflow.
    -   Issues service orders to start execution.
    -   Can issue stop/resume orders and formal warnings during execution.
    -   Prepares and submits payment files.
-   **CE (Commission d'Évaluation)**: Reviews and validates the technical and administrative aspects of a DAO before publication. Can approve or return for revisions.
-   **SB (Service Budget)**: Approves the budget for an awarded contract.
-   **SOR (Service Ordonnateur)**: Reviews and validates the payment file submitted by the SM.
-   **TP (Trésorier Payeur)**: Performs the final check and executes the payment.
-   **Prestataire**: An external user. Can view open tenders and the status of their submitted bids and awarded contracts.

---

## 4. Data Models

Data is managed via a backend API running on `localhost:5010/api`. The collections are: `users`, `projects`, `projectMasters`, `notifications`, `directions`, `divisions`.

**`User`**
-   `id`: string (PK)
-   `fullName`: string
-   `email`: string
-   `role`: UserRole
-   `directionId?`: string (FK to Direction)
-   `divisionId?`: string (FK to Division)
-   `isActive`: boolean
-   `createdAt`: string | Date
-   `updatedAt`: string | Date

**`Direction`**
-   `id`: string (PK)
-   `name`: string
-   `abbreviation`: string

**`Division`**
-   `id`: string (PK)
-   `name`: string
-   `abbreviation`: string
-   `directionId`: string (FK to Direction, Many-to-One)

**`ProjectMaster` (Projet Cadre)**
-   `id`: string (PK)
-   `identifier`: string
-   `title`: string
-   `description`: string
-   `directionId`: string (FK to Direction)
-   `divisionId`: string (FK to Division)
-   `priority`: 'Faible' | 'Moyenne' | 'Élevée'
-   `startDate`: Date
-   `createdAt`: Date
-   `updatedAt`: Date

**`Project` (DAO)** (One Project has one DAO, one Contract, one Execution, etc.)
-   `id`: string (PK)
-   `projectMasterId?`: string (FK to ProjectMaster, Many-to-One)
-   `name`: string
-   `initiatorId`: string (FK to User)
-   `stage`: ProjectStage
-   `dao`: object (DAO details)
-   `bids?`: Bid[] (One-to-Many)
-   `awardedBidId?`: string
-   `contract?`: Contract (One-to-One)
-   `execution?`: Execution (One-to-One)
-   `payment?`: Payment (One-to-One)
-   `history`: HistoryEvent[] (One-to-Many)

**`Notification`**
-   `id`: string (PK)
-   `userId`: string (FK to User, Many-to-One)
-   `projectId`: string (FK to Project)
-   `message`: string
-   `isRead`: boolean
-   `createdAt`: Date | string

---

## 5. UI Components

The application uses **ShadCN UI** components, styled with **Tailwind CSS**.

-   **Shared Components**: `Header`, `ProjectCard`, `LifecycleTracker`, `DocumentUploader`, `DaoDocumentList`, `HistoryLog`.
-   **Core UI Elements**:
    -   `Card`: Used extensively for layout and grouping information.
    -   `Button`: For all actions. Uses variants (`default`, `destructive`, `outline`, `ghost`, `link`) for different semantics.
    -   `Table`: To display lists of users, projects, documents, etc.
    -   `Dialog` & `AlertDialog`: For forms (e.g., creating a user) and confirmation modals.
    -   `Select`, `Input`, `Textarea`, `Checkbox`, `RadioGroup`: Standard form elements.
    -   `Badge`: To display status, roles, and priority.
    -   `Tabs`: To organize content on complex pages like the DAO detail view.
    -   `Popover`: Used for the calendar date picker and notification pop-up.
-   **Conditional Visibility**:
    -   Navigation links in the `Header` change based on user role.
    -   Action buttons on the DAO detail page are enabled/disabled based on the project's `stage` and the user's `role`.
    -   Admin-only pages and components are not rendered for other roles.

---

## 6. Workflows & Logic

-   **Authentication (Simulated)**: The `LoginForm` calls a Server Action to set an authentication cookie (`userId`). On subsequent navigations, Server Components use a helper (`lib/auth.ts`) to read this cookie and fetch the current user's data. A client-side Zustand store is used to keep the UI in sync without requiring a hard refresh on every role change.
-   **Data Management**:
    -   **Server-Side Fetching**: Pages are, by default, Server Components. They fetch data directly from the API using server-side functions in `src/lib/data.ts`. This data is then passed as props to Client Components.
    -   **Client-Side Interactivity**: Components that require state, hooks, or event listeners (e.g., tables with filters, forms, dialogs) are marked with the `'use client'` directive.
    -   **Data Mutations**: Client Components call `async` Server Actions defined in `src/lib/actions.ts` to create, update, or delete data. These actions modify the data on the backend and then use Next.js's `revalidatePath` function to trigger a re-fetch and re-render of the affected pages, ensuring the UI stays in sync.
-   **Core DAO Workflow**: This is the application's central logic, distributed across the role-specific view components (`/src/app/dao/[id]/components/*.tsx`).
    -   **Trigger**: A user clicks an action button (e.g., "Submit for Validation") in a Client Component.
    -   **Handler**: The `onClick` handler calls a Server Action, passing the necessary project data.
    -   **Server Action**: The action on the server updates the project state in `db.json`.
    -   **Revalidation**: The action calls `revalidatePath` for the relevant page (e.g., `/dao/[id]`).
    -   **UI Update**: Next.js automatically re-renders the page on the server with the new data and sends the updated view to the client.

---

## 7. External APIs & Integrations

-   **Genkit (Google AI)**: Powers the "Generate Contract" feature. The implementation is self-contained within `src/ai/`.
-   **Backend API**: REST API running on `localhost:5010/api` for data management.

---

## 8. Styling

-   **Framework**: Tailwind CSS is used for all styling.
-   **Component Library**: ShadCN UI provides the base components.
-   **Theming**: A custom theme is defined in `src/app/globals.css` using HSL CSS variables for colors (`--primary`, `--accent`, etc.), allowing for easy customization and dark mode support.
-   **Fonts**: `Inter` is used for both body text and headlines, configured via Google Fonts in `src/app/layout.tsx` and `tailwind.config.ts`.
-   **Layout**: The primary layout consists of a fixed `Header` and a `main` content area with padding, ensuring consistency across pages. Responsive design is handled with Tailwind's breakpoint variants (`md:`, `lg:`).

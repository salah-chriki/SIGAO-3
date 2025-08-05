
# Tenders Manager - Architecture Document

This document provides a technical overview of the Tenders Manager application, detailing its architecture, technology stack, and key design patterns.

---

## 1. Technology Stack

The application is built on a modern, robust, and scalable technology stack, prioritizing developer experience and performance.

-   **Frontend Framework**: [Next.js](https://nextjs.org/) (v15) with the App Router.
-   **UI Library**: [React](https://react.dev/) (v18).
-   **Language**: [TypeScript](https://www.typescriptlang.org/).
-   **Styling**: [Tailwind CSS](https://tailwindcss.com/) for utility-first styling.
-   **Component Library**: [ShadCN UI](https://ui.shadcn.com/) for pre-built, accessible, and themeable components.
-   **State Management**: [Zustand](https://github.com/pmndrs/zustand) for simple, fast, and scalable global state management.
-   **AI Integration**: [Genkit (Google AI)](https://firebase.google.com/docs/genkit) for generative AI features, such as contract generation.
-   **Backend API**: REST API running on `localhost:5010/api` for data management and persistence.
-   **Deployment**: [Firebase App Hosting](https://firebase.google.com/docs/hosting) for a fully managed, serverless deployment environment.

---

## 2. Project Structure

The project follows a standard Next.js App Router structure, organized by feature and function.

```
.
├── src/
│   ├── app/                      # Next.js App Router: Pages and Layouts
│   │   ├── dashboard/            # Role-based dashboards
│   │   ├── dao/                  # DAO creation and detail views
│   │   └── ...                   # Other routes
│   │
│   ├── components/               # Reusable React components
│   │   ├── admin/                # Components specific to the Admin role
│   │   ├── auth/                 # Authentication components (Login)
│   │   ├── dashboards/           # High-level dashboard components per role
│   │   ├── layout/               # Main layout components (Header)
│   │   ├── shared/               # Components used across multiple features
│   │   └── ui/                   # Core ShadCN UI components
│   │
│   ├── stores/                   # Zustand global state management stores
│   │   ├── project-store.ts      # Manages DAO projects
│   │   ├── user-store.ts         # Manages user data and authentication
│   │   └── ...                   # Other stores (notifications, etc.)
│   │
│   ├── lib/                      # Core logic, types, and utilities
│   │   ├── types.ts              # Global TypeScript type definitions
│   │   ├── organization.ts       # Static organizational data (structures, stages)
│   │   └── utils.ts              # Utility functions (e.g., cn for classnames)
│   │
│   ├── ai/                       # Genkit AI integration
│   │   ├── genkit.ts             # Genkit configuration and initialization
│   │   └── flows/                # AI-powered flows (e.g., generate-contract.ts)
│   │
│   └── hooks/                    # Custom React hooks
│
├── public/                       # Static assets (images, fonts)
│

├── next.config.ts                # Next.js configuration
├── tailwind.config.ts            # Tailwind CSS configuration
└── package.json                  # Project dependencies and scripts
```

---

## 3. Data Flow and State Management

The application follows a real-world client-server architecture using a backend API and Zustand.

1.  **Backend API**: REST API running on `http://localhost:5010/api` providing endpoints for data management.

2.  **State Stores (Zustand)**:
    -   The application's state is centralized in Zustand stores (`/src/stores`).
    -   Each store (e.g., `useProjectStore`, `useUserStore`) is responsible for a specific slice of the application's data.
    -   Stores contain methods to fetch data from the mock API and update the state (e.g., `fetchProjects`, `updateProject`).

3.  **Client-Side Rendering**:
    -   When the application loads, the root `StoreProvider` component triggers the initial data fetch from the API into the Zustand stores.
    -   React components are client-side rendered (`'use client';`) and subscribe to the relevant Zustand stores.
    -   When data in a store changes (e.g., after a user action), all subscribed components automatically re-render with the new data, ensuring the UI is always up-to-date.

4.  **User Actions**:
    -   When a user performs an action (e.g., submitting a form, clicking a button), the component calls a method in the corresponding Zustand store.
    -   The store method first sends an update request (POST, PUT, PATCH, DELETE) to the backend API to persist the change.
    -   Upon a successful API response, the store updates its internal state, triggering a re-render of any components using that data.

This pattern decouples the UI from the data fetching logic, making the application easier to manage and test.

---

## 4. Routing and Authentication

-   **Routing**: The application uses the **Next.js App Router** for its file-based routing system. Dynamic routes like `/dao/[id]` are used to display details for specific items.

-   **Authentication (Simulated)**:
    -   The login page (`/`) allows the user to select a role from a dropdown.
    -   Upon "login," the selected user object is stored in the `useUserStore` and persisted to local storage.
    -   Subsequent page loads and components read the `currentUser` from this store to determine the user's role and permissions, dynamically rendering the appropriate dashboard and UI elements.

This provides a realistic simulation of a role-based access control (RBAC) system without requiring a full authentication backend.

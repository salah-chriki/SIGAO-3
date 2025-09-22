'use client';

import { useAuthStore } from "@/stores/auth-store";

export default function LogoutPage() {
  const { logoutAction } = useAuthStore();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4">
      <div className="w-full max-w-md rounded-lg border bg-card p-6 shadow-lg">
        <h1 className="text-2xl font-bold text-center mb-4">Déconnexion</h1>
        <p className="text-center mb-6">Vous allez être déconnecté et redirigé vers la page de connexion.</p>
        <form action={logoutAction} className="flex justify-center">
          <button
            type="submit"
            className="rounded-md bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90"
          >
            Se déconnecter maintenant
          </button>
        </form>
      </div>
    </div>
  );
}

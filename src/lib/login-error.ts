import { categorizeError } from '@/lib/error-handling';

/**
 * What to tell someone whose sign-in failed. The API answers in English and the generic error rules turned a wrong
 * password into « Les informations fournies ne sont pas valides », which doesn't say what to check.
 */
export function loginErrorMessage(error: unknown): string {
  const status = (error as { status?: number } | null)?.status;
  const text = error instanceof Error ? error.message.toLowerCase() : '';

  if (status === 429) return 'Trop de tentatives de connexion. Patientez une minute, puis réessayez.';
  if (text.includes('locked')) {
    return 'Ce compte est temporairement verrouillé après plusieurs tentatives infructueuses. Réessayez plus tard ou contactez votre administrateur.';
  }
  if (text.includes('inactive')) return 'Ce compte est désactivé. Contactez votre administrateur.';
  if (status === 400 || status === 401) {
    return 'Adresse email ou mot de passe incorrect. Vérifiez votre saisie (majuscules, espaces) et réessayez.';
  }
  // The sign-in service did not answer as expected (route missing or not deployed): not the user’s mistake
  if (status === 404 || status === 502 || status === 503 || status === 504) {
    return 'Le serveur est injoignable pour le moment. Réessayez dans quelques instants.';
  }
  if (status !== undefined && status >= 500) return 'Une erreur est survenue sur le serveur. Réessayez dans quelques instants.';
  // No status: the request never got an answer (network), or an unexpected failure
  return categorizeError(error).userMessage;
}

import type { ApiResult } from '@/lib/api';

/**
 * A write the API refused, with a French message the user can act on. Thrown on the client by `unwrap`, so it
 * keeps its message and status (an error thrown inside the Server Action would lose both in production).
 */
export class ApiError extends Error {
  readonly status: number;
  readonly serverMessage: string;
  constructor(status: number, serverMessage: string) {
    super(apiErrorMessage(status, serverMessage));
    this.name = 'ApiError';
    this.status = status;
    this.serverMessage = serverMessage;
  }
}

/** The data of a successful write, or an ApiError for a refused one. */
export function unwrap<T>(result: ApiResult<T>): T {
  if (result.ok) return result.data;
  throw new ApiError(result.status, result.serverMessage);
}

// The API's English validation messages (DTO attributes and services), in French
const KNOWN_MESSAGES: [RegExp, string][] = [
  [/user with this email already exists/i, 'Un utilisateur utilise déjà cette adresse email.'],
  [/password must be at least (\d+)/i, 'Le mot de passe doit contenir au moins $1 caractères.'],
  [/invalid email format|email.*not a valid/i, 'L’adresse email n’est pas valide.'],
  [/email is required/i, 'L’adresse email est obligatoire.'],
  [/full name must be at least (\d+)/i, 'Le nom complet doit contenir au moins $1 caractères.'],
  [/full name is required/i, 'Le nom complet est obligatoire.'],
  [/role is required|invalid role/i, 'Le rôle choisi n’est pas valide.'],
  [/(project|dao)? ?title.*(required|cannot be empty)/i, 'Le titre est obligatoire.'],
  [/title cannot exceed (\d+)/i, 'Le titre ne peut pas dépasser $1 caractères.'],
  [/project master id is required/i, 'Sélectionnez le projet associé.'],
  [/project master '.*' does not exist/i, 'Le projet associé n’existe plus. Choisissez-en un autre.'],
  [/division is required/i, 'La division est obligatoire.'],
  [/project with this identifier already exists/i, 'Un projet porte déjà cet identifiant. Réessayez.'],
  [/at least one lot/i, 'Le DAO doit comporter au moins un lot.'],
  [/reference.*already (used|exists)|already used.*reference/i, 'Cette référence est déjà utilisée.'],
  [/(direction|division) with this abbreviation already exists/i, 'Cette abréviation est déjà utilisée.'],
  [/(direction|division) name is required/i, 'Le nom est obligatoire.'],
];

// Already written in French by the API (workflow rules, dates): shown as they are
const looksFrench = (text: string) =>
  /[àâçéèêëîïôûùüÿœ’]/i.test(text) || /^(le|la|les|l'|un|une|ce|cette|vous|impossible|aucun)\b/i.test(text);

/** A French message for a refused write: the server's reason when it is one the user can act on, else by status. */
export function apiErrorMessage(status: number, serverMessage = ''): string {
  const reason = serverMessage.trim();
  for (const [pattern, french] of KNOWN_MESSAGES) {
    const match = pattern.exec(reason);
    if (match) return french.replace('$1', match[1] ?? '');
  }
  if (reason && looksFrench(reason) && reason.length <= 400 && status >= 400 && status < 500) return reason;

  switch (status) {
    case 0:
      return 'Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez : vos saisies sont conservées.';
    case 400:
    case 422:
      return 'Le serveur a refusé les informations envoyées. Vérifiez les champs puis réessayez.';
    case 401:
      return 'Votre session a expiré. Reconnectez-vous pour continuer : vos saisies sont conservées sur cet appareil.';
    case 403:
      return 'Vous n’avez pas les droits nécessaires pour cette opération.';
    case 404:
      return 'L’élément n’existe plus : il a peut-être été supprimé entre-temps. Rechargez la page.';
    case 409:
      return 'Cette opération entre en conflit avec des données existantes (doublon ou modification simultanée).';
    case 413:
      return 'Les fichiers envoyés sont trop volumineux.';
    default:
      return status >= 500
        ? 'Le serveur a rencontré une erreur. Réessayez dans quelques instants : vos saisies sont conservées.'
        : 'L’enregistrement a échoué. Réessayez.';
  }
}

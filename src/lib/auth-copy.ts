// The titles of the sign-in and password screens, shared by each page and its loading skeleton (which draws them for
// real, so the page replaces the skeleton without anything moving).

export const AUTH_TITLES = {
  login: {
    title: 'Connexion',
    description: 'Connectez-vous avec votre adresse email professionnelle.',
  },
  forgot: {
    title: 'Mot de passe oublié',
    description: 'Saisissez l’adresse email de votre compte : nous vous enverrons un lien pour choisir un nouveau mot de passe.',
  },
  reset: {
    title: 'Choisir un nouveau mot de passe',
    description: 'Ce mot de passe remplacera l’ancien. Vous vous connecterez ensuite avec lui.',
  },
  change: {
    title: 'Changer le mot de passe',
    description: 'Saisissez votre mot de passe actuel, puis le nouveau.',
  },
} as const;

/** Why the user is on the sign-in page (/login?reason=…), and what the banner above the form says */
export const LOGIN_REASONS = {
  expired: {
    title: 'Votre session a expiré',
    body: 'Pour votre sécurité, vous avez été déconnecté. Reconnectez-vous pour continuer.',
    tone: 'warning',
  },
  renew: { title: 'Reconnexion', body: 'Reconnectez-vous pour continuer.', tone: 'info' },
  'password-changed': {
    title: 'Mot de passe mis à jour',
    body: 'Connectez-vous avec votre nouveau mot de passe.',
    tone: 'success',
  },
  'signed-out': { title: 'Vous êtes déconnecté', body: 'À bientôt sur SIGAO.', tone: 'info' },
} as const;

export type LoginReason = keyof typeof LOGIN_REASONS;

export function isLoginReason(value: string | null | undefined): value is LoginReason {
  return !!value && Object.prototype.hasOwnProperty.call(LOGIN_REASONS, value);
}

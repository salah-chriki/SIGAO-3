/**
 * The password rules, as the API checks them (SIGAO-API Services/PasswordService.cs ValidatePasswordComplexity,
 * appsettings Authentication:PasswordComplexity): 8 characters, an upper-case and a lower-case letter, a digit and a
 * character that is neither a letter nor a digit. Change both together.
 *
 * The tests follow .NET's char.IsUpper / IsLower / IsDigit / IsLetterOrDigit, so an accented capital (« É ») counts
 * as upper case and a space counts as a special character, exactly as on the server.
 */
export const PASSWORD_MIN_LENGTH = 8;

export interface PasswordRule {
  id: 'length' | 'uppercase' | 'lowercase' | 'digit' | 'special';
  /** As listed under the field */
  label: string;
  /** As joined in the error message: « au moins une majuscule, un chiffre… » */
  short: string;
  test: (password: string) => boolean;
}

export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: 'length',
    label: `Au moins ${PASSWORD_MIN_LENGTH} caractères`,
    short: `${PASSWORD_MIN_LENGTH} caractères`,
    test: p => p.length >= PASSWORD_MIN_LENGTH,
  },
  { id: 'uppercase', label: 'Une lettre majuscule', short: 'une majuscule', test: p => /\p{Lu}/u.test(p) },
  { id: 'lowercase', label: 'Une lettre minuscule', short: 'une minuscule', test: p => /\p{Ll}/u.test(p) },
  { id: 'digit', label: 'Un chiffre', short: 'un chiffre', test: p => /\p{Nd}/u.test(p) },
  {
    id: 'special',
    label: 'Un caractère spécial (par exemple ! ? @ # -)',
    short: 'un caractère spécial',
    test: p => /[^\p{L}\p{Nd}]/u.test(p),
  },
];

/** The rules the password doesn't meet yet, in display order */
export function unmetPasswordRules(password: string): PasswordRule[] {
  return PASSWORD_RULES.filter(rule => !rule.test(password));
}

function joinFrench(parts: string[]): string {
  return parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} et ${parts[parts.length - 1]}`;
}

/**
 * Error for a new password and its confirmation, or an empty object. Same wording in every password form, and it
 * names what is missing, so the user never meets a refusal from the server after the form said nothing.
 */
export function newPasswordErrors(password: string, confirmation: string) {
  const errors: { password?: string; confirmation?: string } = {};
  if (!password) errors.password = 'Saisissez un mot de passe.';
  else if (password.length < PASSWORD_MIN_LENGTH)
    errors.password = `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères.`;
  else {
    const missing = unmetPasswordRules(password).map(rule => rule.short);
    if (missing.length) errors.password = `Le mot de passe doit contenir ${joinFrench(missing)}.`;
  }
  if (!confirmation) errors.confirmation = 'Confirmez le mot de passe.';
  else if (password && confirmation !== password) errors.confirmation = 'Les deux mots de passe ne correspondent pas.';
  return errors;
}

/** The hint under a new-password field */
export const NEW_PASSWORD_HINT = `Au moins ${PASSWORD_MIN_LENGTH} caractères, avec une majuscule, une minuscule, un chiffre et un caractère spécial.`;

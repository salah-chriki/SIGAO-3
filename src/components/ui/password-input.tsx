'use client';

import * as React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export type PasswordInputProps = Omit<React.ComponentProps<'input'>, 'type'> & {
  /** `current-password` to sign in, `new-password` to choose one (password managers fill or generate). */
  autoComplete: 'current-password' | 'new-password';
};

/**
 * A password field with its show/hide button, the same in every form. The button says what it will do
 * ("Afficher le mot de passe"), reports its state (aria-pressed) and is disabled with the field.
 */
export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, disabled, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false);
    return (
      <div className="relative">
        <Input
          ref={ref}
          type={visible ? 'text' : 'password'}
          spellCheck={false}
          autoCapitalize="none"
          disabled={disabled}
          className={cn('pr-11', className)}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible(v => !v)}
          disabled={disabled}
          aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-not-allowed"
        >
          {visible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
        </button>
      </div>
    );
  }
);
PasswordInput.displayName = 'PasswordInput';

/** The server's rule (CreateUserRequest, ChangePasswordRequest…: MinLength 8), checked before sending. */
export const PASSWORD_MIN_LENGTH = 8;

/** Error for a new password and its confirmation, or undefined. Same wording in every password form. */
export function newPasswordErrors(password: string, confirmation: string) {
  const errors: { password?: string; confirmation?: string } = {};
  if (!password) errors.password = 'Saisissez un mot de passe.';
  else if (password.length < PASSWORD_MIN_LENGTH)
    errors.password = `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères.`;
  if (!confirmation) errors.confirmation = 'Confirmez le mot de passe.';
  else if (password && confirmation !== password) errors.confirmation = 'Les deux mots de passe ne correspondent pas.';
  return errors;
}

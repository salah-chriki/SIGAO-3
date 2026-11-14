'use client';

import * as React from 'react';
import { ArrowBigUp, Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export type PasswordInputProps = Omit<React.ComponentProps<'input'>, 'type'> & {
  /** `current-password` to sign in, `new-password` to choose one (password managers fill or generate). */
  autoComplete: 'current-password' | 'new-password';
};

/**
 * A password field with its show/hide button, the same in every form. The button says what it will do
 * ("Afficher le mot de passe"), reports its state (aria-pressed) and is disabled with the field.
 *
 * While the field has focus and Caps Lock is on, a warning shows under it: a password typed in capitals is the
 * most common reason a correct password is refused, and the characters are hidden so the user can't see it.
 */
export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, disabled, onKeyDown, onKeyUp, onBlur, id, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false);
    const [capsLock, setCapsLock] = React.useState(false);
    const readCapsLock = (e: React.KeyboardEvent<HTMLInputElement>) =>
      // getModifierState is missing on some synthetic events (tests, a few virtual keyboards)
      setCapsLock(typeof e.getModifierState === 'function' && e.getModifierState('CapsLock'));
    const warningId = id ? `${id}-capslock` : undefined;

    return (
      <div>
        <div className="relative">
          <Input
            ref={ref}
            id={id}
            type={visible ? 'text' : 'password'}
            spellCheck={false}
            autoCapitalize="none"
            autoCorrect="off"
            disabled={disabled}
            className={cn('pr-11', className)}
            onKeyDown={e => {
              readCapsLock(e);
              onKeyDown?.(e);
            }}
            onKeyUp={e => {
              readCapsLock(e);
              onKeyUp?.(e);
            }}
            onBlur={e => {
              setCapsLock(false);
              onBlur?.(e);
            }}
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
        {/* Always in the DOM, so the polite live region announces the warning when it appears */}
        <p id={warningId} aria-live="polite" className="text-sm text-warning-text">
          {capsLock && (
            <span className="mt-1.5 flex items-center gap-1.5">
              <ArrowBigUp className="size-4 shrink-0" aria-hidden="true" />
              Verrouillage des majuscules activé
            </span>
          )}
        </p>
      </div>
    );
  }
);
PasswordInput.displayName = 'PasswordInput';

// The rules live in lib/password-rules (mirror of the API's); re-exported here, where the forms already import them
export { PASSWORD_MIN_LENGTH, newPasswordErrors, NEW_PASSWORD_HINT } from '@/lib/password-rules';

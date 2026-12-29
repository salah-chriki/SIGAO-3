'use client';

import { Check, Circle } from 'lucide-react';
import { PASSWORD_RULES } from '@/lib/password-rules';
import { cn } from '@/lib/utils';

interface PasswordRequirementsProps {
  password: string;
  id?: string;
  className?: string;
}

/**
 * The API's password rules, ticked as the user types. Every rule listed is enforced, by the form before sending
 * and by the server (lib/password-rules): the former strength meter showed five rules while the form checked only
 * the length, so a « Moyen » password was sent and refused by the server.
 *
 * Each item says in words whether it is met (screen readers hear « respectée » / « à respecter »); nothing is
 * announced while typing, the submit error names what is missing.
 */
export function PasswordRequirements({ password, id, className }: PasswordRequirementsProps) {
  const met = PASSWORD_RULES.filter(rule => rule.test(password)).length;

  return (
    <div id={id} className={cn('rounded-md border bg-muted-subtle p-3', className)}>
      <p className="flex items-center justify-between gap-2 text-sm font-medium">
        <span>Le mot de passe doit contenir</span>
        <span className="text-xs font-normal tabular-nums text-muted-foreground">
          {met}/{PASSWORD_RULES.length}
          <span className="sr-only"> règles respectées</span>
        </span>
      </p>
      <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2 sm:[&>li:last-child]:col-span-2">
        {PASSWORD_RULES.map(rule => {
          const ok = rule.test(password);
          return (
            <li key={rule.id} className={cn('flex items-center gap-2', ok ? 'text-success' : 'text-muted-foreground')}>
              {ok ? (
                <Check className="size-4 shrink-0" aria-hidden="true" />
              ) : (
                <Circle className="size-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {rule.label}
                <span className="sr-only">{ok ? ' : respectée' : ' : à respecter'}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

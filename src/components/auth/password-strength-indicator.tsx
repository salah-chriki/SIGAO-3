'use client';

import { Check, X } from 'lucide-react';

interface PasswordRequirement {
  id: string;
  text: string;
  valid: boolean;
}

interface PasswordStrengthIndicatorProps {
  password: string;
}

export function PasswordStrengthIndicator({ password }: PasswordStrengthIndicatorProps) {
  const requirements: PasswordRequirement[] = [
    {
      id: 'length',
      text: 'Au moins 8 caractères',
      valid: password.length >= 8,
    },
    {
      id: 'uppercase',
      text: 'Au moins une lettre majuscule',
      valid: /[A-Z]/.test(password),
    },
    {
      id: 'lowercase',
      text: 'Au moins une lettre minuscule',
      valid: /[a-z]/.test(password),
    },
    {
      id: 'number',
      text: 'Au moins un chiffre',
      valid: /\d/.test(password),
    },
    {
      id: 'special',
      text: 'Au moins un caractère spécial (!@#$%^&* etc.)',
      valid: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password),
    },
  ];

  const validRequirements = requirements.filter(req => req.valid).length;
  const strength = Math.floor((validRequirements / requirements.length) * 100);

  let strengthText = '';
  let strengthColor = '';
  let strengthTextColor = '';

  if (strength === 0) {
    strengthText = '';
    strengthColor = '';
  } else if (strength < 40) {
    strengthText = 'Faible';
    strengthColor = 'bg-destructive';
    strengthTextColor = 'text-destructive';
  } else if (strength < 80) {
    strengthText = 'Moyen';
    strengthColor = 'bg-warning';
    strengthTextColor = 'text-warning-text';
  } else {
    strengthText = 'Fort';
    strengthColor = 'bg-success';
    strengthTextColor = 'text-success';
  }

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Force du mot de passe</span>
          {strengthText && (
            <span
              className={`font-medium ${strengthTextColor}`}
            >
              {strengthText}
            </span>
          )}
        </div>
        <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
          <div className={`h-full ${strengthColor} transition-all duration-300`} style={{ width: `${strength}%` }} />
        </div>
      </div>

      <div className="space-y-1">
        {requirements.map(req => (
          <div key={req.id} className="flex items-center text-sm">
            {req.valid ? (
              <Check className="h-4 w-4 text-success mr-2" />
            ) : (
              <X className="h-4 w-4 text-muted-foreground mr-2" />
            )}
            <span className={req.valid ? 'text-success' : 'text-muted-foreground'}>{req.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

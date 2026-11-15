'use client';

import { FormField, FormFieldset } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { checkboxBase } from '@/components/ui/field-styles';
import { questionFieldId, type Question } from '@/lib/consultation-rules';
import { cn } from '@/lib/utils';

/**
 * One question of the consultation, drawn from its definition: radios, checkboxes, a line, a text area or a whole
 * number. Choices are native inputs in a fieldset (announced with their question, keyboard-friendly).
 */
export function QuestionField({
  question,
  values,
  onChange,
  error,
}: {
  question: Question;
  values: string[] | undefined;
  onChange: (values: string[]) => void;
  error?: string;
}) {
  const id = questionFieldId(question.key);
  const current = values ?? [];

  if (question.type === 'single' || question.type === 'multi') {
    const multi = question.type === 'multi';
    const toggle = (value: string, checked: boolean) => {
      if (!multi) return onChange([value]);
      if (!checked) return onChange(current.filter(v => v !== value));
      // « Je ne sais pas » excludes the other choices, and the other way round
      if (value === question.exclusiveOption) return onChange([value]);
      return onChange([...current.filter(v => v !== question.exclusiveOption), value]);
    };
    // Scales (1–4) sit on one line from sm; longer choices stack
    const inline = (question.options ?? []).every(o => o.label.length <= 16);
    return (
      <FormFieldset
        id={id}
        legend={question.label}
        hint={[question.hint, multi ? 'Plusieurs réponses possibles.' : null].filter(Boolean).join(' ') || undefined}
        error={error}
        required={question.required}
      >
        <div className={cn('grid gap-2', inline && 'sm:flex sm:flex-wrap sm:gap-x-6')}>
          {(question.options ?? []).map(option => {
            const optionId = `${id}-${option.value}`;
            return (
              <label
                key={option.value}
                htmlFor={optionId}
                className="flex min-h-8 cursor-pointer items-center gap-3 text-sm"
              >
                <input
                  id={optionId}
                  type={multi ? 'checkbox' : 'radio'}
                  name={id}
                  value={option.value}
                  checked={current.includes(option.value)}
                  onChange={e => toggle(option.value, e.target.checked)}
                  aria-invalid={!!error || undefined}
                  className={checkboxBase}
                />
                {option.label}
              </label>
            );
          })}
        </div>
      </FormFieldset>
    );
  }

  const value = current[0] ?? '';
  const set = (text: string) => onChange(text === '' ? [] : [text]);

  if (question.type === 'number') {
    return (
      <FormField
        id={id}
        label={question.label}
        hint={question.hint ?? undefined}
        error={error}
        required={question.required}
      >
        <Input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          className="max-w-32"
          value={value}
          onChange={e => set(e.target.value.replace(/[^\d]/g, '').slice(0, 3))}
        />
      </FormField>
    );
  }

  const max = question.maxLength ?? undefined;
  const counter = max && value.length > max * 0.8 ? `${value.length} / ${max} caractères` : null;
  const hint = [question.hint, counter].filter(Boolean).join(' · ') || undefined;
  return (
    <FormField id={id} label={question.label} hint={hint} error={error} required={question.required}>
      {question.type === 'textarea' ? (
        <Textarea rows={4} maxLength={max} value={value} onChange={e => set(e.target.value)} />
      ) : (
        <Input type="text" maxLength={max} autoComplete="off" value={value} onChange={e => set(e.target.value)} />
      )}
    </FormField>
  );
}

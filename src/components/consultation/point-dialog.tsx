'use client';

import { useRef, useState } from 'react';
import { FileText, ImageIcon, Paperclip, X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormField, FormFieldset } from '@/components/ui/form-field';
import { checkboxBase } from '@/components/ui/field-styles';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ErrorSummary, focusErrorSummary } from '@/components/ui/error-summary';
import { fileRefusal, formatBytes, type DraftItem, type Questionnaire } from '@/lib/consultation-rules';

type Field =
  | 'theme'
  | 'title'
  | 'currentSituation'
  | 'expectedBehaviour'
  | 'stage'
  | 'impact'
  | 'impactDetail'
  | 'example'
  | 'priority'
  | 'files';
const fieldId = (field: Field) => `point-${field}`;

export function emptyPoint(step: string, theme: string): DraftItem {
  return {
    localId: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now()),
    step,
    theme,
    title: '',
    currentSituation: '',
    expectedBehaviour: '',
    stage: '',
    impact: '',
    impactDetail: '',
    example: '',
    priority: '',
    files: [],
  };
}

function pointErrors(point: DraftItem, q: Questionnaire): Partial<Record<Field, string>> {
  const l = q.limits;
  const errors: Partial<Record<Field, string>> = {};
  const text = (field: Field, value: string, label: string, max: number, required: boolean) => {
    if (!value.trim()) {
      if (required) errors[field] = `${label} : ce champ est obligatoire.`;
    } else if (value.trim().length > max) errors[field] = `${label} : ${max} caractères au maximum.`;
  };
  if (!point.theme) errors.theme = 'Thème : choisissez un thème.';
  text('title', point.title, 'Titre', l.titleLength, true);
  text('currentSituation', point.currentSituation, 'Situation actuelle', l.situationLength, true);
  text('expectedBehaviour', point.expectedBehaviour, 'Comportement attendu', l.expectedLength, true);
  if (!point.stage) errors.stage = 'Étape concernée : choisissez une étape.';
  if (!point.impact) errors.impact = 'Impact opérationnel : choisissez un impact.';
  text('impactDetail', point.impactDetail, 'Précisions sur l’impact', l.impactDetailLength, false);
  text('example', point.example, 'Exemple', l.exampleLength, false);
  if (!point.priority) errors.priority = 'Priorité : choisissez une priorité.';
  const refused = point.files.map(f => fileRefusal(f, l)).find(Boolean);
  if (refused) errors.files = refused;
  else if (point.files.length > l.maxAttachmentsPerItem)
    errors.files = `${l.maxAttachmentsPerItem} pièces jointes au plus par point.`;
  return errors;
}

/**
 * Adds or edits a reported point: what happens today, what is expected, where in the workflow, how much it costs,
 * an example and screenshots. Checked here field by field; the server checks it again when the contribution is sent.
 */
export function PointDialog({
  open,
  initial,
  questionnaire,
  stepTitle,
  onSave,
  onClose,
}: {
  open: boolean;
  initial: DraftItem | null;
  questionnaire: Questionnaire;
  stepTitle: string;
  onSave: (point: DraftItem) => void;
  onClose: () => void;
}) {
  const [point, setPoint] = useState<DraftItem | null>(initial);
  const [submitted, setSubmitted] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Start from the point given each time the dialog opens (or is given another point while open)
  const [seen, setSeen] = useState({ open, initial });
  if (seen.open !== open || seen.initial !== initial) {
    setSeen({ open, initial });
    if (open) {
      setPoint(initial);
      setSubmitted(false);
    }
  }

  if (!point) return null;
  const errors = pointErrors(point, questionnaire);
  const shown = submitted ? errors : {};
  const set = <K extends keyof DraftItem>(key: K, value: DraftItem[K]) =>
    setPoint(p => (p ? { ...p, [key]: value } : p));
  const l = questionnaire.limits;
  const isNew = !initial?.title;

  const save = () => {
    setSubmitted(true);
    if (Object.keys(errors).length > 0) {
      focusErrorSummary(summaryRef);
      return;
    }
    onSave({
      ...point,
      title: point.title.trim(),
      currentSituation: point.currentSituation.trim(),
      expectedBehaviour: point.expectedBehaviour.trim(),
      impactDetail: point.impactDetail.trim(),
      example: point.example.trim(),
    });
  };

  const summaryEntries = Object.fromEntries(Object.entries(shown).map(([k, v]) => [fieldId(k as Field), v as string]));
  const counter = (value: string, max: number) =>
    value.length > max * 0.8 ? `${value.length} / ${max} caractères` : undefined;

  return (
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isNew ? 'Ajouter un point' : 'Modifier le point'}</DialogTitle>
          <DialogDescription>
            Étape « {stepTitle} ». Décrivez un seul problème ou besoin par point. N’indiquez pas de données personnelles
            ni de données confidentielles des soumissionnaires.
          </DialogDescription>
        </DialogHeader>

        <form
          noValidate
          onSubmit={e => {
            e.preventDefault();
            save();
          }}
          className="space-y-5"
        >
          <ErrorSummary ref={summaryRef} errors={summaryEntries} />

          <div className="grid gap-5 sm:grid-cols-2">
            <FormField id={fieldId('theme')} label="Thème" error={shown.theme} required>
              {control => (
                <Select value={point.theme} onValueChange={v => set('theme', v)}>
                  <SelectTrigger {...control}>
                    <SelectValue placeholder="Choisir un thème" />
                  </SelectTrigger>
                  <SelectContent>
                    {questionnaire.themes.map(o => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </FormField>
            <FormField id={fieldId('stage')} label="Étape concernée" error={shown.stage} required>
              {control => (
                <Select value={point.stage} onValueChange={v => set('stage', v)}>
                  <SelectTrigger {...control}>
                    <SelectValue placeholder="Choisir une étape" />
                  </SelectTrigger>
                  <SelectContent>
                    {questionnaire.stages.map(o => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </FormField>
          </div>

          <FormField
            id={fieldId('title')}
            label="Titre"
            hint={
              counter(point.title, l.titleLength) ??
              'En quelques mots, par exemple : « Pas de rappel avant l’ouverture des plis ».'
            }
            error={shown.title}
            required
          >
            <Input
              maxLength={l.titleLength}
              value={point.title}
              onChange={e => set('title', e.target.value)}
              autoComplete="off"
            />
          </FormField>
          <FormField
            id={fieldId('currentSituation')}
            label="Situation actuelle"
            hint={
              counter(point.currentSituation, l.situationLength) ??
              'Ce qui se passe aujourd’hui, dans SIGAO ou hors de SIGAO.'
            }
            error={shown.currentSituation}
            required
          >
            <Textarea
              rows={3}
              maxLength={l.situationLength}
              value={point.currentSituation}
              onChange={e => set('currentSituation', e.target.value)}
            />
          </FormField>
          <FormField
            id={fieldId('expectedBehaviour')}
            label="Comportement attendu"
            hint={counter(point.expectedBehaviour, l.expectedLength) ?? 'Ce que SIGAO devrait faire ou afficher.'}
            error={shown.expectedBehaviour}
            required
          >
            <Textarea
              rows={3}
              maxLength={l.expectedLength}
              value={point.expectedBehaviour}
              onChange={e => set('expectedBehaviour', e.target.value)}
            />
          </FormField>

          <FormFieldset id={fieldId('impact')} legend="Impact opérationnel" error={shown.impact} required>
            <div className="grid gap-2 sm:grid-cols-2">
              {questionnaire.impacts.map(o => (
                <label key={o.value} className="flex min-h-8 cursor-pointer items-center gap-3 text-sm">
                  <input
                    type="radio"
                    name="point-impact"
                    className={checkboxBase}
                    checked={point.impact === o.value}
                    onChange={() => set('impact', o.value)}
                  />
                  {o.label}
                </label>
              ))}
            </div>
          </FormFieldset>
          <FormField
            id={fieldId('impactDetail')}
            label="Précisions sur l’impact"
            hint={
              counter(point.impactDetail, l.impactDetailLength) ??
              'Facultatif : temps perdu, dossiers concernés, risque…'
            }
            error={shown.impactDetail}
          >
            <Textarea
              rows={2}
              maxLength={l.impactDetailLength}
              value={point.impactDetail}
              onChange={e => set('impactDetail', e.target.value)}
            />
          </FormField>
          <FormField
            id={fieldId('example')}
            label="Exemple"
            hint={
              counter(point.example, l.exampleLength) ??
              'Facultatif : un cas réel, sans données personnelles (référence de dossier, étape, date).'
            }
            error={shown.example}
          >
            <Textarea
              rows={2}
              maxLength={l.exampleLength}
              value={point.example}
              onChange={e => set('example', e.target.value)}
            />
          </FormField>

          <FormFieldset
            id={fieldId('priority')}
            legend="Priorité"
            error={shown.priority}
            required
            hint="Bloquant : empêche de traiter un dossier. Important : à corriger avant la mise en production. Souhaitable : améliore le travail."
          >
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {questionnaire.priorities.map(o => (
                <label key={o.value} className="flex min-h-8 cursor-pointer items-center gap-3 text-sm">
                  <input
                    type="radio"
                    name="point-priority"
                    className={checkboxBase}
                    checked={point.priority === o.value}
                    onChange={() => set('priority', o.value)}
                  />
                  {o.label}
                </label>
              ))}
            </div>
          </FormFieldset>

          <FormFieldset
            id={fieldId('files')}
            legend="Captures d’écran ou documents"
            hint={`Facultatif : ${l.maxAttachmentsPerItem} fichiers au plus, PNG, JPG ou PDF, ${formatBytes(l.maxAttachmentBytes)} chacun.`}
            error={shown.files}
          >
            {point.files.length > 0 && (
              <ul className="space-y-2">
                {point.files.map((file, index) => (
                  <li
                    key={`${file.name}-${index}`}
                    className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm"
                  >
                    {file.type === 'application/pdf' ? (
                      <FileText className="size-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <ImageIcon className="size-4 shrink-0" aria-hidden="true" />
                    )}
                    <span className="min-w-0 flex-1 truncate">{file.name}</span>
                    <span className="shrink-0 text-muted-foreground">{formatBytes(file.size)}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Retirer ${file.name}`}
                      onClick={() =>
                        set(
                          'files',
                          point.files.filter((_, i) => i !== index)
                        )
                      }
                    >
                      <X aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {point.files.length < l.maxAttachmentsPerItem && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={l.attachmentExtensions.join(',')}
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={e => {
                    const added = Array.from(e.target.files ?? []);
                    set('files', [...point.files, ...added].slice(0, l.maxAttachmentsPerItem));
                    e.target.value = '';
                  }}
                />
                <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                  <Paperclip aria-hidden="true" />
                  Joindre un fichier
                </Button>
              </>
            )}
          </FormFieldset>

          <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 bg-card px-6 pb-6 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button type="submit">{isNew ? 'Ajouter ce point' : 'Enregistrer le point'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

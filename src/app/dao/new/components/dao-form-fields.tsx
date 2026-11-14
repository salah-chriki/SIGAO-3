'use client';

import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/ui/form-field';
import { DateField } from '@/components/ui/date-field';
import { isBefore, startOfDay } from 'date-fns';
import { SearchableSelect, type SearchableOption } from '@/components/ui/searchable-select';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { Nature, PassationMode, Priority } from '@/lib/types';
import { DAO_TITLE_MAX, NATURES, PASSATION_MODES, PRIORITIES, type DaoFormValues, type FormLot } from '@/lib/dao-form';
import { LotSection } from './lot-section';

interface DaoFormFieldsProps {
  values: DaoFormValues;
  setTitle: (v: string) => void;
  setDescription: (v: string) => void;
  setLots: (v: FormLot[]) => void;
  setLaunchDate: (v: Date | undefined) => void;
  setPriority: (v: Priority) => void;
  setNature: (v: Nature) => void;
  setPassationMode: (v: PassationMode) => void;
  /** Choosing a project also takes over its priority, nature, mode and launch date (the page decides). */
  onProjectMasterChange: (id: string) => void;
  projectMasterOptions: SearchableOption[];
  /** Read-only, from the chosen project. */
  directionAbbr: string;
  divisionAbbr: string;
  /** Errors keyed by field id, shown once the user has tried to save. */
  errors: Record<string, string>;
  disabled?: boolean;
}

/**
 * The DAO's fields, the same in "Créer un DAO" and in the ST's elaboration form (the two copies had drifted:
 * only one showed errors, the labels and ids differed). Field ids match the keys of getDaoFormErrors so the
 * error summary can move focus to them.
 */
export function DaoFormFields({
  values,
  setTitle,
  setDescription,
  setLots,
  setLaunchDate,
  setPriority,
  setNature,
  setPassationMode,
  onProjectMasterChange,
  projectMasterOptions,
  directionAbbr,
  divisionAbbr,
  errors,
  disabled,
}: DaoFormFieldsProps) {
  return (
    <>
      <div className="grid gap-6 md:grid-cols-2">
        <FormField id="project-title" label="Titre de l’appel d’offres" required error={errors['project-title']}>
          <Input
            placeholder="ex. : Rénovation du système IT"
            value={values.title}
            onChange={e => setTitle(e.target.value)}
            maxLength={DAO_TITLE_MAX}
            disabled={disabled}
          />
        </FormField>
        <FormField id="project-master" label="Projet associé" required error={errors['project-master']}>
          {control => (
            <SearchableSelect
              {...control}
              value={values.projectMasterId}
              onChange={onProjectMasterChange}
              options={projectMasterOptions}
              placeholder="Sélectionner un projet…"
              searchPlaceholder="Rechercher un projet…"
              disabled={disabled}
            />
          )}
        </FormField>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <FormField id="dao-direction" label="Direction" hint="Reprise du projet associé.">
          <Input value={directionAbbr} readOnly placeholder="—" />
        </FormField>
        <FormField id="dao-division" label="Division" hint="Reprise du projet associé.">
          <Input value={divisionAbbr} readOnly placeholder="—" />
        </FormField>
      </div>

      <LotSection lots={values.lots} onLotsChange={setLots} disabled={disabled} errors={errors} />

      <div className="grid gap-6 md:grid-cols-2">
        <FormField id="dao-priority" label="Priorité">
          {control => (
            <Select value={values.priority} onValueChange={v => setPriority(v as Priority)} disabled={disabled}>
              <SelectTrigger {...control}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRIORITIES.map(p => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        <FormField
          id="launch-date"
          label="Date prévue pour le lancement"
          required
          error={errors['launch-date']}
          // Not blocked (paper dossiers are recorded after the fact), but the Échéancier is computed from this date
          hint={
            !disabled && values.launchDate && isBefore(startOfDay(values.launchDate), startOfDay(new Date())) ? (
              <span className="font-medium text-warning-text">
                Date déjà passée : les jalons de l’échéancier calculés à partir d’elle seront affichés en retard.
              </span>
            ) : undefined
          }
        >
          <DateField value={values.launchDate} onChange={setLaunchDate} disabled={disabled} />
        </FormField>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <FormField id="dao-nature" label="Nature des travaux">
          {control => (
            <Select value={values.nature} onValueChange={v => setNature(v as Nature)} disabled={disabled}>
              <SelectTrigger {...control}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {NATURES.map(n => (
                  <SelectItem key={n} value={n}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        <FormField id="dao-passation" label="Mode de passation">
          {control => (
            <Select
              value={values.passationMode}
              onValueChange={v => setPassationMode(v as PassationMode)}
              disabled={disabled}
            >
              <SelectTrigger {...control}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PASSATION_MODES.map(m => (
                  <SelectItem key={m} value={m}>
                    {m === 'AO' ? 'AO – Appel d’offres' : 'BC – Bon de commande'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
      </div>

      <FormField id="description" label="Description détaillée">
        <Textarea
          placeholder="Une brève description du projet et de ses objectifs."
          value={values.description}
          onChange={e => setDescription(e.target.value)}
          disabled={disabled}
        />
      </FormField>
    </>
  );
}

'use client';

import { useEffect, useMemo, useState } from 'react';
import { Building2, Network, Pencil, Plus, Trash2 } from 'lucide-react';
import { IconTile } from '@/components/ui/icon-tile';
import { LoadingGate } from '@/components/ui/loading-gate';
import { ShowMoreButton, useShowMore } from '@/components/shared/show-more';
import { withAuth } from '@/hooks/withAuth';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import { DecisionDialog } from '@/components/ui/decision-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { useToast } from '@/hooks/use-toast';
import { mutateApi } from '@/lib/api';
import { unwrap } from '@/lib/api-error';
import { categorizeError } from '@/lib/error-handling';
import type { Direction, Division } from '@/lib/types';
import { PAGE_STACK } from '@/lib/page-frames';
import { DirectionCardsSkeleton, OrganisationPageSkeleton } from '@/components/ui/loading-skeletons';

/**
 * Directions and divisions (Admin). The API has had their CRUD since the start; nothing in the app used it, so the
 * organisation could only be changed in the database. A delete is refused by the API while dossiers, users,
 * divisions or accesses still refer to the entry (SIGAO-API Utilities/OrganisationUsage.cs); its reason is shown.
 */

type Editing = { kind: 'direction'; item?: Direction } | { kind: 'division'; item?: Division; directionId: string };

type Deleting = { kind: 'direction'; item: Direction } | { kind: 'division'; item: Division };

const MAX_ABBREVIATION = 20;

function EntityDialog({
  editing,
  directions,
  onClose,
  onSaved,
}: {
  editing: Editing | null;
  directions: Direction[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [abbreviation, setAbbreviation] = useState('');
  const [directionId, setDirectionId] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // the fields start from what is being edited
  const [filledFrom, setFilledFrom] = useState<typeof editing>(null);
  if (filledFrom !== editing) {
    setFilledFrom(editing);
    if (editing) {
      setName(editing.item?.name ?? '');
      setAbbreviation(editing.item?.abbreviation ?? '');
      setDirectionId(editing.kind === 'division' ? (editing.item?.directionId ?? editing.directionId) : '');
      setSubmitted(false);
      setServerError(null);
    }
  }

  if (!editing) return null;
  const isDirection = editing.kind === 'direction';
  const noun = isDirection ? 'direction' : 'division';

  const errors = {
    name: name.trim().length < 2 ? 'Le nom doit contenir au moins 2 caractères.' : undefined,
    abbreviation: !abbreviation.trim()
      ? 'L’abréviation est obligatoire.'
      : abbreviation.trim().length > MAX_ABBREVIATION
        ? `L’abréviation ne peut pas dépasser ${MAX_ABBREVIATION} caractères.`
        : undefined,
    directionId: !isDirection && !directionId ? 'Choisissez la direction de rattachement.' : undefined,
  };
  const shown = (e?: string) => (submitted ? e : undefined);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (errors.name || errors.abbreviation || errors.directionId) return;
    setSaving(true);
    setServerError(null);
    const body = isDirection
      ? { ...(editing.item ?? {}), name: name.trim(), abbreviation: abbreviation.trim() }
      : { ...(editing.item ?? {}), name: name.trim(), abbreviation: abbreviation.trim(), directionId };
    const path = `${isDirection ? 'directions' : 'divisions'}${editing.item ? `/${editing.item.id}` : ''}`;
    try {
      unwrap(await mutateApi(path, { method: editing.item ? 'PUT' : 'POST', body: JSON.stringify(body) }));
      await onSaved();
      toast({ title: editing.item ? 'Modification enregistrée' : `${isDirection ? 'Direction' : 'Division'} créée` });
      onClose();
    } catch (error) {
      setServerError(categorizeError(error).userMessage);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={open => !open && !saving && onClose()}>
      <DialogContent>
        <form onSubmit={save} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{editing.item ? `Modifier la ${noun}` : `Nouvelle ${noun}`}</DialogTitle>
            <DialogDescription>
              {isDirection
                ? 'Les directions regroupent les divisions ; les droits d’accès des utilisateurs s’y rattachent.'
                : 'Une division appartient à une direction ; les appels d’offres et les projets y sont rattachés.'}
            </DialogDescription>
          </DialogHeader>
          {serverError && (
            <Alert variant="destructive">
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}
          <FormField label="Nom" required error={shown(errors.name)}>
            <Input value={name} onChange={e => setName(e.target.value)} autoComplete="off" />
          </FormField>
          <FormField
            label="Abréviation"
            required
            hint="Affichée dans les listes et les références (ex. DAF)."
            error={shown(errors.abbreviation)}
          >
            <Input value={abbreviation} onChange={e => setAbbreviation(e.target.value)} autoComplete="off" />
          </FormField>
          {!isDirection && (
            <FormField label="Direction" required error={shown(errors.directionId)}>
              {control => (
                <Select value={directionId} onValueChange={setDirectionId}>
                  <SelectTrigger {...control}>
                    <SelectValue placeholder="Choisir une direction" />
                  </SelectTrigger>
                  <SelectContent>
                    {directions.map(d => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name} ({d.abbreviation})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </FormField>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Annuler
            </Button>
            <Button type="submit" disabled={saving} aria-busy={saving}>
              {editing.item ? 'Enregistrer' : `Créer la ${noun}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A direction's divisions, the first ones until « Afficher plus » */
function DivisionList({
  divisions,
  label,
  row,
}: {
  divisions: Division[];
  label: string;
  row: (division: Division) => React.ReactNode;
}) {
  const { visible, remaining, more } = useShowMore(divisions, 6);
  return (
    <>
      <ul className="text-sm" aria-label={label}>
        {visible.map(row)}
      </ul>
      <ShowMoreButton remaining={remaining} onClick={more} feminine label={label} className="pt-1" />
    </>
  );
}

function OrganisationPage() {
  const { toast } = useToast();
  const {
    directions,
    fetchDirections,
    retryFetch: reloadDirections,
    _hydrated: directionsLoaded,
  } = useDirectionStore();
  const { divisions, fetchDivisions, retryFetch: reloadDivisions, _hydrated: divisionsLoaded } = useDivisionStore();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [deleting, setDeleting] = useState<Deleting | null>(null);

  useEffect(() => {
    void fetchDirections();
    void fetchDivisions();
  }, [fetchDirections, fetchDivisions]);

  const reload = async () => {
    await Promise.all([reloadDirections(), reloadDivisions()]);
  };

  const sortedDirections = useMemo(
    () => [...directions].sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    [directions]
  );
  const divisionsOf = (directionId: string) =>
    divisions.filter(d => d.directionId === directionId).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const orphans = divisions.filter(d => !directions.some(dir => dir.id === d.directionId));

  const remove = async (): Promise<boolean> => {
    if (!deleting) return false;
    try {
      unwrap(
        await mutateApi(`${deleting.kind === 'direction' ? 'directions' : 'divisions'}/${deleting.item.id}`, {
          method: 'DELETE',
        })
      );
      await reload();
      toast({ title: `${deleting.kind === 'direction' ? 'Direction' : 'Division'} supprimée` });
      return true;
    } catch (error) {
      toast({ variant: 'destructive', title: 'Suppression refusée', description: categorizeError(error).userMessage });
      return false;
    }
  };

  const divisionRow = (division: Division) => (
    <li key={division.id} className="tree-item flex items-center justify-between gap-3 py-1 [--tree-x:1rem]">
      <span className="flex min-w-0 items-center gap-2">
        <Network className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0">
          <span className="font-medium">{division.name}</span>{' '}
          <span className="text-muted-foreground">{division.abbreviation}</span>
        </span>
      </span>
      <span className="flex shrink-0 gap-1">
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Modifier la division ${division.name}`}
          onClick={() => setEditing({ kind: 'division', item: division, directionId: division.directionId })}
        >
          <Pencil />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Supprimer la division ${division.name}`}
          onClick={() => setDeleting({ kind: 'division', item: division })}
        >
          <Trash2 />
        </Button>
      </span>
    </li>
  );

  return (
    <div className={PAGE_STACK}>
      <PageHeader
        title="Organisation"
        description="Les directions et leurs divisions : elles délimitent ce que chaque utilisateur voit."
        actions={
          <Button onClick={() => setEditing({ kind: 'direction' })}>
            <Plus /> Nouvelle direction
          </Button>
        }
      />

      {/* Until both lists are in: the cards' shape, not "Aucune direction" flashing before the data arrives */}
      {!directionsLoaded || !divisionsLoaded ? (
        <DirectionCardsSkeleton />
      ) : sortedDirections.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Aucune direction"
          description="Créez la première direction de l’organisation."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {sortedDirections.map(direction => {
            const own = divisionsOf(direction.id);
            return (
              <Card key={direction.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                  <div className="flex min-w-0 items-center gap-3">
                    <IconTile icon={Building2} />
                    <CardTitle className="text-base">
                      {direction.name}{' '}
                      <span className="font-normal text-muted-foreground">{direction.abbreviation}</span>
                    </CardTitle>
                  </div>
                  <span className="flex shrink-0 gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Modifier la direction ${direction.name}`}
                      onClick={() => setEditing({ kind: 'direction', item: direction })}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Supprimer la direction ${direction.name}`}
                      onClick={() => setDeleting({ kind: 'direction', item: direction })}
                    >
                      <Trash2 />
                    </Button>
                  </span>
                </CardHeader>
                <CardContent className="space-y-2">
                  {own.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Aucune division.</p>
                  ) : (
                    <DivisionList divisions={own} label={`Divisions de ${direction.name}`} row={divisionRow} />
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditing({ kind: 'division', directionId: direction.id })}
                  >
                    <Plus /> Ajouter une division
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {directionsLoaded && divisionsLoaded && orphans.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Divisions sans direction</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-2 text-sm text-muted-foreground">
              Leur direction n’existe plus. Rattachez-les à une direction pour que leurs dossiers restent visibles.
            </p>
            <DivisionList divisions={orphans} label="Divisions sans direction" row={divisionRow} />
          </CardContent>
        </Card>
      )}

      <EntityDialog editing={editing} directions={sortedDirections} onClose={() => setEditing(null)} onSaved={reload} />

      <DecisionDialog
        open={!!deleting}
        onOpenChange={open => !open && setDeleting(null)}
        title={deleting?.kind === 'direction' ? 'Supprimer la direction' : 'Supprimer la division'}
        description={
          deleting
            ? `« ${deleting.item.name} » sera supprimée. La suppression est refusée tant que des appels d’offres, des utilisateurs, des divisions ou des droits d’accès y sont rattachés.`
            : undefined
        }
        confirmLabel={deleting?.kind === 'direction' ? 'Supprimer la direction' : 'Supprimer la division'}
        tone="destructive"
        onConfirm={remove}
      />
    </div>
  );
}

const AuthedOrganisationPage = withAuth(OrganisationPage, ['Admin']);

export default function OrganisationRoute() {
  return (
    <LoadingGate skeleton={<OrganisationPageSkeleton />}>
      <AuthedOrganisationPage />
    </LoadingGate>
  );
}

'use client';

import { useState } from 'react';
import { Copy, Download } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { BrandLogo } from '@/components/shared/brand-logo';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { FormFieldset } from '@/components/ui/form-field';
import { checkboxBase } from '@/components/ui/field-styles';
import { useToast } from '@/hooks/use-toast';
import { getFeedbackExport, getFeedbackRules, type FeedbackItemQuery } from '@/lib/consultation';
import { buildImplementationBrief, groupRequirements } from '@/lib/consultation-brief';
import type { Questionnaire } from '@/lib/consultation-rules';
import { downloadText } from '@/lib/export-utils';

type Scope = 'retained' | 'filtered';

/**
 * « Brief pour Claude Code »: the points to implement as one Markdown file, written for the coding agent (instructions,
 * one section per requirement, code pointers, acceptance criteria). Downloaded or copied, to paste into Claude Code.
 */
export function BriefDialog({
  open,
  onClose,
  questionnaire,
  filters,
  filtered,
}: {
  open: boolean;
  onClose: () => void;
  questionnaire: Questionnaire;
  /** The list's current filters (for « Points affichés »). */
  filters: FeedbackItemQuery;
  /** Whether the list is filtered at all. */
  filtered: boolean;
}) {
  const { toast } = useToast();
  const [scope, setScope] = useState<Scope>('retained');
  const [withRules, setWithRules] = useState(true);
  const [busy, setBusy] = useState<'download' | 'copy' | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const build = async (): Promise<{ text: string; requirements: number } | null> => {
    const query = scope === 'retained' ? { status: 'RETENU' } : filters;
    const [data, duplicates, rules] = await Promise.all([
      getFeedbackExport(query),
      getFeedbackExport({ status: 'DOUBLON' }),
      withRules ? getFeedbackRules() : Promise.resolve([]),
    ]);
    // a duplicate is never a requirement of its own: it adds evidence to the point it repeats
    const items = data.items.filter(i => i.status !== 'DOUBLON');
    if (items.length === 0) {
      setMessage(
        scope === 'retained'
          ? 'Aucun point n’est « Retenu comme exigence » pour l’instant : qualifiez d’abord les points à réaliser.'
          : 'Aucun point ne correspond aux filtres affichés.'
      );
      return null;
    }
    const scopeText =
      scope === 'retained'
        ? 'points « Retenu comme exigence » (not yet « Traité »)'
        : `points shown in the list with its current filters (${
            Object.entries(filters)
              .filter(([, v]) => v && v !== 'all')
              .map(([k, v]) => `${k}=${v}`)
              .join(', ') || 'none'
          })`;
    const text = buildImplementationBrief(items, questionnaire, {
      scope: data.truncated ? `${scopeText}; only the first ${items.length} points` : scopeText,
      duplicates: duplicates.items,
      rules,
    });
    return { text, requirements: groupRequirements(items).length };
  };

  const run = async (kind: 'download' | 'copy') => {
    setBusy(kind);
    setMessage(null);
    try {
      const brief = await build();
      if (!brief) return;
      if (kind === 'download') {
        downloadText(brief.text, `sigao-exigences-claude-code-${new Date().toISOString().slice(0, 10)}.md`);
        toast({
          title: 'Brief téléchargé',
          description: `${brief.requirements} exigence${brief.requirements > 1 ? 's' : ''}.`,
        });
      } else {
        await navigator.clipboard.writeText(brief.text);
        toast({
          title: 'Brief copié',
          description: 'Collez-le dans Claude Code, ouvert dans le dossier des dépôts SIGAO.',
        });
      }
      onClose();
    } catch {
      setMessage(
        kind === 'copy'
          ? 'La copie a échoué (le navigateur a peut-être refusé l’accès au presse-papiers). Téléchargez le fichier à la place.'
          : 'Le brief n’a pas pu être préparé. Réessayez dans quelques instants.'
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BrandLogo brand="claude" decorative className="size-5" />
            Brief pour Claude Code
          </DialogTitle>
          <DialogDescription>
            Un fichier Markdown à donner à Claude Code : les exigences à réaliser, dans l’ordre des priorités, avec les
            consignes du projet, les fichiers à examiner et des critères d’acceptation. Les noms et adresses des
            participants n’y figurent pas.
          </DialogDescription>
        </DialogHeader>

        <FormFieldset legend="Points à inclure">
          <div className="grid gap-2">
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input
                type="radio"
                name="brief-scope"
                className={`${checkboxBase} mt-1`}
                checked={scope === 'retained'}
                onChange={() => setScope('retained')}
              />
              <span>
                Exigences retenues à réaliser
                <span className="block text-muted-foreground">
                  Les points « Retenu comme exigence », regroupés par n° d’exigence.
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input
                type="radio"
                name="brief-scope"
                className={`${checkboxBase} mt-1`}
                checked={scope === 'filtered'}
                onChange={() => setScope('filtered')}
              />
              <span>
                Points affichés
                <span className="block text-muted-foreground">
                  {filtered
                    ? 'Ceux de la liste avec ses filtres actuels.'
                    : 'Tous les points (la liste n’est pas filtrée).'}
                </span>
              </span>
            </label>
          </div>
        </FormFieldset>

        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            className={`${checkboxBase} mt-1`}
            checked={withRules}
            onChange={e => setWithRules(e.target.checked)}
          />
          <span>
            Joindre les « Règles à confirmer »
            <span className="block text-muted-foreground">
              En annexe, comme contexte : Claude Code a pour consigne de ne pas les appliquer.
            </span>
          </span>
        </label>

        {message && (
          <Alert variant="warning">
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => void run('copy')}
            loading={busy === 'copy'}
            disabled={busy !== null}
          >
            {busy !== 'copy' && <Copy aria-hidden="true" />}
            Copier
          </Button>
          <Button
            type="button"
            onClick={() => void run('download')}
            loading={busy === 'download'}
            disabled={busy !== null}
          >
            {busy !== 'download' && <Download aria-hidden="true" />}
            Télécharger (.md)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

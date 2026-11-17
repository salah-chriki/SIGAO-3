'use client';

import { Card, CardContent } from '@/components/ui/card';
import type { Document, Project, User } from '@/lib/types';
import { EditableDaoDocuments } from '@/components/shared/editable-dao-documents';

/**
 * The « Documents » tab: the dossier's pieces as a workspace of their own (add, replace, read, decide on each
 * version), apart from the « Dossier » tab's facts, so every « Documents du dossier » link lands on them directly.
 */
export function DaoDocumentsTab({
  project,
  user,
  canEdit = false,
  onDocumentsChange,
}: {
  project: Project;
  user: User;
  canEdit?: boolean;
  onDocumentsChange?: (documents: Document[]) => void;
}) {
  return (
    <Card>
      <CardContent className="pt-4 sm:pt-6">
        <EditableDaoDocuments
          project={project}
          user={user}
          canEdit={canEdit}
          title="Documents de l’appel d’offres"
          onDocumentsChange={onDocumentsChange}
        />
      </CardContent>
    </Card>
  );
}

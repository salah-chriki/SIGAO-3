export * from '@/models/user';
export * from '@/models/project';
export * from '@/models/project-master';
export * from '@/models/notification';
export * from '@/models/direction';
export * from '@/models/division';
export * from '@/models/password';

// Document category mapping utilities
export * from '@/lib/document-category-mapping';

// Document upload types and interfaces
export * from '@/lib/document-upload-types';

// Project store types and interfaces
export * from '@/types/project-store';

// Document ownership context
export * from '@/lib/document-ownership-context';

export type UserRole = 'Admin' | 'FunctionalAdmin' | 'Consultant' | 'ST' | 'SM' | 'CE' | 'SOR' | 'TP' | 'SB';

export type UserPermission = 'ManageUsers' | 'AccessAOHistory';

export const PROJECT_STAGES = {
  ELABORATION: 'ELABORATION',
  VALIDATION_SM: 'VALIDATION_SM',
  VALIDATION_CE: 'VALIDATION_CE',
  VALIDATION_ESTIMATION_SB: 'VALIDATION_ESTIMATION_SB',
  READY_FOR_PUBLICATION: 'READY_FOR_PUBLICATION',
  TENDERING: 'TENDERING',
  AWARDING: 'AWARDING',
  CONTRACTING: 'CONTRACTING',
  EXECUTION: 'EXECUTION',
  RECEPTION: 'RECEPTION',
  LIQUIDATION: 'LIQUIDATION',
  CLOSED: 'CLOSED',
} as const;

export type ProjectStage = (typeof PROJECT_STAGES)[keyof typeof PROJECT_STAGES];

export type DocumentCategory =
  | 'CPS'
  | 'RC'
  | 'Note de présentation'
  | 'Avis de l’appel d’offre'
  | 'Marché'
  | 'OS'
  | 'Accord du DG'
  | 'Autre';

export type Priority = 'Faible' | 'Moyenne' | 'Élevée';

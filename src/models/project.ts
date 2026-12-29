import type { FollowUp } from '@/lib/follow-up';
import type { UserRole, ProjectStage, DocumentCategory } from '@/lib/types';
import { logger } from '@/lib/logger';

export interface HistoryEvent {
  id?: string;
  timestamp: Date | string;
  userName?: string;
  userId: string;
  role?: UserRole;
  action: string;
  details?: string;
  stage?: ProjectStage;
  actionDate?: Date | string;
  endDate?: Date | string;
  projectId?: string;
  projectName?: string;
  marketId?: string;
}

export interface Bid {
  id?: string;
  companyName: string;
  taxId: string;
  amount: number;
  executionTimeframe: string;
  observations: string;
  // documents: Document[];
  submissionDate: Date | string | undefined;
}

export interface Document {
  id?: string;
  name: string;
  url: string; // will remain '#' for now
  size?: number;
  category?: DocumentCategory;
  type?: string; // mime type
  description?: string; // optional document description
  uploadedBy?: string; // User ID of the document owner
  uploadedByUser?: {
    id: string;
    name: string;
    email: string;
    role: string; // User role for display when name is not available
  }; // Denormalized user information for display
  /** The uploader's name, sent with each document (SIGAO-API DocumentMapper.UploaderName) */
  uploaderName?: string | null;
}

export interface DocumentPermissions {
  canEdit: boolean;
  canDelete: boolean;
  canView: boolean;
  isOwner: boolean;
  isAdmin: boolean;
  isAuditor: boolean;
}

export interface Lot {
  id?: string; // Optional - backend assigns on creation
  lotNumber: string;
  title: string;
  description: string;
  estimatedBudget: number;
  bids?: Bid[];
  awardedBidId?: string; // ID of the winning bid for this lot
}

export interface DAO {
  title: string;
  description: string;
  estimatedBudget?: number; // Computed from sum of lots
  stage?: ProjectStage;
  priority?: string;
  nature?: string;
  passationMode?: string;
  lots: Lot[];
  documents: Document[];
  revisions?: { userId: string; from: UserRole; comment: string; date: Date; treated?: boolean }[];
  isPublished?: boolean;
  expectedLaunchDate?: Date | string;
  reference?: string;
  commissionTransmission?: boolean;
  daoSigned?: boolean;
}

export interface Contract {
  content: string;
  signedByHolder?: boolean;
  signedByST?: boolean;
  budgetApproved?: boolean;
  budgetRejectionReason?: string;
  marketApproved?: boolean;
  marketVisa?: boolean;
  approvalNotified?: boolean;
  prestataireSigned?: boolean;
  finalGuaranteeUrl?: string;
  serviceOrderUrl?: string;
  osNotificationDate?: Date | string; // Date de notification OS
  osEffectiveDate?: Date | string; // Date de commencement des travaux (effet de service)
}

export interface Market {
  id?: string;
  reference?: string;
  stage: ProjectStage;
  /** Sum of the lots' awarded bids, sent by the slim dashboard lists (the full list carries lots[].bids instead) */
  awardedAmount?: number;
  lots: Lot[]; // IDs of lots linked to this market
  contract?: Contract;
  execution?: Execution;
  payment?: Payment;
}

export interface Payment {
  status: 'À traiter' | 'En examen SOR' | 'Rejeté par SOR' | 'En examen TP' | 'Rejeté par TP' | 'Payé';
  sorRemarks?: string;
  tpRemarks?: string;
  paymentFileUrl?: string;
  paymentOrderUrl?: string;
  correctionsSubmitted?: boolean;
}

export interface Execution {
  status:
    | 'En cours'
    | 'Suspendu'
    | 'Réception avec réserves'
    | 'Réception non validée'
    | 'En mise en demeure'
    | 'Résiliation demandée'
    | 'En attente de réception'
    | 'Terminé';
  receptionCommission?: { members: string[]; date: Date };
  receptionReport?: {
    date: Date;
    status: 'Validé' | 'Non validé';
    remarks: string;
  };
  miseEnDemeure?: {
    date: Date;
    reason: string;
    prestataireResponse?: { date: Date; content: string };
  };
  invoice?: {
    date?: Date;
    url?: string;
    provisionalStatementUrl?: string;
    isCertified?: boolean;
  };
  stopOrder?: {
    requestedBy: string;
    requestDate: Date;
    date?: Date;
    reason?: string;
  };
  resumeOrder?: { date: Date };
  termination?: { requestedBy: string; requestDate: Date; reason: string };
  finalReceptionDate?: Date;
}

export interface Project {
  id?: string;
  projectMasterId?: string;
  name?: string;
  initiatorId: string;
  initiatorName?: string; // denormalized for convenience
  divisionId: string;
  directionId: string;
  stage?: ProjectStage;
  dao: DAO;
  markets?: Market[]; // Markets created when lots are awarded
  bids?: Bid[]; // @deprecated - use lots[].bids instead
  awardedBidId?: string; // @deprecated - use lots[].awardedBidId instead
  contract?: Contract; // @deprecated - use markets[].contract instead
  execution?: Execution; // @deprecated - use markets[].execution instead
  payment?: Payment; // @deprecated - use markets[].payment instead
  history: HistoryEvent[];
  createdAt?: Date;
  updatedAt?: Date;
  /**
   * The dossier's version as the API gave it. Sent back with every save: the API refuses a save made from an older
   * version (409 STALE_DOSSIER) instead of overwriting what someone else just recorded.
   */
  rowVersion?: string;
  delayNotificationsSent?: { [key: string]: boolean };
  /**
   * Who holds the dossier, since how many working days, and how late against the stage's thresholds (lib/follow-up).
   * Sent with the dashboards' and the supervision inbox's lists, so the inbox's « Attente longue » is the API's level.
   */
  followUp?: FollowUp | null;
}

export interface ProjectSummary {
  id: string;
  name: string;
  initiatorId: string;
  initiator: {
    name: string;
    role?: string;
  };
  divisionId: string;
  divisionAbbreviation?: string;
  directionId: string;
  directionAbbreviation?: string;
  stage: ProjectStage;
  createdAt: Date;
  updatedAt: Date;

  projectMaster?: {
    id: string;
    title: string;
  };

  // DAO summary data
  dao: {
    reference?: string;
    estimatedBudget: number;
    expectedLaunchDate?: Date | string;
    documentsCount: number;
    lotsCount: number;
  };

  // Optional awarded bid info
  awardedBid?: {
    id: string;
    companyName: string;
  };

  // Optional execution status
  execution?: {
    status:
      | 'En cours'
      | 'Suspendu'
      | 'Réception avec réserves'
      | 'Réception non validée'
      | 'En mise en demeure'
      | 'Résiliation demandée'
      | 'En attente de réception'
      | 'Terminé';
  };

  // Project master reference
  projectMasterId?: string;

  /** Who holds the dossier now, since when, and its total duration (computed by the API, lib/follow-up) */
  followUp?: FollowUp | null;
  /** The roles the dossier waits on and its latest activity (SIGAO-API DaoFollowUp): « Chez » when followUp is absent */
  waitingOn?: string[] | null;
  lastActivityAt?: string | null;
  /** The latest recorded action (draft saves excluded) */
  lastAction?: { action: string; at: string; userName?: string | null; role?: string | null } | null;
}

// Type guard for ProjectSummary
export function isProjectSummary(obj: any): obj is ProjectSummary {
  if (!obj || typeof obj !== 'object' || obj === null) {
    return false;
  }

  // Check required string fields
  if (
    typeof obj.id !== 'string' ||
    typeof obj.name !== 'string' ||
    typeof obj.initiatorId !== 'string' ||
    typeof obj.divisionId !== 'string' ||
    typeof obj.directionId !== 'string' ||
    typeof obj.stage !== 'string'
  ) {
    return false;
  }

  // Check required date fields - accept both Date objects and strings
  if (!obj.createdAt || !obj.updatedAt) {
    return false;
  }

  // Validate date fields can be parsed if they're strings
  if (typeof obj.createdAt === 'string') {
    const createdDate = new Date(obj.createdAt);
    if (isNaN(createdDate.getTime())) {
      return false;
    }
  } else if (!(obj.createdAt instanceof Date)) {
    return false;
  }

  if (typeof obj.updatedAt === 'string') {
    const updatedDate = new Date(obj.updatedAt);
    if (isNaN(updatedDate.getTime())) {
      return false;
    }
  } else if (!(obj.updatedAt instanceof Date)) {
    return false;
  }

  // Check required dao object
  if (!obj.dao || typeof obj.dao !== 'object' || obj.dao === null) {
    return false;
  }

  // Check required dao fields
  if (typeof obj.dao.estimatedBudget !== 'number' || typeof obj.dao.documentsCount !== 'number') {
    return false;
  }

  // Check optional dao fields - handle null values properly
  if (obj.dao.reference !== undefined && obj.dao.reference !== null && typeof obj.dao.reference !== 'string') {
    return false;
  }

  if (obj.dao.expectedLaunchDate !== undefined && obj.dao.expectedLaunchDate !== null) {
    if (typeof obj.dao.expectedLaunchDate === 'string') {
      const launchDate = new Date(obj.dao.expectedLaunchDate);
      if (isNaN(launchDate.getTime())) {
        return false;
      }
    } else if (!(obj.dao.expectedLaunchDate instanceof Date)) {
      return false;
    }
  }

  // Check optional awardedBid - handle null values properly
  if (obj.awardedBid !== undefined && obj.awardedBid !== null) {
    if (
      typeof obj.awardedBid !== 'object' ||
      typeof obj.awardedBid.id !== 'string' ||
      typeof obj.awardedBid.companyName !== 'string'
    ) {
      return false;
    }
  }

  // Check optional execution - handle null values properly
  if (obj.execution !== undefined && obj.execution !== null) {
    if (typeof obj.execution !== 'object' || typeof obj.execution.status !== 'string') {
      return false;
    }
  }

  // Check optional projectMasterId
  if (obj.projectMasterId !== undefined && typeof obj.projectMasterId !== 'string') {
    return false;
  }

  return true;
}

// Transform raw server data to ProjectSummary with proper Date objects
export function transformToProjectSummary(obj: any): ProjectSummary {
  return {
    ...obj,
    createdAt: typeof obj.createdAt === 'string' ? new Date(obj.createdAt) : obj.createdAt,
    updatedAt: typeof obj.updatedAt === 'string' ? new Date(obj.updatedAt) : obj.updatedAt,
    dao: {
      ...obj.dao,
      // expectedLaunchDate is a calendar date ("yyyy-MM-dd"); keep it raw and
      // format at render time with formatDateTime(..., false) — do NOT convert
      // here (that applied UTC logic and corrupted the value for downstream use).
      expectedLaunchDate: obj.dao.expectedLaunchDate,
    },
  };
}

// Type guard for array of ProjectSummary
export function isProjectSummaryArray(obj: any): obj is ProjectSummary[] {
  return Array.isArray(obj) && obj.every(isProjectSummary);
}

// Transform and validate array of ProjectSummary
export function transformAndValidateProjectSummaryArray(obj: any): ProjectSummary[] {
  if (!Array.isArray(obj)) {
    throw new Error('Expected array but received: ' + typeof obj);
  }

  const transformed = obj.map((item, index) => {
    if (!isProjectSummary(item)) {
      logger.error(`Invalid ProjectSummary at index ${index}:`, item);
      throw new Error(`Invalid data format at index ${index} - data does not match ProjectSummary interface`);
    }
    return transformToProjectSummary(item);
  });

  return transformed;
}
export interface ProjectKpis {
  id: string;
  stage: ProjectStage;
  directionId: string;
  estimatedBudget: number;
  revisionsCount: number;
  /** Absent from an API older than the field */
  createdAt?: string;
}

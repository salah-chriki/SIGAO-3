
import type { UserRole, ProjectStage, DocumentCategory } from "@/lib/types";

export interface HistoryEvent {
  id: string;
  timestamp: Date | string;
  userName?: string;
  userId: string;
  role?: UserRole;
  action: string;
  details?: string;
  stage?: ProjectStage;
  actionDate?: Date | string;
  endDate?: Date | string;
};

export interface Bid {
  id?: string;
  companyName: string;
  taxId: string;
  amount: number;
  executionTimeframe: string;
  observations: string;
  documents: Document[];
  submissionDate: Date;
};

export interface Document {
  name: string;
  url: string; // will remain '#' for now
  size?: number;
  category?: DocumentCategory;
  type?: string; // mime type
};

export interface DAO {
  title: string;
  description: string;
  estimatedBudget: number;
  documents: Document[];
  revisions?: { from: UserRole | 'SM' | 'CE'; comments: string; date: Date }[];
  isPublished?: boolean;
  expectedLaunchDate?: Date | string;
  reference?: string;
  commissionTransmission?: boolean;
  daoSigned?: boolean;
};

export interface Contract {
  content: string;
  signedByST?: boolean;
  budgetApproved?: boolean;
  budgetRejectionReason?: string;
  marketApproved?: boolean;
  marketVisa?: boolean;
  approvalNotified?: boolean;
  prestataireSigned?: boolean;
  finalGuaranteeUrl?: string;
  serviceOrderUrl?: string;
};

export interface Payment {
    status: 'À traiter' | 'En examen SOR' | 'Rejeté par SOR' | 'En examen TP' | 'Rejeté par TP' | 'Payé';
    sorRemarks?: string;
    tpRemarks?: string;
    paymentFileUrl?: string;
    paymentOrderUrl?: string;
    correctionsSubmitted?: boolean;
};

export interface Execution {
  status: 'En cours' | 'Suspendu' | 'Réception avec réserves' | 'En mise en demeure' | 'Résiliation demandée' | 'En attente de réception' | 'Terminé';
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
  stopOrder?: { requestedBy: string; requestDate: Date; date?: Date; reason?: string };
  resumeOrder?: { date: Date };
  termination?: { requestedBy: string; requestDate: Date; reason: string };
  finalReceptionDate?: Date;
};

export interface Project {
  id: string;
  projectMasterId?: string;
  name: string;
  initiatorId: string;
  initiatorName: string; // denormalized for convenience
  divisionId: string;
  directionId: string;
  stage: ProjectStage;
  dao: DAO;
  bids?: Bid[];
  awardedBidId?: string;
  contract?: Contract;
  execution?: Execution;
  payment?: Payment;
  history: HistoryEvent[];
  createdAt: Date;
  updatedAt: Date;
  delayNotificationsSent?: { [key: string]: boolean };
};

export interface ProjectKpis {
  id: string;
  stage: ProjectStage;
  directionId: string;
  estimatedBudget: number;
  revisionsCount: number;
}

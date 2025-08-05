
import { PROJECT_STAGES } from "@/lib/organization";

export type UserRole = "ST" | "SM" | "CE" | "SOR" | "TP" | "Admin" | "SB";

export type ProjectStage = typeof PROJECT_STAGES[keyof typeof PROJECT_STAGES];

export type DocumentCategory =
  | "Dossier d'Appel d'Offres"
  | "Cahier des Clauses Techniques Particulières (CCTP)"
  | "Règlement de Consultation (RC)"
  | "Plans Techniques"
  | "Spécifications Fonctionnelles"
  | "Contrat"
  | "Autre";

export type Priority = 'Faible' | 'Moyenne' | 'Élevée';

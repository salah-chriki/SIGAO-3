
import type { Priority } from "@/types/enums";

export type Nature = "Fournitures" | "Services" | "Travaux";
export type PassationMode = "AO" | "BC";

export interface ProjectMaster {
    id: string;
    identifier: string;
    title: string;
    description: string;
    directionId: string;
    divisionId: string;
    priority: Priority;
    startDate: Date;
    nature: Nature;
    passationMode: PassationMode;
    isPpm: boolean;
    createdAt: Date;
    updatedAt: Date;
}

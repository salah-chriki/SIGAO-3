import type { Priority } from '@/lib/types';

export type Nature = 'Fournitures' | 'Services' | 'Travaux';
export type PassationMode = 'AO' | 'BC';

export interface ProjectMaster {
  id: string;
  identifier: string;
  title: string;
  description: string;
  directionId: string;
  divisionId: string;
  priority: Priority;
  expectedLaunchDate: Date | string;
  nature: Nature;
  passationMode: PassationMode;
  isPpm: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** A project as the pickers read it (SIGAO-API GET projectMasters/options): what a new DAO inherits, no description */
export type ProjectMasterOption = Pick<
  ProjectMaster,
  'id' | 'title' | 'directionId' | 'divisionId' | 'priority' | 'expectedLaunchDate' | 'nature' | 'passationMode'
>;

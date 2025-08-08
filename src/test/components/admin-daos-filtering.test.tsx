import { describe, it, expect } from 'vitest';
import type { ProjectAdminSummary } from '@/models/project';
import type { ProjectStage } from '@/lib/types';

// Filtering logic functions extracted from the component for testing
function filterProjectsBySearch(projects: ProjectAdminSummary[], searchTerm: string): ProjectAdminSummary[] {
  if (!searchTerm.trim()) return projects;
  
  const searchLower = searchTerm.toLowerCase().trim();
  return projects.filter((p: ProjectAdminSummary) => {
    const nameMatch = p.name.toLowerCase().includes(searchLower);
    const refMatch = p.dao.reference?.toLowerCase().includes(searchLower) || false;
    const initiatorMatch = p.initiatorName.toLowerCase().includes(searchLower);
    
    return nameMatch || refMatch || initiatorMatch;
  });
}

function filterProjectsByDirection(projects: ProjectAdminSummary[], directionId: string): ProjectAdminSummary[] {
  if (directionId === 'all') return projects;
  return projects.filter(p => p.directionId === directionId);
}

function filterProjectsByStage(projects: ProjectAdminSummary[], stage: string): ProjectAdminSummary[] {
  if (stage === 'all') return projects;
  return projects.filter(p => p.stage === stage);
}

function filterProjectsByProjectMaster(projects: ProjectAdminSummary[], projectMaster: string): ProjectAdminSummary[] {
  if (projectMaster === 'all') return projects;
  if (projectMaster === 'none') {
    return projects.filter(p => !p.projectMasterId);
  }
  return projects.filter(p => p.projectMasterId === projectMaster);
}

function sortProjectsByCreatedDate(projects: ProjectAdminSummary[]): ProjectAdminSummary[] {
  return [...projects].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

describe('Admin DAOs Filtering Logic', () => {

  const mockAdminSummaryProjects: ProjectAdminSummary[] = [
    {
      id: 'proj-1',
      name: 'DAO Infrastructure',
      initiatorId: 'user-1',
      initiatorName: 'John Doe',
      divisionId: 'div-1',
      directionId: 'dir-1',
      stage: 'ELABORATION' as ProjectStage,
      createdAt: new Date('2024-01-01'),
      updatedAt: new Date('2024-01-02'),
      dao: {
        reference: 'DAO-2024-001',
        estimatedBudget: 100000,
        expectedLaunchDate: new Date('2024-06-01'),
        documentsCount: 5
      },
      awardedBid: {
        id: 'bid-1',
        companyName: 'Tech Company'
      },
      execution: {
        status: 'En cours'
      },
      projectMasterId: 'pm-1'
    },
    {
      id: 'proj-2',
      name: 'DAO Administration',
      initiatorId: 'user-2',
      initiatorName: 'Jane Smith',
      divisionId: 'div-2',
      directionId: 'dir-2',
      stage: 'AWARDING' as ProjectStage,
      createdAt: new Date('2024-01-03'),
      updatedAt: new Date('2024-01-04'),
      dao: {
        reference: 'DAO-2024-002',
        estimatedBudget: 200000,
        expectedLaunchDate: new Date('2024-07-01'),
        documentsCount: 3
      },
      projectMasterId: 'pm-2'
    },
    {
      id: 'proj-3',
      name: 'Standalone DAO',
      initiatorId: 'user-1',
      initiatorName: 'John Doe',
      divisionId: 'div-1',
      directionId: 'dir-1',
      stage: 'CONTRACTING' as ProjectStage,
      createdAt: new Date('2024-01-05'),
      updatedAt: new Date('2024-01-06'),
      dao: {
        estimatedBudget: 50000,
        documentsCount: 2
      }
      // No projectMasterId - standalone project
    }
  ];

  describe('Search Filtering', () => {
    it('should filter projects by name', () => {
      const result = filterProjectsBySearch(mockAdminSummaryProjects, 'Infrastructure');
      
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('DAO Infrastructure');
    });

    it('should filter projects by DAO reference', () => {
      const result = filterProjectsBySearch(mockAdminSummaryProjects, 'DAO-2024-002');
      
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('DAO Administration');
    });

    it('should filter projects by initiator name', () => {
      const result = filterProjectsBySearch(mockAdminSummaryProjects, 'Jane Smith');
      
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('DAO Administration');
    });

    it('should be case insensitive', () => {
      const result = filterProjectsBySearch(mockAdminSummaryProjects, 'infrastructure');
      
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('DAO Infrastructure');
    });

    it('should handle empty search', () => {
      const result = filterProjectsBySearch(mockAdminSummaryProjects, '');
      
      expect(result).toHaveLength(3);
    });

    it('should handle search with no matches', () => {
      const result = filterProjectsBySearch(mockAdminSummaryProjects, 'NonExistentProject');
      
      expect(result).toHaveLength(0);
    });

    it('should handle whitespace-only search', () => {
      const result = filterProjectsBySearch(mockAdminSummaryProjects, '   ');
      
      expect(result).toHaveLength(3);
    });
  });

  describe('Direction Filtering', () => {
    it('should filter projects by direction', () => {
      const result = filterProjectsByDirection(mockAdminSummaryProjects, 'dir-1');
      
      expect(result).toHaveLength(2);
      expect(result.map(p => p.name)).toEqual(['DAO Infrastructure', 'Standalone DAO']);
    });

    it('should show all projects when "all" is selected', () => {
      const result = filterProjectsByDirection(mockAdminSummaryProjects, 'all');
      
      expect(result).toHaveLength(3);
    });

    it('should handle non-existent direction', () => {
      const result = filterProjectsByDirection(mockAdminSummaryProjects, 'non-existent');
      
      expect(result).toHaveLength(0);
    });
  });

  describe('Stage Filtering', () => {
    it('should filter projects by stage', () => {
      const result = filterProjectsByStage(mockAdminSummaryProjects, 'ELABORATION');
      
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('DAO Infrastructure');
    });

    it('should show all projects when "all" is selected', () => {
      const result = filterProjectsByStage(mockAdminSummaryProjects, 'all');
      
      expect(result).toHaveLength(3);
    });

    it('should handle non-existent stage', () => {
      const result = filterProjectsByStage(mockAdminSummaryProjects, 'NON_EXISTENT');
      
      expect(result).toHaveLength(0);
    });
  });

  describe('Project Master Filtering', () => {
    it('should filter projects by project master', () => {
      const result = filterProjectsByProjectMaster(mockAdminSummaryProjects, 'pm-1');
      
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('DAO Infrastructure');
    });

    it('should filter projects with no project master', () => {
      const result = filterProjectsByProjectMaster(mockAdminSummaryProjects, 'none');
      
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Standalone DAO');
    });

    it('should show all projects when "all" is selected', () => {
      const result = filterProjectsByProjectMaster(mockAdminSummaryProjects, 'all');
      
      expect(result).toHaveLength(3);
    });

    it('should handle non-existent project master', () => {
      const result = filterProjectsByProjectMaster(mockAdminSummaryProjects, 'non-existent');
      
      expect(result).toHaveLength(0);
    });
  });

  describe('Combined Filtering', () => {
    it('should apply multiple filters simultaneously', () => {
      let result = filterProjectsBySearch(mockAdminSummaryProjects, 'DAO');
      result = filterProjectsByDirection(result, 'dir-1');
      
      expect(result).toHaveLength(2);
      expect(result.map(p => p.name)).toEqual(['DAO Infrastructure', 'Standalone DAO']);
    });

    it('should show no results when filters exclude all projects', () => {
      let result = filterProjectsBySearch(mockAdminSummaryProjects, 'Infrastructure');
      result = filterProjectsByDirection(result, 'dir-2');
      
      expect(result).toHaveLength(0);
    });

    it('should handle complex filter combinations', () => {
      let result = filterProjectsByDirection(mockAdminSummaryProjects, 'dir-1');
      result = filterProjectsByProjectMaster(result, 'none');
      
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Standalone DAO');
    });
  });

  describe('Sorting', () => {
    it('should sort projects by creation date (newest first)', () => {
      const result = sortProjectsByCreatedDate(mockAdminSummaryProjects);
      
      expect(result.map(p => p.name)).toEqual([
        'Standalone DAO',    // 2024-01-05
        'DAO Administration', // 2024-01-03
        'DAO Infrastructure'  // 2024-01-01
      ]);
    });

    it('should not mutate original array', () => {
      const original = [...mockAdminSummaryProjects];
      sortProjectsByCreatedDate(mockAdminSummaryProjects);
      
      expect(mockAdminSummaryProjects).toEqual(original);
    });
  });
});
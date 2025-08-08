import { describe, it, expect } from 'vitest';
import { 
  isProjectAdminSummary, 
  isProjectAdminSummaryArray, 
  transformToProjectAdminSummary,
  transformAndValidateProjectAdminSummaryArray,
  type ProjectAdminSummary 
} from '@/models/project';
import type { ProjectStage } from '@/lib/types';

describe('ProjectAdminSummary Interface Compliance', () => {
  const validProjectAdminSummary: ProjectAdminSummary = {
    id: 'proj-123',
    name: 'Test DAO Project',
    initiatorId: 'user-456',
    initiatorName: 'John Doe',
    divisionId: 'div-789',
    directionId: 'dir-101',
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
      id: 'bid-789',
      companyName: 'Test Company'
    },
    execution: {
      status: 'En cours'
    },
    projectMasterId: 'pm-456'
  };

  describe('isProjectAdminSummary type guard', () => {
    it('should return true for valid ProjectAdminSummary object', () => {
      expect(isProjectAdminSummary(validProjectAdminSummary)).toBe(true);
    });

    it('should return true for minimal valid ProjectAdminSummary object', () => {
      const minimal: ProjectAdminSummary = {
        id: 'proj-123',
        name: 'Test DAO Project',
        initiatorId: 'user-456',
        initiatorName: 'John Doe',
        divisionId: 'div-789',
        directionId: 'dir-101',
        stage: 'ELABORATION' as ProjectStage,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-02'),
        dao: {
          estimatedBudget: 100000,
          documentsCount: 5
        }
      };

      expect(isProjectAdminSummary(minimal)).toBe(true);
    });

    it('should return true when optional fields are undefined', () => {
      const withUndefinedOptionals: ProjectAdminSummary = {
        ...validProjectAdminSummary,
        awardedBid: undefined,
        execution: undefined,
        projectMasterId: undefined,
        dao: {
          ...validProjectAdminSummary.dao,
          reference: undefined,
          expectedLaunchDate: undefined
        }
      };

      expect(isProjectAdminSummary(withUndefinedOptionals)).toBe(true);
    });

    it('should return true when expectedLaunchDate is a string', () => {
      const withStringDate: any = {
        ...validProjectAdminSummary,
        dao: {
          ...validProjectAdminSummary.dao,
          expectedLaunchDate: '2024-06-01'
        }
      };

      expect(isProjectAdminSummary(withStringDate)).toBe(true);
    });

    it('should return true when createdAt and updatedAt are strings', () => {
      const withStringDates: any = {
        ...validProjectAdminSummary,
        createdAt: '2024-01-01T00:00:00.000Z',
        updatedAt: '2024-01-02T00:00:00.000Z'
      };

      expect(isProjectAdminSummary(withStringDates)).toBe(true);
    });

    it('should return true when awardedBid and execution are null', () => {
      const withNullValues: any = {
        ...validProjectAdminSummary,
        awardedBid: null,
        execution: null,
        dao: {
          ...validProjectAdminSummary.dao,
          reference: null,
          expectedLaunchDate: null
        }
      };

      expect(isProjectAdminSummary(withNullValues)).toBe(true);
    });

    it('should return false when date strings are invalid', () => {
      const invalidCreatedAt: any = {
        ...validProjectAdminSummary,
        createdAt: 'invalid-date'
      };
      expect(isProjectAdminSummary(invalidCreatedAt)).toBe(false);

      const invalidLaunchDate: any = {
        ...validProjectAdminSummary,
        dao: {
          ...validProjectAdminSummary.dao,
          expectedLaunchDate: 'not-a-date'
        }
      };
      expect(isProjectAdminSummary(invalidLaunchDate)).toBe(false);
    });

    it('should return false for null or undefined', () => {
      expect(isProjectAdminSummary(null)).toBe(false);
      expect(isProjectAdminSummary(undefined)).toBe(false);
    });

    it('should return false for non-object types', () => {
      expect(isProjectAdminSummary('string')).toBe(false);
      expect(isProjectAdminSummary(123)).toBe(false);
      expect(isProjectAdminSummary([])).toBe(false);
    });

    it('should return false when required fields are missing', () => {
      const missingId = { ...validProjectAdminSummary };
      delete (missingId as any).id;
      expect(isProjectAdminSummary(missingId)).toBe(false);

      const missingName = { ...validProjectAdminSummary };
      delete (missingName as any).name;
      expect(isProjectAdminSummary(missingName)).toBe(false);

      const missingDao = { ...validProjectAdminSummary };
      delete (missingDao as any).dao;
      expect(isProjectAdminSummary(missingDao)).toBe(false);
    });

    it('should return false when required fields have wrong types', () => {
      const wrongIdType = { ...validProjectAdminSummary, id: 123 };
      expect(isProjectAdminSummary(wrongIdType)).toBe(false);

      const wrongNameType = { ...validProjectAdminSummary, name: null };
      expect(isProjectAdminSummary(wrongNameType)).toBe(false);

      const wrongStageType = { ...validProjectAdminSummary, stage: 123 };
      expect(isProjectAdminSummary(wrongStageType)).toBe(false);
    });

    it('should return false when dao object is invalid', () => {
      const invalidDao = {
        ...validProjectAdminSummary,
        dao: {
          estimatedBudget: 'not-a-number',
          documentsCount: 5
        }
      };
      expect(isProjectAdminSummary(invalidDao)).toBe(false);

      const missingBudget = {
        ...validProjectAdminSummary,
        dao: {
          documentsCount: 5
        }
      };
      expect(isProjectAdminSummary(missingBudget)).toBe(false);
    });

    it('should return false when optional awardedBid has invalid structure', () => {
      const invalidAwardedBid = {
        ...validProjectAdminSummary,
        awardedBid: {
          id: 123, // should be string
          companyName: 'Test Company'
        }
      };
      expect(isProjectAdminSummary(invalidAwardedBid)).toBe(false);

      const missingCompanyName = {
        ...validProjectAdminSummary,
        awardedBid: {
          id: 'bid-789'
          // missing companyName
        }
      };
      expect(isProjectAdminSummary(missingCompanyName)).toBe(false);
    });

    it('should return false when optional execution has invalid structure', () => {
      const invalidExecution = {
        ...validProjectAdminSummary,
        execution: {
          status: 123 // should be string
        }
      };
      expect(isProjectAdminSummary(invalidExecution)).toBe(false);

      const missingStatus = {
        ...validProjectAdminSummary,
        execution: {}
      };
      expect(isProjectAdminSummary(missingStatus)).toBe(false);
    });

    it('should return false when projectMasterId has wrong type', () => {
      const wrongProjectMasterIdType = {
        ...validProjectAdminSummary,
        projectMasterId: 123
      };
      expect(isProjectAdminSummary(wrongProjectMasterIdType)).toBe(false);
    });
  });

  describe('isProjectAdminSummaryArray type guard', () => {
    it('should return true for valid array of ProjectAdminSummary objects', () => {
      const validArray = [validProjectAdminSummary, { ...validProjectAdminSummary, id: 'proj-456' }];
      expect(isProjectAdminSummaryArray(validArray)).toBe(true);
    });

    it('should return true for empty array', () => {
      expect(isProjectAdminSummaryArray([])).toBe(true);
    });

    it('should return false for non-array types', () => {
      expect(isProjectAdminSummaryArray(validProjectAdminSummary)).toBe(false);
      expect(isProjectAdminSummaryArray('string')).toBe(false);
      expect(isProjectAdminSummaryArray(null)).toBe(false);
    });

    it('should return false for array containing invalid objects', () => {
      const invalidArray = [validProjectAdminSummary, { invalid: 'object' }];
      expect(isProjectAdminSummaryArray(invalidArray)).toBe(false);
    });

    it('should return false for array containing mixed valid and invalid objects', () => {
      const mixedArray = [
        validProjectAdminSummary,
        { ...validProjectAdminSummary, id: 123 } // invalid id type
      ];
      expect(isProjectAdminSummaryArray(mixedArray)).toBe(false);
    });
  });

  describe('transformToProjectAdminSummary', () => {
    it('should transform string dates to Date objects', () => {
      const rawData = {
        id: 'proj-123',
        name: 'Test DAO Project',
        initiatorId: 'user-456',
        initiatorName: 'John Doe',
        divisionId: 'div-789',
        directionId: 'dir-101',
        stage: 'ELABORATION' as ProjectStage,
        createdAt: '2024-01-01T00:00:00.000Z',
        updatedAt: '2024-01-02T00:00:00.000Z',
        dao: {
          reference: 'DAO-2024-001',
          estimatedBudget: 100000,
          expectedLaunchDate: '2024-06-01T00:00:00.000Z',
          documentsCount: 5
        },
        awardedBid: {
          id: 'bid-789',
          companyName: 'Test Company'
        },
        projectMasterId: 'pm-456'
      };

      const transformed = transformToProjectAdminSummary(rawData);

      expect(transformed.createdAt).toBeInstanceOf(Date);
      expect(transformed.updatedAt).toBeInstanceOf(Date);
      expect(transformed.dao.expectedLaunchDate).toBeInstanceOf(Date);
      expect(transformed.createdAt.toISOString()).toBe('2024-01-01T00:00:00.000Z');
      expect(transformed.updatedAt.toISOString()).toBe('2024-01-02T00:00:00.000Z');
      expect((transformed.dao.expectedLaunchDate as Date).toISOString()).toBe('2024-06-01T00:00:00.000Z');
    });

    it('should preserve Date objects when already Date instances', () => {
      const rawData = {
        ...validProjectAdminSummary,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-02')
      };

      const transformed = transformToProjectAdminSummary(rawData);

      expect(transformed.createdAt).toBeInstanceOf(Date);
      expect(transformed.updatedAt).toBeInstanceOf(Date);
      expect(transformed.createdAt).toBe(rawData.createdAt);
      expect(transformed.updatedAt).toBe(rawData.updatedAt);
    });

    it('should handle null expectedLaunchDate', () => {
      const rawData = {
        ...validProjectAdminSummary,
        dao: {
          ...validProjectAdminSummary.dao,
          expectedLaunchDate: null
        }
      };

      const transformed = transformToProjectAdminSummary(rawData);
      expect(transformed.dao.expectedLaunchDate).toBeNull();
    });
  });

  describe('transformAndValidateProjectAdminSummaryArray', () => {
    it('should transform and validate valid array', () => {
      const rawData = [
        {
          id: 'proj-123',
          name: 'Test DAO Project',
          initiatorId: 'user-456',
          initiatorName: 'John Doe',
          divisionId: 'div-789',
          directionId: 'dir-101',
          stage: 'ELABORATION' as ProjectStage,
          createdAt: '2024-01-01T00:00:00.000Z',
          updatedAt: '2024-01-02T00:00:00.000Z',
          dao: {
            reference: null,
            estimatedBudget: 100000,
            expectedLaunchDate: '2024-06-01T00:00:00.000Z',
            documentsCount: 5
          },
          awardedBid: null,
          execution: null,
          projectMasterId: 'pm-456'
        }
      ];

      const result = transformAndValidateProjectAdminSummaryArray(rawData);

      expect(result).toHaveLength(1);
      expect(result[0].createdAt).toBeInstanceOf(Date);
      expect(result[0].updatedAt).toBeInstanceOf(Date);
      expect(result[0].dao.expectedLaunchDate).toBeInstanceOf(Date);
    });

    it('should throw error for non-array input', () => {
      expect(() => {
        transformAndValidateProjectAdminSummaryArray('not-an-array');
      }).toThrow('Expected array but received: string');
    });

    it('should throw error for invalid data in array', () => {
      const invalidData = [
        {
          id: 'proj-123',
          // missing required fields
        }
      ];

      expect(() => {
        transformAndValidateProjectAdminSummaryArray(invalidData);
      }).toThrow('Invalid data format at index 0');
    });

    it('should handle empty array', () => {
      const result = transformAndValidateProjectAdminSummaryArray([]);
      expect(result).toEqual([]);
    });
  });
});
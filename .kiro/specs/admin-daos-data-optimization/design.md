# Design Document

## Overview

This design optimizes data fetching for the admin DAOs supervision page by creating a dedicated API endpoint and data fetching mechanism that returns only the essential data needed for the admin overview. The solution maintains compatibility with existing patterns while significantly reducing data transfer and improving page load performance.

## Architecture

### Current State Analysis
- The admin DAOs page currently uses `useProjectStore.fetchProjects()` which calls `getProjects()` 
- This fetches complete Project objects including detailed execution, payment, and contract data
- The page only displays summary information in a table format
- Additional data like user details, directions, and divisions are fetched separately

### Proposed Architecture
- Create a new dedicated API endpoint `/projects/admin-summary` 
- Implement a new data fetching function `getProjectsAdminSummary()`
- Create a lightweight data structure `ProjectAdminSummary` interface
- Modify the admin page to use the optimized data fetching
- Maintain existing store patterns for consistency

## Components and Interfaces

### New Data Interface

```typescript
export interface ProjectAdminSummary {
  id: string;
  name: string;
  initiatorId: string;
  initiatorName: string;
  divisionId: string;
  directionId: string;
  stage: ProjectStage;
  createdAt: Date;
  updatedAt: Date;
  
  // DAO summary data
  dao: {
    reference?: string;
    estimatedBudget: number;
    expectedLaunchDate?: Date | string;
    documentsCount: number;
  };
  
  // Optional awarded bid info
  awardedBid?: {
    id: string;
    companyName: string;
  };
  
  // Optional execution status
  execution?: {
    status: 'En cours' | 'Suspendu' | 'Réception avec réserves' | 'En mise en demeure' | 'Résiliation demandée' | 'En attente de réception' | 'Terminé';
  };
  
  // Project master reference
  projectMasterId?: string;
}
```

### API Layer Changes

#### New Data Fetching Function
```typescript
// src/lib/data.ts
export const getProjectsAdminSummary = (): Promise<ProjectAdminSummary[]> => 
  fetchFromApi<ProjectAdminSummary[]>('projects/admin-summary', { 
    next: { tags: ['projects-admin-summary'] } 
  });
```

#### Store Enhancement
```typescript
// New method in project store
interface ProjectState {
  // ... existing properties
  adminSummaryProjects: ProjectAdminSummary[];
  fetchAdminSummary: () => Promise<void>;
}
```

### Component Modifications

#### Admin DAOs Page Updates
- Replace `useProjectStore().projects` with `useProjectStore().adminSummaryProjects`
- Update filtering logic to work with `ProjectAdminSummary` interface
- Modify table rendering to use the optimized data structure
- Handle documents count display instead of full document objects

## Data Models

### ProjectAdminSummary Interface
The `ProjectAdminSummary` interface contains only the fields needed for the admin overview:

**Core Project Info:**
- `id`, `name`, `initiatorId`, `initiatorName`
- `divisionId`, `directionId`, `stage`
- `createdAt`, `updatedAt`, `projectMasterId`

**DAO Summary:**
- `reference`, `estimatedBudget`, `expectedLaunchDate`
- `documentsCount` (instead of full documents array)

**Optional Related Data:**
- `awardedBid` (only company name and id)
- `execution.status` (only status, not full execution details)

### Data Transformation
The backend will transform full Project objects to ProjectAdminSummary by:
- Extracting only required fields
- Computing `documentsCount` from `dao.documents.length`
- Including only essential bid information for awarded bids
- Flattening nested structures where possible

## Error Handling

### API Error Handling
- Follow existing `fetchFromApi` error handling patterns
- Include proper error logging with endpoint identification
- Graceful fallback to empty array on fetch failure
- Maintain existing authentication error handling

### Store Error Handling
- Implement try-catch blocks around admin summary fetching
- Log errors with context about admin-specific data fetching
- Preserve existing error handling patterns from project store
- Reset admin summary data on error to prevent stale data

### Component Error Handling
- Display appropriate loading states during data fetching
- Show error messages if admin summary data fails to load
- Provide fallback UI when no data is available
- Maintain existing user experience patterns

## Testing Strategy

### Unit Tests
- Test `ProjectAdminSummary` interface compliance
- Test data transformation logic in backend
- Test filtering functionality with optimized data structure
- Test error handling in new data fetching functions

### Integration Tests
- Test admin DAOs page with optimized data fetching
- Test compatibility with existing authentication flow
- Test caching behavior with new API endpoint
- Test performance improvements with reduced data payload

### Performance Tests
- Measure data transfer reduction (expected 60-80% reduction)
- Measure page load time improvements
- Test filtering performance with optimized dataset
- Validate memory usage improvements

### Regression Tests
- Ensure existing project store functionality remains intact
- Verify other pages using project data are unaffected
- Test backward compatibility with existing Project interface
- Validate admin page functionality matches current behavior

## Implementation Considerations

### Backward Compatibility
- Existing project store methods remain unchanged
- Other components using full project data are unaffected
- Admin-specific optimizations are isolated to admin pages
- Migration path allows gradual adoption of optimized endpoints

### Caching Strategy
- Use Next.js cache tags for admin summary data
- Implement separate cache invalidation for admin data
- Consider cache warming strategies for frequently accessed data
- Maintain existing cache patterns for consistency

### Performance Optimization
- Reduce network payload by 60-80% for admin pages
- Improve initial page load time
- Optimize filtering operations with smaller dataset
- Reduce memory usage in browser

### Security Considerations
- Maintain existing authentication requirements
- Ensure admin-only access to summary endpoint
- Preserve existing authorization patterns
- No additional security risks introduced
# Requirements Document

## Introduction

The admin DAOs page currently fetches all project data through the project store, which includes unnecessary data for the admin overview. This feature will optimize data fetching to only retrieve the specific data needed for the admin DAOs supervision view, improving performance and reducing network overhead.

## Requirements

### Requirement 1

**User Story:** As an admin user, I want the DAOs supervision page to load quickly with only the necessary data, so that I can efficiently monitor all DAOs without waiting for unnecessary data to load.

#### Acceptance Criteria

1. WHEN the admin DAOs page loads THEN the system SHALL fetch only project data relevant to the admin supervision view
2. WHEN filtering projects THEN the system SHALL use the optimized dataset without requiring additional API calls
3. WHEN the page loads THEN the system SHALL NOT fetch detailed execution, payment, or contract data unless specifically needed
4. WHEN displaying the projects table THEN the system SHALL show all required columns with the optimized data structure

### Requirement 2

**User Story:** As an admin user, I want the filtering functionality to work seamlessly with the optimized data, so that I can quickly find specific DAOs without performance degradation.

#### Acceptance Criteria

1. WHEN applying search filters THEN the system SHALL filter using the optimized dataset
2. WHEN filtering by direction, stage, or project master THEN the system SHALL use cached reference data
3. WHEN clearing filters THEN the system SHALL reset to show all projects from the optimized dataset
4. WHEN multiple filters are applied THEN the system SHALL combine them efficiently without additional API calls

### Requirement 3

**User Story:** As a system administrator, I want the data fetching to be separated from the general project store, so that different pages can fetch only the data they need.

#### Acceptance Criteria

1. WHEN the admin DAOs page initializes THEN the system SHALL use a dedicated data fetching method
2. WHEN other pages use the project store THEN the system SHALL NOT be affected by the admin-specific optimizations
3. WHEN the admin page needs to refresh data THEN the system SHALL only refetch the optimized dataset
4. WHEN navigation occurs between admin pages THEN the system SHALL cache the optimized data appropriately

### Requirement 4

**User Story:** As a developer, I want the code to be maintainable and follow existing patterns, so that future modifications are straightforward.

#### Acceptance Criteria

1. WHEN implementing the optimization THEN the system SHALL maintain compatibility with existing TypeScript interfaces
2. WHEN creating new API endpoints THEN the system SHALL follow the existing authentication and error handling patterns
3. WHEN modifying the store THEN the system SHALL preserve the existing state management approach
4. WHEN adding new data fetching methods THEN the system SHALL include proper error handling and loading states
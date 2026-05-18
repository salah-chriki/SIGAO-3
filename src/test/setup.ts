import '@testing-library/jest-dom';

// Mock browser APIs not available in jsdom
global.URL.createObjectURL = vi.fn(() => 'blob:mock-url');
global.URL.revokeObjectURL = vi.fn();

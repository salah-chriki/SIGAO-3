import '@testing-library/jest-dom';

// Mock browser APIs not available in jsdom
global.URL.createObjectURL = vi.fn(() => 'blob:mock-url');
global.URL.revokeObjectURL = vi.fn();
// jsdom does not implement layout, so Element.scrollIntoView is missing; every browser has it (data-table pages,
// header skip link, dao/new field focus call it)
if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView)
  Element.prototype.scrollIntoView = () => undefined;

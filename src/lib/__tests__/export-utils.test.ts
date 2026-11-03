import { describe, it, expect, vi, beforeEach } from 'vitest';
import { exportToCSV, exportToExcel, formatProjectDataForExport, neutralizeFormula } from '../export-utils';

const mockWriteBuffer = vi.fn().mockResolvedValue(new ArrayBuffer(8));
const mockAddRow = vi.fn();
const mockAddWorksheet = vi.fn(() => ({ columns: [], addRow: mockAddRow }));

vi.mock('exceljs', () => ({
  default: {
    Workbook: vi.fn().mockImplementation(() => ({
      addWorksheet: mockAddWorksheet,
      xlsx: { writeBuffer: mockWriteBuffer },
    })),
  },
}));

const mockJson2csv = vi.fn(() => 'col1,col2\nval1,val2');
vi.mock('json-2-csv', () => ({ json2csv: mockJson2csv }));

describe('export-utils', () => {
  let clickSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockWriteBuffer.mockResolvedValue(new ArrayBuffer(8));

    clickSpy = vi.fn();
    vi.spyOn(document.body, 'appendChild').mockImplementation(el => el);
    vi.spyOn(document.body, 'removeChild').mockImplementation(el => el);
    vi.spyOn(document, 'createElement').mockReturnValue({
      setAttribute: vi.fn(),
      click: clickSpy,
      style: {},
      href: '',
      download: '',
    } as any);
  });

  describe('exportToCSV', () => {
    it('triggers a file download', () => {
      exportToCSV([{ col1: 'val1', col2: 'val2' }], 'test-export');
      expect(clickSpy).toHaveBeenCalled();
    });

    it('appends and removes the link from the DOM', () => {
      exportToCSV([{ col1: 'val1' }], 'test');
      expect(document.body.appendChild).toHaveBeenCalled();
      expect(document.body.removeChild).toHaveBeenCalled();
    });

    it('throws when data cannot be converted', () => {
      // exportToCSV uses require() internally — mock at the module level via spyOn
      const json2csv = require('json-2-csv');
      vi.spyOn(json2csv, 'json2csv').mockImplementationOnce(() => {
        throw new Error('conversion failed');
      });
      expect(() => exportToCSV([{}], 'test')).toThrow('Failed to export data to CSV');
    });
  });

  describe('exportToExcel', () => {
    it('triggers a file download', async () => {
      exportToExcel([{ name: 'Test', value: 1 }], 'test-export');
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(URL.createObjectURL).toHaveBeenCalled();
      expect(clickSpy).toHaveBeenCalled();
    });

    it('handles empty data without crashing', async () => {
      expect(() => exportToExcel([], 'empty')).not.toThrow();
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    it('sets the correct filename', async () => {
      const linkEl = { setAttribute: vi.fn(), click: vi.fn(), style: {}, href: '', download: '' };
      vi.spyOn(document, 'createElement').mockReturnValue(linkEl as any);
      exportToExcel([{ name: 'Test' }], 'my-report');
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(linkEl.download).toBe('my-report.xlsx');
    });
  });

  describe('formatProjectDataForExport', () => {
    it('maps project fields to French column names', () => {
      const mockProject: any = {
        dao: { reference: 'REF-001', expectedLaunchDate: '2024-01-15', documentsCount: 3, estimatedBudget: 500000 },
        name: 'Projet Test',
        projectMaster: { title: 'Master Projet' },
        initiator: { name: 'John Doe', role: 'ST' },
        directionAbbreviation: 'DIR',
        divisionAbbreviation: 'DIV',
        stage: 'ELABORATION',
        createdAt: '2024-01-01',
      };

      const result = formatProjectDataForExport([mockProject]);

      expect(result[0]['Référence']).toBe('REF-001');
      expect(result[0]["Titre de l'appel d'offres"]).toBe('Projet Test');
      expect(result[0]['Étape Actuelle']).toBe('ELABORATION');
      expect(result[0]['Budget (MAD)']).toBe((500000).toLocaleString('fr-FR'));
    });

    it('uses dash for missing optional fields', () => {
      const mockProject: any = {
        dao: { reference: null, expectedLaunchDate: null, documentsCount: 0, estimatedBudget: 0 },
        name: 'Test',
        projectMaster: null,
        initiator: { name: 'Jane', role: null },
        directionAbbreviation: null,
        divisionAbbreviation: null,
        stage: 'ELABORATION',
        createdAt: null,
      };

      const result = formatProjectDataForExport([mockProject]);

      expect(result[0]['Référence']).toBe('-');
      expect(result[0]['Projet']).toBe('-');
      expect(result[0]['Direction']).toBe('-');
      expect(result[0]['Date de Création']).toBe('-');
    });

    it('returns empty array for empty input', () => {
      expect(formatProjectDataForExport([])).toEqual([]);
    });
  });
});

describe('neutralizeFormula (CSV injection)', () => {
  it('prefixes cells a spreadsheet would evaluate', () => {
    expect(neutralizeFormula('=HYPERLINK("http://x.test","a")')).toBe("'=HYPERLINK(\"http://x.test\",\"a\")");
    expect(neutralizeFormula('+1+1')).toBe("'+1+1");
    expect(neutralizeFormula('@SUM(1)')).toBe("'@SUM(1)");
    expect(neutralizeFormula('-2+3')).toBe("'-2+3");
    expect(neutralizeFormula('	=1')).toBe("'	=1");
  });

  it('leaves ordinary values alone', () => {
    expect(neutralizeFormula('-')).toBe('-');
    expect(neutralizeFormula('-12,5')).toBe('-12,5');
    expect(neutralizeFormula("Appel d'offres")).toBe("Appel d'offres");
    expect(neutralizeFormula(42)).toBe(42);
    expect(neutralizeFormula(null)).toBeNull();
  });

  it('reaches nested values and is applied by exportToCSV', () => {
    expect(neutralizeFormula([{ a: { b: '=1' } }])).toEqual([{ a: { b: "'=1" } }]);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    // exportToCSV uses require(), which bypasses vi.mock: spy on the real module, as the test above does
    const spy = vi.spyOn(require('json-2-csv'), 'json2csv');
    exportToCSV([{ titre: '=1+1' }], 'f');
    expect(spy).toHaveBeenCalledWith([{ titre: "'=1+1" }]);
  });
});

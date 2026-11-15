import { describe, it, expect, vi, beforeEach } from 'vitest';
import { exportSheetsToExcel, exportToCSV, exportToExcel, formatProjectDataForExport, neutralizeFormula } from '../export-utils';

const mockWriteBuffer = vi.fn().mockResolvedValue(new ArrayBuffer(8));
const mockAddRow = vi.fn();
const mockAddWorksheet = vi.fn(() => ({ columns: [], addRow: mockAddRow, getRow: vi.fn(() => ({})) }));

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
    it('triggers a file download and frees its URL', async () => {
      await exportToCSV([{ col1: 'val1', col2: 'val2' }], 'test-export');
      expect(clickSpy).toHaveBeenCalled();
      expect(URL.revokeObjectURL).toHaveBeenCalled();
    });

    it('appends and removes the link from the DOM', async () => {
      await exportToCSV([{ col1: 'val1' }], 'test');
      expect(document.body.appendChild).toHaveBeenCalled();
      expect(document.body.removeChild).toHaveBeenCalled();
    });

    it('rejects when data cannot be converted', async () => {
      mockJson2csv.mockImplementationOnce(() => {
        throw new Error('conversion failed');
      });
      await expect(exportToCSV([{}], 'test')).rejects.toThrow('Failed to export data to CSV');
    });
  });

  describe('exportToExcel', () => {
    it('triggers a file download', async () => {
      await exportToExcel([{ name: 'Test', value: 1 }], 'test-export');
      expect(URL.createObjectURL).toHaveBeenCalled();
      expect(clickSpy).toHaveBeenCalled();
    });

    it('handles empty data without crashing', async () => {
      await expect(exportToExcel([], 'empty')).resolves.toBeUndefined();
    });

    it('sets the correct filename', async () => {
      const linkEl = { setAttribute: vi.fn(), click: vi.fn(), style: {}, href: '', download: '' };
      vi.spyOn(document, 'createElement').mockReturnValue(linkEl as any);
      await exportToExcel([{ name: 'Test' }], 'my-report');
      expect(linkEl.setAttribute).toHaveBeenCalledWith('download', 'my-report.xlsx');
    });

    it('rejects when the workbook cannot be written, so the caller does not announce a success', async () => {
      mockWriteBuffer.mockRejectedValueOnce(new Error('disk full'));
      await expect(exportToExcel([{ name: 'Test' }], 'x')).rejects.toThrow('Failed to export data to Excel');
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
      expect(result[0]['Étape actuelle']).toBe('Élaboration');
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
      expect(result[0]['Date de création']).toBe('-');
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

  it('reaches nested values and is applied by exportToCSV', async () => {
    expect(neutralizeFormula([{ a: { b: '=1' } }])).toEqual([{ a: { b: "'=1" } }]);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    await exportToCSV([{ titre: '=1+1' }], 'f');
    expect(mockJson2csv).toHaveBeenCalledWith([{ titre: "'=1+1" }]);
  });
  describe('exportSheetsToExcel', () => {
    it('writes one sheet per entry, with neutralised text cells', async () => {
      mockAddWorksheet.mockClear();
      mockAddRow.mockClear();
      await exportSheetsToExcel(
        [
          { name: 'Points', rows: [{ Titre: '=HYPERLINK(1)' }] },
          { name: 'Réponses', rows: [{ Contribution: 'CONS-2026-0001' }] },
        ],
        'consultation'
      );
      expect(mockAddWorksheet.mock.calls.map(c => (c as unknown[])[0])).toEqual(['Points', 'Réponses']);
      expect(mockAddRow).toHaveBeenCalledWith({ Titre: "'=HYPERLINK(1)" });
    });
  });
});

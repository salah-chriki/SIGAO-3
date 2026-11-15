import { formatDay, LEVEL_LABELS } from '@/lib/follow-up';
import { actionLabel } from '@/lib/history-labels';
import { ProjectSummary } from '@/models/project';
import { formatDateTime } from '@/lib/formatDateTime';
import { STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { getRoleFullName } from '@/lib/role-labels';
import type { ProjectStage, UserRole } from '@/lib/types';
import { logger } from '@/lib/logger';

/**
 * Neutralise spreadsheet formulas (CSV injection, CWE-1236): a text cell that starts with = + - @ tab or CR is
 * evaluated as a formula when the file is opened in Excel, so it gets a leading apostrophe. Numbers, plain
 * numeric strings and the '-' placeholder are left alone.
 */
export function neutralizeFormula<T>(value: T): T {
  if (typeof value === 'string') {
    const risky = /^[=+\-@\t\r]/.test(value) && value !== '-' && !/^[+-]?\d+([.,]\d+)?$/.test(value);
    return (risky ? `'${value}` : value) as T;
  }
  if (Array.isArray(value)) return value.map(neutralizeFormula) as T;
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, neutralizeFormula(v)])) as T;
  }
  return value;
}

/** One exported row: column header → cell value. */
export type ExportRow = Record<string, unknown>;

/** Hands a generated file to the browser as a download, then frees its object URL. */
function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', fileName);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** A text file (Markdown, JSON…) handed to the browser as a download. */
export function downloadText(text: string, fileName: string, type = 'text/markdown;charset=utf-8'): void {
  downloadBlob(new Blob([text], { type }), fileName);
}

/**
 * Export data to CSV format. Resolves once the download has been handed to the browser; rejects (so the caller can
 * say so) when the file could not be built.
 * @param data - Array of objects to export
 * @param filename - Name of the exported file (without extension)
 */
export async function exportToCSV(data: ExportRow[], filename: string): Promise<void> {
  try {
    // loaded on demand: only an export needs it
    const { json2csv } = await import('json-2-csv');
    const csv = json2csv(neutralizeFormula(data));
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `${filename}.csv`);
  } catch (error) {
    logger.error('Error exporting to CSV:', error);
    throw new Error('Failed to export data to CSV');
  }
}

/**
 * Export data to Excel format. Resolves once the download has been handed to the browser; rejects when the
 * workbook could not be built (it used to fail silently after the caller had already announced success).
 * @param data - Array of objects to export
 * @param filename - Name of the exported file (without extension)
 */
export async function exportToExcel(data: ExportRow[], filename: string): Promise<void> {
  return exportSheetsToExcel([{ name: 'Data', rows: data }], filename);
}

/**
 * Several sheets in one workbook (one per entry, in order), each with its own columns: the keys of its first row,
 * in bold. Text cells are neutralised like the CSV export, in case the file is converted or opened elsewhere.
 */
export async function exportSheetsToExcel(sheets: { name: string; rows: ExportRow[] }[], filename: string): Promise<void> {
  try {
    const { default: ExcelJS } = await import('exceljs');
    const wb = new ExcelJS.Workbook();
    for (const sheet of sheets) {
      const ws = wb.addWorksheet(sheet.name.slice(0, 31));
      if (sheet.rows.length > 0) {
        ws.columns = Object.keys(sheet.rows[0]).map(key => ({ header: key, key, width: Math.min(Math.max(key.length + 4, 14), 60) }));
        ws.getRow(1).font = { bold: true };
        sheet.rows.forEach(row => ws.addRow(neutralizeFormula(row)));
      }
    }

    const buffer = await wb.xlsx.writeBuffer();
    downloadBlob(
      new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      `${filename}.xlsx`
    );
  } catch (error) {
    logger.error('Error exporting to Excel:', error);
    throw new Error('Failed to export data to Excel');
  }
}

/**
 * Format project data for export
 * @param projects - Array of ProjectSummary objects
 * @returns Formatted data for export
 */
export function formatProjectDataForExport(projects: ProjectSummary[]): ExportRow[] {
  return projects.map(project => ({
    Référence: project.dao.reference || '-',
    "Titre de l'appel d'offres": project.name,
    Projet: project.projectMaster?.title || '-',
    Initiateur: project.initiator.name,
    "Rôle de l'initiateur": project.initiator.role ? getRoleFullName(project.initiator.role as UserRole) : '-',
    Direction: project.directionAbbreviation || '-',
    Division: project.divisionAbbreviation || '-',
    'Étape actuelle': STAGE_DISPLAY_NAMES[project.stage as ProjectStage] ?? project.stage,
    // who holds it now and for how long (SIGAO-API DossierHold): working days, the legal window by its end
    Chez: project.followUp?.holders.map(h => h.label).join(', ') || '-',
    'Attente (jours ouvrés)': project.followUp?.holders.length
      ? Math.max(...project.followUp.holders.filter(h => h.kind !== 'legal').map(h => h.workingDays), 0)
      : '-',
    'Délai à l’étape': project.followUp?.holders.length ? LEVEL_LABELS[project.followUp.level] : '-',
    'Arrivé à l’étape le': project.followUp?.stageEnteredAt ? formatDay(project.followUp.stageEnteredAt) : '-',
    'Dernière action': project.lastAction
      ? `${actionLabel(project.lastAction.action)} (${formatDay(project.lastAction.at)})`
      : '-',
    'Date prévue pour le lancement': project.dao.expectedLaunchDate
      ? formatDateTime(project.dao.expectedLaunchDate, 'dd/MM/yyyy', false)
      : '-',
    'Nombre de documents': project.dao.documentsCount,
    'Budget (MAD)': project.dao.estimatedBudget.toLocaleString('fr-FR'),
    'Date de création': project.createdAt ? new Date(project.createdAt).toLocaleDateString('fr-FR') : '-',
  }));
}

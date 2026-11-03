import { ProjectSummary } from '@/models/project';
import { formatDateTime } from '@/lib/formatDateTime';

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

/**
 * Export data to CSV format
 * @param data - Array of objects to export
 * @param filename - Name of the exported file (without extension)
 */
export function exportToCSV(data: any[], filename: string): void {
  try {
    // Import json-2-csv dynamically to avoid server-side issues
    const json2csv = require('json-2-csv');

    // Convert data to CSV
    const csv = json2csv.json2csv(neutralizeFormula(data));

    // Create blob and download
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${filename}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch (error) {
    console.error('Error exporting to CSV:', error);
    throw new Error('Failed to export data to CSV');
  }
}

/**
 * Export data to Excel format
 * @param data - Array of objects to export
 * @param filename - Name of the exported file (without extension)
 */
export function exportToExcel(data: any[], filename: string): void {
  import('exceljs')
    .then(({ default: ExcelJS }) => {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Data');

      if (data.length > 0) {
        ws.columns = Object.keys(data[0]).map(key => ({ header: key, key }));
        data.forEach(row => ws.addRow(row));
      }

      wb.xlsx.writeBuffer().then(buffer => {
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${filename}.xlsx`;
        link.click();
        URL.revokeObjectURL(url);
      });
    })
    .catch(error => {
      console.error('Error exporting to Excel:', error);
      throw new Error('Failed to export data to Excel');
    });
}

/**
 * Format project data for export
 * @param projects - Array of ProjectSummary objects
 * @returns Formatted data for export
 */
export function formatProjectDataForExport(projects: ProjectSummary[]): any[] {
  return projects.map(project => ({
    Référence: project.dao.reference || '-',
    "Titre de l'appel d'offres": project.name,
    Projet: project.projectMaster?.title || '-',
    Initiateur: project.initiator.name,
    "Rôle de l'initiateur": project.initiator.role || '-',
    Direction: project.directionAbbreviation || '-',
    Division: project.divisionAbbreviation || '-',
    'Étape Actuelle': project.stage,
    'Date prévue pour le lancement': project.dao.expectedLaunchDate
      ? formatDateTime(project.dao.expectedLaunchDate, 'dd/MM/yyyy', false)
      : '-',
    'Nombre de Documents': project.dao.documentsCount,
    'Budget (MAD)': project.dao.estimatedBudget.toLocaleString('fr-FR'),
    'Date de Création': project.createdAt ? new Date(project.createdAt).toLocaleDateString('fr-FR') : '-',
  }));
}

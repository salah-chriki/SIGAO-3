import { ProjectSummary } from '@/models/project';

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
    const csv = json2csv.json2csv(data);
    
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
  try {
    // Dynamically import xlsx to avoid server-side issues
    import('xlsx').then(({ utils, writeFile }) => {
      // Create worksheet
      const ws = utils.json_to_sheet(data);
      
      // Create workbook
      const wb = utils.book_new();
      utils.book_append_sheet(wb, ws, 'Data');
      
      // Export to file
      writeFile(wb, `${filename}.xlsx`);
    }).catch(error => {
      console.error('Error loading xlsx library:', error);
      throw new Error('Failed to load Excel export library');
    });
  } catch (error) {
    console.error('Error exporting to Excel:', error);
    throw new Error('Failed to export data to Excel');
  }
}

/**
 * Format project data for export
 * @param projects - Array of ProjectSummary objects
 * @returns Formatted data for export
 */
export function formatProjectDataForExport(projects: ProjectSummary[]): any[] {
  return projects.map(project => ({
    'Référence': project.dao.reference || '-',
    'Titre de l\'appel d\'offres': project.name,
    'Projet': project.projectMaster?.title || '-',
    'Initiateur': project.initiator.name,
    'Rôle de l\'initiateur': project.initiator.role || '-',
    'Direction': project.directionAbbreviation || '-',
    'Division': project.divisionAbbreviation || '-',
    'Étape Actuelle': project.stage,
    'Date prévue pour le lancement': project.dao.expectedLaunchDate 
      ? new Date(project.dao.expectedLaunchDate).toLocaleDateString('fr-FR') 
      : '-',
    'Nombre de Documents': project.dao.documentsCount,
    'Budget (MAD)': project.dao.estimatedBudget.toLocaleString('fr-FR'),
    'Date de Création': project.createdAt 
      ? new Date(project.createdAt).toLocaleDateString('fr-FR') 
      : '-'
  }));
}
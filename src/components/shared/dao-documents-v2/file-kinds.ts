/** File formats of DAO pieces: mostly Word and Excel (phase 3 §6). */
export type FileKind = 'pdf' | 'word' | 'excel' | 'legacy-word' | 'legacy-excel' | 'image' | 'other';

export function kindOf(name: string, mime?: string): FileKind {
  const n = name.toLowerCase();
  if (n.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
  if (n.endsWith('.docx')) return 'word';
  if (n.endsWith('.xlsx')) return 'excel';
  if (n.endsWith('.doc') || mime === 'application/msword') return 'legacy-word';
  if (n.endsWith('.xls') || mime === 'application/vnd.ms-excel') return 'legacy-excel';
  if (/\.(png|jpe?g|gif)$/.test(n) || mime?.startsWith('image/')) return 'image';
  if (mime?.includes('wordprocessingml')) return 'word';
  if (mime?.includes('spreadsheetml')) return 'excel';
  return 'other';
}

export const KIND_LABEL: Record<FileKind, string> = {
  pdf: 'PDF',
  word: 'Word',
  excel: 'Excel',
  'legacy-word': 'Word 97-2003',
  'legacy-excel': 'Excel 97-2003',
  image: 'Image',
  other: 'Fichier',
};

/** Shown in the page; the others are read by downloading them (decision 9). */
export const canPreview = (kind: FileKind) => kind !== 'legacy-word' && kind !== 'legacy-excel' && kind !== 'other';

export const isLegacy = (kind: FileKind) => kind === 'legacy-word' || kind === 'legacy-excel';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** What the upload input accepts (same list as the existing uploader). */
export const ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function formatSize(bytes?: number): string {
  if (!bytes && bytes !== 0) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

export function formatDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d
    .toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    .replace(',', '');
}

const ACCEPTED_EXTENSIONS = ['.pdf', '.doc', '.docx', '.xls', '.xlsx'];

/**
 * Why a file can't be sent, or null. Checked before sending (a dropped file skips the picker's filter, and a refusal
 * after a 10 Mo transfer is a long wait for nothing); the API checks the same things (FileStorageService).
 */
export function fileProblem(file: { name: string; size: number }): string | null {
  const name = file.name.toLowerCase();
  if (!ACCEPTED_EXTENSIONS.some(ext => name.endsWith(ext)))
    return 'Format non accepté. Envoyez un fichier PDF, Word (.doc, .docx) ou Excel (.xls, .xlsx).';
  if (file.size === 0) return 'Le fichier est vide (0 octet).';
  if (file.size > MAX_FILE_BYTES) return `Fichier trop volumineux : ${formatSize(file.size)} (maximum 10 Mo).`;
  if (file.name.length > 255) return 'Le nom du fichier est trop long (255 caractères au plus).';
  return null;
}

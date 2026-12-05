export interface Department {
  id: string;
  shortName: string;
  name: string;
  faculty: string;
}

export const DEPARTMENTS: Department[] = [
  { id: 'cse', shortName: 'CSE', name: 'Computer Science & Engineering', faculty: 'Computing' },
  {
    id: 'cse-aiml',
    shortName: 'CSE (AI & ML)',
    name: 'CSE — Artificial Intelligence & Machine Learning',
    faculty: 'Computing',
  },
  {
    id: 'aiml',
    shortName: 'AI & ML',
    name: 'Artificial Intelligence & Machine Learning',
    faculty: 'Computing',
  },
  { id: 'ds', shortName: 'DS', name: 'Data Science', faculty: 'Computing' },
  {
    id: 'aids',
    shortName: 'AI & DS',
    name: 'Artificial Intelligence & Data Science',
    faculty: 'Computing',
  },
  { id: 'cyber', shortName: 'CYBER', name: 'Cyber Security', faculty: 'Computing' },
  { id: 'cloud', shortName: 'CLOUD', name: 'Cloud Computing', faculty: 'Computing' },
  { id: 'it', shortName: 'IT', name: 'Information Technology', faculty: 'Computing' },
  { id: 'ece', shortName: 'ECE', name: 'Electronics & Communication', faculty: 'Electronics' },
  { id: 'eee', shortName: 'EEE', name: 'Electrical & Electronics', faculty: 'Electrical' },
  { id: 'mech', shortName: 'MECH', name: 'Mechanical Engineering', faculty: 'Core Engineering' },
  { id: 'civil', shortName: 'CIVIL', name: 'Civil Engineering', faculty: 'Core Engineering' },
  { id: 'mba', shortName: 'MBA', name: 'Management Studies', faculty: 'Business' },
];

export const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export type MaterialCategory = 'assignment' | 'record' | 'observation' | 'seminar' | 'notes';

export interface CategoryMeta {
  id: MaterialCategory;
  label: string;
  pluralLabel: string;
  shortLabel: string;
  supportsNumber: boolean;
  numberLabel: string;
}

export const MATERIAL_CATEGORIES: CategoryMeta[] = [
  {
    id: 'assignment',
    label: 'Assignment',
    pluralLabel: 'Assignments',
    shortLabel: 'Assignment',
    supportsNumber: true,
    numberLabel: 'Assignment Number',
  },
  {
    id: 'record',
    label: 'Lab Record',
    pluralLabel: 'Lab Records',
    shortLabel: 'Record',
    supportsNumber: true,
    numberLabel: 'Record Number',
  },
  {
    id: 'observation',
    label: 'Observation',
    pluralLabel: 'Observations',
    shortLabel: 'Observation',
    supportsNumber: true,
    numberLabel: 'Observation Number',
  },
  {
    id: 'seminar',
    label: 'Seminar',
    pluralLabel: 'Seminars',
    shortLabel: 'Seminar',
    supportsNumber: false,
    numberLabel: 'Seminar Number',
  },
  {
    id: 'notes',
    label: 'Study Notes',
    pluralLabel: 'Study Notes',
    shortLabel: 'Notes',
    supportsNumber: false,
    numberLabel: 'Unit Number',
  },
];

export const MAX_FILE_SIZE_BYTES = 99 * 1024 * 1024; // 99 MB (103,809,024 bytes)
export const MAX_FILE_SIZE_MB = 99;

// Blueprint validation constants synced verbatim with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  displayNameMax: 80,
  emailMax: 120,
  phoneMin: 7,
  phoneMax: 20,
  phonePattern: /^\+?[0-9\-\s]{7,20}$/,
  subjectNameMin: 2,
  subjectNameMax: 120,
  subjectCodeMax: 24,
  seminarNameMax: 120,
  materialTitleMin: 2,
  materialTitleMax: 160,
  materialDescMax: 500,
  fileNameMax: 200,
  assignmentNumberMax: 99,
};

export function getDepartmentById(id: string): Department {
  return DEPARTMENTS.find((d) => d.id === id) ?? DEPARTMENTS[0];
}

export function getCategoryMeta(id: MaterialCategory): CategoryMeta {
  return MATERIAL_CATEGORIES.find((c) => c.id === id) ?? MATERIAL_CATEGORIES[0];
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 10 ? 1 : 2)} MB`;
}

export function formatRelativeDate(date: Date | null): string {
  if (!date) return 'Just now';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function getFileExtensionLabel(fileName: string, mimeType: string): string {
  const parts = fileName.split('.');
  if (parts.length > 1) {
    return parts[parts.length - 1].toUpperCase().slice(0, 5);
  }
  if (mimeType.includes('pdf')) return 'PDF';
  if (mimeType.includes('image')) return 'IMG';
  return 'FILE';
}

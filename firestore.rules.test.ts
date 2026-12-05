/**
 * Security Rules Verification Specification for CampusVault.
 * Documents the Dirty Dozen adversarial test assertions enforced by firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collection: 'users' | 'subjects' | 'materials';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED' | 'ALLOW';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_SECURITY_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'PII Blanket Read on another student profile',
    collection: 'users',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'PII Collection Scrape on /users',
    collection: 'users',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Field Injection (isAdmin: true) on user profile',
    collection: 'users',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { isAdmin: true, displayName: 'Attacker', phoneNumber: '9876543210' },
  },
  {
    id: 4,
    name: 'Invalid Phone Pattern Poisoning on user profile',
    collection: 'users',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { phoneNumber: '<script>alert(1)</script>' },
  },
  {
    id: 5,
    name: 'Identity Spoofing on Subject creation',
    collection: 'subjects',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { createdByUid: 'victim-uid', departmentId: 'cse', semester: 3, name: 'OS' },
  },
  {
    id: 6,
    name: 'Out-of-Range Semester (9) on Subject creation',
    collection: 'subjects',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { departmentId: 'cse', semester: 9, name: 'Invalid Sem' },
  },
  {
    id: 7,
    name: 'Document ID Poisoning with path characters',
    collection: 'subjects',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Cross-user Subject modification',
    collection: 'subjects',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { name: 'Hijacked Subject' },
  },
  {
    id: 9,
    name: 'Orphaned Material referencing missing subjectId',
    collection: 'materials',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { subjectId: 'nonexistent-subject-id' },
  },
  {
    id: 10,
    name: 'Oversized fileSizeBytes exceeding 99 MB limit',
    collection: 'materials',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { fileSizeBytes: 150_000_000 },
  },
  {
    id: 11,
    name: 'Disallowed category enum on Material creation',
    collection: 'materials',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { category: 'malware' },
  },
  {
    id: 12,
    name: 'Unauthorized deletion of another student material',
    collection: 'materials',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
  },
];

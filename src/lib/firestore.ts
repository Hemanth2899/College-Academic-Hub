import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { FIELD_LIMITS, MAX_FILE_SIZE_BYTES, type MaterialCategory } from './constants';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phoneNumber: string;
  defaultDepartment: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface SubjectRecord {
  id: string;
  departmentId: string;
  semester: number;
  name: string;
  code: string;
  seminarName: string;
  createdByUid: string;
  createdByName: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface MaterialRecord {
  id: string;
  departmentId: string;
  semester: number;
  subjectId: string;
  subjectName: string;
  seminarName: string;
  category: MaterialCategory;
  assignmentNumber: number;
  title: string;
  description: string;
  fileId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadedByUid: string;
  uploadedByName: string;
  createdAt: Date | null;
}

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) {
    return value.toDate();
  }
  return null;
}

function generateSafeId(prefix: string): string {
  const random = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  return `${prefix}_${random}`;
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid || uid),
      displayName: String(d.displayName || ''),
      email: String(d.email || ''),
      phoneNumber: String(d.phoneNumber || ''),
      defaultDepartment: String(d.defaultDepartment || 'cse'),
      createdAt: toDate(d.createdAt),
      updatedAt: toDate(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(input: {
  uid: string;
  displayName: string;
  email: string;
  phoneNumber: string;
  defaultDepartment: string;
  isNew: boolean;
}): Promise<void> {
  const path = `users/${input.uid}`;
  const cleanName = input.displayName.trim().slice(0, FIELD_LIMITS.displayNameMax) || 'Student';
  const cleanEmail = input.email.trim().slice(0, FIELD_LIMITS.emailMax);
  const cleanPhone = input.phoneNumber.trim().slice(0, FIELD_LIMITS.phoneMax);
  if (!FIELD_LIMITS.phonePattern.test(cleanPhone)) {
    throw new Error('Please enter a valid 7 to 20 digit college phone number.');
  }

  try {
    const ref = doc(db, 'users', input.uid);
    if (input.isNew) {
      await setDoc(ref, {
        uid: input.uid,
        displayName: cleanName,
        email: cleanEmail,
        phoneNumber: cleanPhone,
        defaultDepartment: input.defaultDepartment,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: cleanName,
        email: cleanEmail,
        phoneNumber: cleanPhone,
        defaultDepartment: input.defaultDepartment,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, input.isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function listSubjectsByDepartment(departmentId: string): Promise<SubjectRecord[]> {
  const path = 'subjects';
  try {
    const q = query(
      collection(db, 'subjects'),
      where('departmentId', '==', departmentId),
      limit(200),
    );
    const snap = await getDocs(q);
    const results: SubjectRecord[] = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        departmentId: String(d.departmentId || departmentId),
        semester: Number(d.semester || 1),
        name: String(d.name || ''),
        code: String(d.code || ''),
        seminarName: String(d.seminarName || ''),
        createdByUid: String(d.createdByUid || ''),
        createdByName: String(d.createdByName || 'Student'),
        createdAt: toDate(d.createdAt),
        updatedAt: toDate(d.updatedAt),
      };
    });
    results.sort((a, b) => a.name.localeCompare(b.name));
    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getSubjectById(subjectId: string): Promise<SubjectRecord | null> {
  const path = `subjects/${subjectId}`;
  try {
    const snap = await getDoc(doc(db, 'subjects', subjectId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      id: snap.id,
      departmentId: String(d.departmentId || 'cse'),
      semester: Number(d.semester || 1),
      name: String(d.name || ''),
      code: String(d.code || ''),
      seminarName: String(d.seminarName || ''),
      createdByUid: String(d.createdByUid || ''),
      createdByName: String(d.createdByName || 'Student'),
      createdAt: toDate(d.createdAt),
      updatedAt: toDate(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createSubject(input: {
  departmentId: string;
  semester: number;
  name: string;
  code: string;
  seminarName: string;
  createdByName: string;
}): Promise<SubjectRecord> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in before adding a subject.');
  }

  const cleanName = input.name.trim().slice(0, FIELD_LIMITS.subjectNameMax);
  if (cleanName.length < FIELD_LIMITS.subjectNameMin) {
    throw new Error('Subject name must be at least 2 characters.');
  }

  const cleanCode = input.code.trim().toUpperCase().slice(0, FIELD_LIMITS.subjectCodeMax);
  const cleanSeminar = input.seminarName.trim().slice(0, FIELD_LIMITS.seminarNameMax);
  const cleanCreatorName =
    input.createdByName.trim().slice(0, FIELD_LIMITS.displayNameMax) || 'Student';

  const id = generateSafeId('sub');
  const path = `subjects/${id}`;

  try {
    await setDoc(doc(db, 'subjects', id), {
      departmentId: input.departmentId,
      semester: Math.min(8, Math.max(1, Math.trunc(input.semester))),
      name: cleanName,
      code: cleanCode,
      seminarName: cleanSeminar,
      createdByUid: user.uid,
      createdByName: cleanCreatorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id,
      departmentId: input.departmentId,
      semester: Math.min(8, Math.max(1, Math.trunc(input.semester))),
      name: cleanName,
      code: cleanCode,
      seminarName: cleanSeminar,
      createdByUid: user.uid,
      createdByName: cleanCreatorName,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

function mapMaterialDoc(id: string, d: Record<string, unknown>): MaterialRecord {
  return {
    id,
    departmentId: String(d.departmentId || 'cse'),
    semester: Number(d.semester || 1),
    subjectId: String(d.subjectId || ''),
    subjectName: String(d.subjectName || ''),
    seminarName: String(d.seminarName || ''),
    category: (d.category as MaterialCategory) || 'assignment',
    assignmentNumber: Number(d.assignmentNumber || 0),
    title: String(d.title || ''),
    description: String(d.description || ''),
    fileId: String(d.fileId || ''),
    fileName: String(d.fileName || ''),
    mimeType: String(d.mimeType || 'application/octet-stream'),
    fileSizeBytes: Number(d.fileSizeBytes || 0),
    uploadedByUid: String(d.uploadedByUid || ''),
    uploadedByName: String(d.uploadedByName || 'Student'),
    createdAt: toDate(d.createdAt),
  };
}

export async function listMaterialsByDepartment(departmentId: string): Promise<MaterialRecord[]> {
  const path = 'materials';
  try {
    const q = query(
      collection(db, 'materials'),
      where('departmentId', '==', departmentId),
      limit(250),
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((docSnap) => mapMaterialDoc(docSnap.id, docSnap.data()));
    list.sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listRecentMaterials(): Promise<MaterialRecord[]> {
  const path = 'materials';
  try {
    const q = query(collection(db, 'materials'), orderBy('createdAt', 'desc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => mapMaterialDoc(docSnap.id, docSnap.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listMyMaterials(uid: string): Promise<MaterialRecord[]> {
  const path = 'materials';
  try {
    const q = query(
      collection(db, 'materials'),
      where('uploadedByUid', '==', uid),
      limit(100),
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((docSnap) => mapMaterialDoc(docSnap.id, docSnap.data()));
    list.sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createMaterial(input: {
  departmentId: string;
  semester: number;
  subjectId: string;
  subjectName: string;
  seminarName: string;
  category: MaterialCategory;
  assignmentNumber: number;
  title: string;
  description: string;
  fileId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadedByName: string;
}): Promise<MaterialRecord> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to upload study materials.');
  }

  if (input.fileSizeBytes < 1 || input.fileSizeBytes > MAX_FILE_SIZE_BYTES) {
    throw new Error('File size must be between 1 byte and 99 MB.');
  }

  const cleanTitle = input.title.trim().slice(0, FIELD_LIMITS.materialTitleMax);
  if (cleanTitle.length < FIELD_LIMITS.materialTitleMin) {
    throw new Error('Material title must be at least 2 characters.');
  }

  const cleanDesc = input.description.trim().slice(0, FIELD_LIMITS.materialDescMax);
  const cleanSeminar = input.seminarName.trim().slice(0, FIELD_LIMITS.seminarNameMax);
  const cleanSubjectName = input.subjectName.trim().slice(0, FIELD_LIMITS.subjectNameMax);
  const cleanFileName = input.fileName.trim().slice(0, FIELD_LIMITS.fileNameMax);
  const cleanUploader =
    input.uploadedByName.trim().slice(0, FIELD_LIMITS.displayNameMax) || 'Student';
  const safeNum = Math.min(FIELD_LIMITS.assignmentNumberMax, Math.max(0, Math.trunc(input.assignmentNumber)));

  const id = generateSafeId('mat');
  const path = `materials/${id}`;

  try {
    await setDoc(doc(db, 'materials', id), {
      departmentId: input.departmentId,
      semester: Math.min(8, Math.max(1, Math.trunc(input.semester))),
      subjectId: input.subjectId,
      subjectName: cleanSubjectName,
      seminarName: cleanSeminar,
      category: input.category,
      assignmentNumber: safeNum,
      title: cleanTitle,
      description: cleanDesc,
      fileId: input.fileId,
      fileName: cleanFileName,
      mimeType: input.mimeType.slice(0, 120),
      fileSizeBytes: Math.trunc(input.fileSizeBytes),
      uploadedByUid: user.uid,
      uploadedByName: cleanUploader,
      createdAt: serverTimestamp(),
    });

    return {
      id,
      departmentId: input.departmentId,
      semester: Math.min(8, Math.max(1, Math.trunc(input.semester))),
      subjectId: input.subjectId,
      subjectName: cleanSubjectName,
      seminarName: cleanSeminar,
      category: input.category,
      assignmentNumber: safeNum,
      title: cleanTitle,
      description: cleanDesc,
      fileId: input.fileId,
      fileName: cleanFileName,
      mimeType: input.mimeType.slice(0, 120),
      fileSizeBytes: Math.trunc(input.fileSizeBytes),
      uploadedByUid: user.uid,
      uploadedByName: cleanUploader,
      createdAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMaterialRecord(materialId: string): Promise<void> {
  const path = `materials/${materialId}`;
  try {
    await deleteDoc(doc(db, 'materials', materialId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

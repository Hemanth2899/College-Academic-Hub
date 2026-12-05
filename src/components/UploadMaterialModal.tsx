import React, { useEffect, useRef, useState } from 'react';
import { FileUp, FolderPlus, Upload, X } from 'lucide-react';
import {
  DEPARTMENTS,
  FIELD_LIMITS,
  formatBytes,
  getCategoryMeta,
  MATERIAL_CATEGORIES,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
  SEMESTERS,
  type MaterialCategory,
} from '../lib/constants';
import { uploadFileToVault } from '../lib/filesApi';
import {
  createMaterial,
  createSubject,
  listSubjectsByDepartment,
  type MaterialRecord,
  type SubjectRecord,
} from '../lib/firestore';

interface UploadMaterialModalProps {
  open: boolean;
  mode: 'upload' | 'subject-only';
  onClose: () => void;
  initialDepartmentId: string;
  initialSemester: number;
  initialSubjectId?: string | null;
  uploaderDisplayName: string;
  onSubjectCreated: (subject: SubjectRecord) => void;
  onMaterialShared: (material: MaterialRecord, subject: SubjectRecord) => void;
}

export function UploadMaterialModal({
  open,
  mode,
  onClose,
  initialDepartmentId,
  initialSemester,
  initialSubjectId,
  uploaderDisplayName,
  onSubjectCreated,
  onMaterialShared,
}: UploadMaterialModalProps) {
  const [departmentId, setDepartmentId] = useState(initialDepartmentId);
  const [semester, setSemester] = useState(initialSemester);
  const [deptSubjects, setDeptSubjects] = useState<SubjectRecord[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(false);

  const [subjectMode, setSubjectMode] = useState<'existing' | 'new'>('existing');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectCode, setNewSubjectCode] = useState('');
  const [seminarName, setSeminarName] = useState('');

  // Material fields
  const [category, setCategory] = useState<MaterialCategory>('assignment');
  const [assignmentNumber, setAssignmentNumber] = useState<number>(1);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setDepartmentId(initialDepartmentId);
    setSemester(initialSemester);
    setSelectedSubjectId(initialSubjectId || '');
    setSubjectMode(mode === 'subject-only' ? 'new' : initialSubjectId ? 'existing' : 'existing');
    setNewSubjectName('');
    setNewSubjectCode('');
    setSeminarName('');
    setCategory('assignment');
    setAssignmentNumber(1);
    setTitle('');
    setDescription('');
    setSelectedFile(null);
    setUploadPercent(0);
    setUploadedBytes(0);
    setErrorMsg(null);
  }, [open, mode, initialDepartmentId, initialSemester, initialSubjectId]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoadingSubjects(true);
    listSubjectsByDepartment(departmentId)
      .then((list) => {
        if (!active) return;
        setDeptSubjects(list);
      })
      .catch(() => {
        if (active) setDeptSubjects([]);
      })
      .finally(() => {
        if (active) setLoadingSubjects(false);
      });
    return () => {
      active = false;
    };
  }, [open, departmentId]);

  const semesterSubjects = deptSubjects.filter((s) => s.semester === semester);

  useEffect(() => {
    if (!open || mode === 'subject-only') return;
    if (semesterSubjects.length === 0) {
      setSubjectMode('new');
      setSelectedSubjectId('');
    } else if (!selectedSubjectId || !semesterSubjects.some((s) => s.id === selectedSubjectId)) {
      if (initialSubjectId && semesterSubjects.some((s) => s.id === initialSubjectId)) {
        setSelectedSubjectId(initialSubjectId);
        setSubjectMode('existing');
      } else {
        setSelectedSubjectId(semesterSubjects[0].id);
      }
    }
  }, [open, mode, semester, deptSubjects.length, selectedSubjectId, initialSubjectId]);

  if (!open) return null;

  const activeCategoryMeta = getCategoryMeta(category);

  const handleFilePicked = (file: File | null) => {
    setErrorMsg(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMsg(
        `Selected file is ${formatBytes(file.size)}, which exceeds the ${MAX_FILE_SIZE_MB} MB limit.`,
      );
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) {
      const stripped = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setTitle(stripped.slice(0, FIELD_LIMITS.materialTitleMax));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const creatingSubject = mode === 'subject-only' || subjectMode === 'new';

    if (creatingSubject && newSubjectName.trim().length < FIELD_LIMITS.subjectNameMin) {
      setErrorMsg('Please enter a subject name (at least 2 characters).');
      return;
    }

    if (!creatingSubject && !selectedSubjectId) {
      setErrorMsg('Please select a subject or create a new one.');
      return;
    }

    if (mode === 'upload' && !selectedFile) {
      setErrorMsg('Please select a file (up to 99 MB) to share.');
      return;
    }

    setSubmitting(true);
    setUploadPercent(0);
    setUploadedBytes(0);

    try {
      let targetSubject: SubjectRecord;
      if (creatingSubject) {
        targetSubject = await createSubject({
          departmentId,
          semester,
          name: newSubjectName.trim(),
          code: newSubjectCode.trim(),
          seminarName: seminarName.trim(),
          createdByName: uploaderDisplayName,
        });
        onSubjectCreated(targetSubject);
      } else {
        const found = semesterSubjects.find((s) => s.id === selectedSubjectId);
        if (!found) {
          throw new Error('Selected subject was not found. Please select again.');
        }
        targetSubject = found;
      }

      if (mode === 'subject-only') {
        onClose();
        return;
      }

      // Stream binary file (up to 99 MB) to backend file vault
      const uploaded = await uploadFileToVault(selectedFile!, (pct, loaded) => {
        setUploadPercent(pct);
        setUploadedBytes(loaded);
      });

      const resolvedNumber = activeCategoryMeta.supportsNumber ? assignmentNumber : 0;
      const fallbackTitle =
        resolvedNumber > 0
          ? `${activeCategoryMeta.shortLabel} ${resolvedNumber}`
          : uploaded.fileName;

      const material = await createMaterial({
        departmentId,
        semester,
        subjectId: targetSubject.id,
        subjectName: targetSubject.name,
        seminarName: seminarName.trim() || targetSubject.seminarName || '',
        category,
        assignmentNumber: resolvedNumber,
        title: title.trim() || fallbackTitle,
        description: description.trim(),
        fileId: uploaded.fileId,
        fileName: uploaded.fileName,
        mimeType: uploaded.mimeType,
        fileSizeBytes: uploaded.fileSizeBytes,
        uploadedByName: uploaderDisplayName,
      });

      onMaterialShared(material, targetSubject);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl my-8 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="upload-modal-title" className="font-display text-lg font-bold text-slate-900">
              {mode === 'subject-only' ? 'Add New Subject' : 'Upload & Share Study Material'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {mode === 'subject-only'
                ? 'Organize a subject under your department and semester.'
                : `Shared files up to ${MAX_FILE_SIZE_MB} MB become instantly visible to classmates.`}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {errorMsg && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {errorMsg}
            </div>
          )}

          {/* Step 1: Department + Semester */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Department</span>
              <select
                value={departmentId}
                disabled={submitting}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              >
                {DEPARTMENTS.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.shortName} — {dept.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Semester (1 – 8)</span>
              <select
                value={semester}
                disabled={submitting}
                onChange={(e) => setSemester(Number(e.target.value))}
                className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              >
                {SEMESTERS.map((sem) => (
                  <option key={sem} value={sem}>
                    Semester {sem}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Step 2: Subject selection or creation */}
          <div className="space-y-3 pt-1 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">Subject</span>
              {mode === 'upload' && semesterSubjects.length > 0 && (
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                  <button
                    type="button"
                    onClick={() => setSubjectMode('existing')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                      subjectMode === 'existing'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Existing ({semesterSubjects.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubjectMode('new')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                      subjectMode === 'new'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    + New Subject
                  </button>
                </div>
              )}
            </div>

            {mode === 'upload' && subjectMode === 'existing' && semesterSubjects.length > 0 ? (
              <select
                value={selectedSubjectId}
                disabled={submitting || loadingSubjects}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              >
                {semesterSubjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                    {sub.code ? ` (${sub.code})` : ''}
                    {sub.seminarName ? ` — ${sub.seminarName}` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="sm:col-span-2 block space-y-1">
                    <span className="text-xs text-slate-600">Subject Name</span>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.subjectNameMax}
                      value={newSubjectName}
                      disabled={submitting}
                      onChange={(e) => setNewSubjectName(e.target.value)}
                      placeholder="e.g., Data Structures & Algorithms"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-600">Code (optional)</span>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.subjectCodeMax}
                      value={newSubjectCode}
                      disabled={submitting}
                      onChange={(e) => setNewSubjectCode(e.target.value)}
                      placeholder="CS301"
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs text-slate-600">
                    Seminar / Track this subject belongs to (optional)
                  </span>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.seminarNameMax}
                    value={seminarName}
                    disabled={submitting}
                    onChange={(e) => setSeminarName(e.target.value)}
                    placeholder="e.g., Core Computing Seminar, Mini-Project Track"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </label>
              </div>
            )}
          </div>

          {mode === 'upload' && (
            <>
              {/* Step 3: Material Category + Number (1, 2, 3, 4, 5...) */}
              <div className="space-y-3 pt-1 border-t border-slate-100">
                <span className="block text-xs font-medium text-slate-700">Material Type</span>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {MATERIAL_CATEGORIES.map((cat) => {
                    const active = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        disabled={submitting}
                        onClick={() => setCategory(cat.id)}
                        className={`px-2 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-blue-50 border-[#1D4ED8] text-[#1D4ED8]'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>

                {activeCategoryMeta.supportsNumber && (
                  <div className="space-y-1.5">
                    <span className="block text-xs text-slate-600">
                      {activeCategoryMeta.numberLabel}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((num) => (
                        <button
                          key={num}
                          type="button"
                          disabled={submitting}
                          onClick={() => setAssignmentNumber(num)}
                          className={`px-3 py-1.5 text-xs font-mono tabular-nums font-medium rounded-lg border transition-colors cursor-pointer ${
                            assignmentNumber === num
                              ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {activeCategoryMeta.shortLabel} {num}
                        </button>
                      ))}
                      <input
                        type="number"
                        min={1}
                        max={FIELD_LIMITS.assignmentNumberMax}
                        value={assignmentNumber}
                        disabled={submitting}
                        onChange={(e) =>
                          setAssignmentNumber(
                            Math.min(
                              FIELD_LIMITS.assignmentNumberMax,
                              Math.max(1, Number(e.target.value) || 1),
                            ),
                          )
                        }
                        aria-label="Custom number"
                        className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Step 4: Title, Seminar Tag, Notes, and File Upload */}
              <div className="space-y-3 pt-1 border-t border-slate-100">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Document Title</span>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.materialTitleMax}
                    value={title}
                    disabled={submitting}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={`e.g., ${activeCategoryMeta.shortLabel} ${activeCategoryMeta.supportsNumber ? assignmentNumber : ''} — Trees & Graph Traversal`}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-slate-600">Notes for Classmates (optional)</span>
                  <textarea
                    rows={2}
                    maxLength={FIELD_LIMITS.materialDescMax}
                    value={description}
                    disabled={submitting}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Submission deadline, unit numbers, or lab experiment details..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </label>

                {/* File drop zone */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-700">
                    Attach File (Max {MAX_FILE_SIZE_MB} MB)
                  </span>
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (submitting) return;
                      const dropped = e.dataTransfer.files?.[0] || null;
                      handleFilePicked(dropped);
                    }}
                    onClick={() => !submitting && fileInputRef.current?.click()}
                    className="border border-dashed border-slate-300 hover:border-[#1D4ED8] bg-slate-50/70 rounded-xl p-5 text-center transition-colors cursor-pointer"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.md,.json,.png,.jpg,.jpeg,.webp,.gif,.zip,.rar,.7z,.c,.cpp,.java,.py"
                      onChange={(e) => handleFilePicked(e.target.files?.[0] || null)}
                    />
                    {selectedFile ? (
                      <div className="space-y-1">
                        <p className="text-sm font-medium text-slate-900 truncate px-2">
                          {selectedFile.name}
                        </p>
                        <p className="text-xs font-mono tabular-nums text-slate-600">
                          {formatBytes(selectedFile.size)} of {MAX_FILE_SIZE_MB} MB max · Click to replace
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <FileUp className="w-6 h-6 text-slate-400 mx-auto" />
                        <p className="text-sm font-medium text-slate-700">
                          Click to choose a file or drag and drop here
                        </p>
                        <p className="text-xs text-slate-500">
                          PDF, DOCX, PPTX, XLSX, images, code, or ZIP up to {MAX_FILE_SIZE_MB} MB
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Live upload progress bar */}
                {submitting && selectedFile && (
                  <div className="space-y-1.5 bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">Uploading to CampusVault...</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {uploadPercent}% · {formatBytes(uploadedBytes)} / {formatBytes(selectedFile.size)}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#1D4ED8] transition-all duration-150"
                        style={{ width: `${uploadPercent}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {mode === 'subject-only' ? (
                <>
                  <FolderPlus className="w-4 h-4" />
                  <span>{submitting ? 'Creating Subject...' : 'Create Subject'}</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  <span>{submitting ? 'Sharing Material...' : 'Share Material'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

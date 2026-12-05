import { useState } from 'react';
import { Download, Eye, FileText, Link2, Search, Trash2, Upload } from 'lucide-react';
import {
  DEPARTMENTS,
  formatBytes,
  formatRelativeDate,
  getCategoryMeta,
  getDepartmentById,
  getFileExtensionLabel,
} from '../lib/constants';
import { getFileDownloadUrl } from '../lib/filesApi';
import type { MaterialRecord } from '../lib/firestore';

interface MaterialsFeedViewProps {
  mode: 'recent' | 'my-uploads';
  materials: MaterialRecord[];
  downloadStats: Record<string, number>;
  loading: boolean;
  isSignedIn: boolean;
  currentUserUid: string | null;
  onOpenAuth: () => void;
  onOpenUpload: () => void;
  onOpenSubjectLocation: (departmentId: string, semester: number, subjectId: string) => void;
  onPreviewMaterial: (material: MaterialRecord) => void;
  onDownloadMaterial: (material: MaterialRecord) => void;
  onCopyLink: (url: string, label: string) => void;
  onDeleteMaterial: (material: MaterialRecord) => Promise<void>;
}

export function MaterialsFeedView({
  mode,
  materials,
  downloadStats,
  loading,
  isSignedIn,
  currentUserUid,
  onOpenAuth,
  onOpenUpload,
  onOpenSubjectLocation,
  onPreviewMaterial,
  onDownloadMaterial,
  onCopyLink,
  onDeleteMaterial,
}: MaterialsFeedViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  if (mode === 'my-uploads' && !isSignedIn) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
        <div className="w-11 h-11 rounded-lg bg-slate-100 text-slate-500 mx-auto flex items-center justify-center">
          <FileText className="w-5 h-5" />
        </div>
        <div className="max-w-md mx-auto space-y-1.5">
          <h1 className="font-display text-lg font-semibold text-slate-900">
            Sign in to view your shared materials
          </h1>
          <p className="text-sm text-slate-600">
            Keep track of every assignment, lab record, observation sheet, and seminar deck you have uploaded for your classmates.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAuth}
          className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  const normalized = searchQuery.trim().toLowerCase();
  const filtered = materials.filter((mat) => {
    if (deptFilter !== 'all' && mat.departmentId !== deptFilter) return false;
    if (!normalized) return true;
    return (
      mat.title.toLowerCase().includes(normalized) ||
      mat.subjectName.toLowerCase().includes(normalized) ||
      mat.fileName.toLowerCase().includes(normalized) ||
      mat.seminarName.toLowerCase().includes(normalized)
    );
  });

  const handleConfirmDelete = async (material: MaterialRecord) => {
    setDeletingId(material.id);
    try {
      await onDeleteMaterial(material);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {mode === 'recent' ? 'Recent Campus Uploads' : 'My Uploaded Materials'}
          </h1>
          <p className="text-sm text-slate-600">
            {mode === 'recent'
              ? 'Latest assignments, lab records, observations, and seminars shared across all departments.'
              : 'Manage study files you have shared across semesters and copy links for classmates.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenUpload}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          <span>Upload Material</span>
        </button>
      </div>

      {/* Filter Row */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by title, subject, seminar, or filename..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
          />
        </div>
        <select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-[#1D4ED8]"
        >
          <option value="all">All Departments</option>
          {DEPARTMENTS.map((dept) => (
            <option key={dept.id} value={dept.id}>
              {dept.shortName} — {dept.name}
            </option>
          ))}
        </select>
      </div>

      {/* Results */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="p-5 animate-pulse space-y-2">
              <div className="h-4 w-1/3 bg-slate-200 rounded" />
              <div className="h-3.5 w-2/3 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="font-display text-base font-semibold text-slate-900">
            {mode === 'my-uploads'
              ? 'You have not uploaded any materials yet'
              : 'No matching materials found'}
          </p>
          <p className="text-sm text-slate-600">
            Upload your first assignment, lab record, or observation sheet up to 99 MB to start building the college vault.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
          {filtered.map((mat) => {
            const dept = getDepartmentById(mat.departmentId);
            const catMeta = getCategoryMeta(mat.category);
            const extLabel = getFileExtensionLabel(mat.fileName, mat.mimeType);
            const downloads = downloadStats[mat.fileId] || 0;
            const isOwner = Boolean(currentUserUid && currentUserUid === mat.uploadedByUid);
            const numberedLabel =
              mat.assignmentNumber > 0
                ? `${catMeta.shortLabel} ${mat.assignmentNumber}`
                : catMeta.label;
            const shareUrl = `${window.location.origin}/?dept=${encodeURIComponent(mat.departmentId)}&sem=${mat.semester}&subject=${encodeURIComponent(mat.subjectId)}`;

            return (
              <div
                key={mat.id}
                className="p-4 sm:px-5 sm:py-4 hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{dept.shortName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">Sem {mat.semester}</span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenSubjectLocation(mat.departmentId, mat.semester, mat.subjectId)
                      }
                      className="text-[#1D4ED8] hover:underline font-medium cursor-pointer"
                    >
                      {mat.subjectName}
                    </button>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-700 tabular-nums">{numberedLabel}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onPreviewMaterial(mat)}
                    className="font-display text-sm sm:text-base font-semibold text-slate-900 hover:text-[#1D4ED8] text-left transition-colors cursor-pointer block truncate max-w-full"
                  >
                    {mat.title}
                  </button>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span className="font-mono text-slate-700">{extLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatBytes(mat.fileSizeBytes)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Shared by {mat.uploadedByName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatRelativeDate(mat.createdAt)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {downloads} {downloads === 1 ? 'download' : 'downloads'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onCopyLink(shareUrl, 'Share link copied')}
                    aria-label="Copy link"
                    className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <Link2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onPreviewMaterial(mat)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View</span>
                  </button>
                  <a
                    href={getFileDownloadUrl(mat.fileId)}
                    download={mat.fileName}
                    onClick={() => onDownloadMaterial(mat)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </a>
                  {isOwner &&
                    (confirmDeleteId === mat.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deletingId === mat.id}
                          onClick={() => handleConfirmDelete(mat)}
                          className="px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                          {deletingId === mat.id ? 'Deleting...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(mat.id)}
                        aria-label={`Delete ${mat.title}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import {
  ArrowLeft,
  Download,
  Eye,
  FileText,
  Link2,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  formatBytes,
  formatRelativeDate,
  getCategoryMeta,
  getDepartmentById,
  getFileExtensionLabel,
  MATERIAL_CATEGORIES,
  type MaterialCategory,
} from '../lib/constants';
import { getFileDownloadUrl } from '../lib/filesApi';
import type { MaterialRecord, SubjectRecord } from '../lib/firestore';

interface SubjectDetailViewProps {
  subject: SubjectRecord;
  materials: MaterialRecord[];
  downloadStats: Record<string, number>;
  currentUserUid: string | null;
  onBack: () => void;
  onUploadToSubject: (subject: SubjectRecord) => void;
  onPreviewMaterial: (material: MaterialRecord) => void;
  onDownloadMaterial: (material: MaterialRecord) => void;
  onCopyLink: (url: string, label: string) => void;
  onDeleteMaterial: (material: MaterialRecord) => Promise<void>;
}

export function SubjectDetailView({
  subject,
  materials,
  downloadStats,
  currentUserUid,
  onBack,
  onUploadToSubject,
  onPreviewMaterial,
  onDownloadMaterial,
  onCopyLink,
  onDeleteMaterial,
}: SubjectDetailViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | MaterialCategory>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const dept = getDepartmentById(subject.departmentId);

  const filtered = materials
    .filter((m) => (categoryFilter === 'all' ? true : m.category === categoryFilter))
    .slice()
    .sort((a, b) => {
      const catOrder: Record<MaterialCategory, number> = {
        assignment: 1,
        record: 2,
        observation: 3,
        seminar: 4,
        notes: 5,
      };
      if (catOrder[a.category] !== catOrder[b.category]) {
        return catOrder[a.category] - catOrder[b.category];
      }
      if (a.assignmentNumber !== b.assignmentNumber) {
        if (a.assignmentNumber === 0) return 1;
        if (b.assignmentNumber === 0) return -1;
        return a.assignmentNumber - b.assignmentNumber;
      }
      return (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0);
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

  const subjectShareUrl = `${window.location.origin}/?dept=${encodeURIComponent(subject.departmentId)}&sem=${subject.semester}&subject=${encodeURIComponent(subject.id)}`;

  return (
    <div className="space-y-6">
      {/* Back navigation */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>
          All {dept.shortName} Semester {subject.semester} Subjects
        </span>
      </button>

      {/* Subject Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="space-y-1.5">
          <p className="text-xs text-slate-500">
            {dept.shortName} <span aria-hidden="true">/</span> Semester {subject.semester}
            {subject.code && (
              <>
                <span aria-hidden="true"> / </span>
                <span className="font-mono tabular-nums text-slate-700">{subject.code}</span>
              </>
            )}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {subject.name}
          </h1>
          <p className="text-sm text-slate-600">
            {subject.seminarName ? (
              <>
                Seminar / Track: <span className="text-slate-900 font-medium">{subject.seminarName}</span>
                <span className="mx-2 text-slate-300" aria-hidden="true">
                  ·
                </span>
              </>
            ) : null}
            <span className="font-mono tabular-nums">{materials.length}</span>{' '}
            {materials.length === 1 ? 'document' : 'documents'} shared
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onCopyLink(subjectShareUrl, 'Subject link copied for classmates')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:text-slate-900 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Link2 className="w-4 h-4" />
            <span>Copy Subject Link</span>
          </button>
          <button
            type="button"
            onClick={() => onUploadToSubject(subject)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Upload to Subject</span>
          </button>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/80 overflow-x-auto">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            categoryFilter === 'all'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          All <span className="font-mono tabular-nums ml-1 text-slate-400">{materials.length}</span>
        </button>
        {MATERIAL_CATEGORIES.map((cat) => {
          const count = materials.filter((m) => m.category === cat.id).length;
          const active = categoryFilter === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat.pluralLabel}
              <span className="font-mono tabular-nums ml-1 text-slate-400">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Material List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <div className="w-11 h-11 rounded-lg bg-slate-100 text-slate-500 mx-auto flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h2 className="font-display text-base font-semibold text-slate-900">
              No {categoryFilter === 'all' ? 'materials' : getCategoryMeta(categoryFilter).pluralLabel.toLowerCase()} uploaded yet
            </h2>
            <p className="text-sm text-slate-600">
              Upload Assignment 1, lab records, observations, or seminar slides (up to 99 MB) so every student in {dept.shortName} Sem {subject.semester} can view and download them.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUploadToSubject(subject)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Material</span>
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
          {filtered.map((mat) => {
            const catMeta = getCategoryMeta(mat.category);
            const extLabel = getFileExtensionLabel(mat.fileName, mat.mimeType);
            const downloads = downloadStats[mat.fileId] || 0;
            const isOwner = Boolean(currentUserUid && currentUserUid === mat.uploadedByUid);
            const numberedLabel =
              mat.assignmentNumber > 0
                ? `${catMeta.shortLabel} ${mat.assignmentNumber}`
                : catMeta.label;

            return (
              <div
                key={mat.id}
                className="p-4 sm:px-5 sm:py-4 hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="font-mono text-xs font-medium text-[#1D4ED8] tabular-nums shrink-0">
                      {numberedLabel}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={() => onPreviewMaterial(mat)}
                      className="font-display text-sm sm:text-base font-semibold text-slate-900 hover:text-[#1D4ED8] text-left transition-colors cursor-pointer truncate max-w-full"
                    >
                      {mat.title}
                    </button>
                  </div>

                  {mat.description && (
                    <p className="text-sm text-slate-600 line-clamp-2">{mat.description}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span className="font-mono text-slate-700">{extLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatBytes(mat.fileSizeBytes)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[200px]" title={mat.fileName}>
                      {mat.fileName}
                    </span>
                    {mat.seminarName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Seminar: {mat.seminarName}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>Shared by {mat.uploadedByName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatRelativeDate(mat.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {downloads} {downloads === 1 ? 'download' : 'downloads'}
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPreviewMaterial(mat)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:text-slate-900 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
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
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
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

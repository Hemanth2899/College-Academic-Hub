import { useEffect, useState } from 'react';
import { Download, FileText, Link2, X } from 'lucide-react';
import {
  formatBytes,
  formatRelativeDate,
  getCategoryMeta,
  getDepartmentById,
  getFileExtensionLabel,
} from '../lib/constants';
import { getFileDownloadUrl, getFileViewUrl } from '../lib/filesApi';
import type { MaterialRecord } from '../lib/firestore';

interface DocumentPreviewModalProps {
  material: MaterialRecord | null;
  downloads: number;
  onClose: () => void;
  onDownload: (material: MaterialRecord) => void;
  onCopyLink: (url: string, label: string) => void;
}

export function DocumentPreviewModal({
  material,
  downloads,
  onClose,
  onDownload,
  onCopyLink,
}: DocumentPreviewModalProps) {
  const [textContent, setTextContent] = useState<string | null>(null);
  const [textLoading, setTextLoading] = useState(false);
  const [textError, setTextError] = useState<string | null>(null);

  const isTextLike = Boolean(
    material &&
      (material.mimeType.startsWith('text/') || material.mimeType === 'application/json'),
  );
  const isPdf = Boolean(material && material.mimeType === 'application/pdf');
  const isImage = Boolean(material && material.mimeType.startsWith('image/'));

  useEffect(() => {
    if (!material || !isTextLike) {
      setTextContent(null);
      setTextError(null);
      return;
    }

    let cancelled = false;
    setTextLoading(true);
    setTextError(null);

    fetch(getFileViewUrl(material.fileId))
      .then((res) => {
        if (!res.ok) throw new Error('File preview unavailable.');
        return res.text();
      })
      .then((txt) => {
        if (!cancelled) {
          setTextContent(txt.slice(0, 120000));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setTextError(err instanceof Error ? err.message : 'Preview unavailable.');
        }
      })
      .finally(() => {
        if (!cancelled) setTextLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [material, isTextLike]);

  if (!material) return null;

  const dept = getDepartmentById(material.departmentId);
  const catMeta = getCategoryMeta(material.category);
  const extLabel = getFileExtensionLabel(material.fileName, material.mimeType);
  const viewUrl = getFileViewUrl(material.fileId);
  const downloadUrl = getFileDownloadUrl(material.fileId);
  const shareUrl = `${window.location.origin}/?dept=${encodeURIComponent(material.departmentId)}&sem=${material.semester}&subject=${encodeURIComponent(material.subjectId)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="preview-modal-title"
              className="font-display text-base sm:text-lg font-bold text-slate-900 truncate"
            >
              {material.title}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {dept.shortName} · Sem {material.semester} · {material.subjectName} ·{' '}
              {material.assignmentNumber > 0
                ? `${catMeta.shortLabel} ${material.assignmentNumber}`
                : catMeta.label}{' '}
              · <span className="font-mono">{extLabel}</span> ·{' '}
              <span className="font-mono tabular-nums">{formatBytes(material.fileSizeBytes)}</span> ·{' '}
              Shared by {material.uploadedByName} ({formatRelativeDate(material.createdAt)}) ·{' '}
              <span className="font-mono tabular-nums">{downloads} downloads</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onCopyLink(shareUrl, 'Link copied for classmates')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Copy Link</span>
            </button>
            <a
              href={downloadUrl}
              download={material.fileName}
              onClick={() => onDownload(material)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Preview Stage */}
        <div className="flex-1 bg-slate-100 overflow-auto flex items-center justify-center p-4">
          {isPdf ? (
            <iframe
              src={viewUrl}
              title={material.title}
              className="w-full h-full bg-white rounded-lg border border-slate-200"
            />
          ) : isImage ? (
            <img
              src={viewUrl}
              alt={material.title}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-full object-contain rounded-lg border border-slate-200 bg-white"
            />
          ) : isTextLike ? (
            <div className="w-full h-full bg-white border border-slate-200 rounded-lg p-5 overflow-auto">
              {textLoading ? (
                <p className="text-sm text-slate-500">Loading document preview...</p>
              ) : textError ? (
                <p className="text-sm text-red-600">{textError}</p>
              ) : (
                <pre className="font-mono text-xs sm:text-sm text-slate-800 whitespace-pre-wrap break-words leading-relaxed">
                  {textContent}
                </pre>
              )}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-md text-center space-y-4">
              <div className="w-12 h-12 rounded-lg bg-slate-100 text-slate-500 mx-auto flex items-center justify-center">
                <FileText className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-base font-semibold text-slate-900">
                  {material.fileName}
                </h3>
                <p className="text-sm text-slate-600">
                  Inline browser preview is supported for PDFs, images, and text files. Download this{' '}
                  <span className="font-mono">{extLabel}</span> file ({formatBytes(material.fileSizeBytes)}) to open it on your device.
                </p>
              </div>
              <a
                href={downloadUrl}
                download={material.fileName}
                onClick={() => onDownload(material)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Download File</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

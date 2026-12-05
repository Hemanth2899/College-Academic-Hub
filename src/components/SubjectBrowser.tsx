import { ArrowRight, BookOpen, FolderPlus, Search, Upload } from 'lucide-react';
import { getDepartmentById, SEMESTERS } from '../lib/constants';
import type { MaterialRecord, SubjectRecord } from '../lib/firestore';

interface SubjectBrowserProps {
  departmentId: string;
  semester: number;
  onSelectSemester: (semester: number) => void;
  subjects: SubjectRecord[];
  materials: MaterialRecord[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  loading: boolean;
  onSelectSubject: (subject: SubjectRecord) => void;
  onOpenUpload: (presetSubjectId?: string) => void;
  onOpenAddSubject: () => void;
}

export function SubjectBrowser({
  departmentId,
  semester,
  onSelectSemester,
  subjects,
  materials,
  searchQuery,
  onSearchChange,
  loading,
  onSelectSubject,
  onOpenUpload,
  onOpenAddSubject,
}: SubjectBrowserProps) {
  const dept = getDepartmentById(departmentId);

  const semesterSubjectCounts = new Map<number, number>();
  for (const sem of SEMESTERS) {
    semesterSubjectCounts.set(sem, 0);
  }
  for (const sub of subjects) {
    semesterSubjectCounts.set(sub.semester, (semesterSubjectCounts.get(sub.semester) || 0) + 1);
  }

  const materialsBySubject = new Map<string, MaterialRecord[]>();
  for (const mat of materials) {
    const existing = materialsBySubject.get(mat.subjectId) || [];
    existing.push(mat);
    materialsBySubject.set(mat.subjectId, existing);
  }

  const semesterSubjects = subjects.filter((s) => s.semester === semester);
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredSubjects = normalizedQuery
    ? semesterSubjects.filter(
        (s) =>
          s.name.toLowerCase().includes(normalizedQuery) ||
          s.code.toLowerCase().includes(normalizedQuery) ||
          s.seminarName.toLowerCase().includes(normalizedQuery),
      )
    : semesterSubjects;

  const semesterMaterialCount = materials.filter((m) => m.semester === semester).length;

  return (
    <div className="space-y-6">
      {/* Contextual header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="space-y-1">
          <p className="text-xs text-slate-500">
            {dept.shortName} <span aria-hidden="true">/</span> Semester {semester}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {dept.name}
          </h1>
          <p className="text-sm text-slate-600">
            <span className="font-mono tabular-nums">{semesterSubjects.length}</span>{' '}
            {semesterSubjects.length === 1 ? 'subject' : 'subjects'}
            <span className="mx-2 text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums">{semesterMaterialCount}</span>{' '}
            {semesterMaterialCount === 1 ? 'shared file' : 'shared files'} in Semester {semester}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAddSubject}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:text-slate-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderPlus className="w-4 h-4 shrink-0" />
          <span>Add Subject</span>
        </button>
      </div>

      {/* Semester 1 to 8 segmented selector */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Select Semester (1 – 8)</span>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            Showing Sem {semester}
          </span>
        </div>
        <div
          role="tablist"
          aria-label="Select semester"
          className="grid grid-cols-4 sm:grid-cols-8 gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200/80"
        >
          {SEMESTERS.map((sem) => {
            const count = semesterSubjectCounts.get(sem) || 0;
            const active = sem === semester;
            return (
              <button
                key={sem}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => onSelectSemester(sem)}
                className={`px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5 ${
                  active
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <span>Sem {sem}</span>
                {count > 0 && (
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      active ? 'text-blue-600/80' : 'text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Subject Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={`Search subjects, codes, or seminars in ${dept.shortName} Semester ${semester}...`}
          className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100 transition-colors"
        />
      </div>

      {/* Subject Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-36 bg-white border border-slate-200 rounded-xl p-5 animate-pulse space-y-3"
            >
              <div className="h-5 w-2/3 bg-slate-200 rounded" />
              <div className="h-3.5 w-1/2 bg-slate-100 rounded" />
              <div className="h-3.5 w-4/5 bg-slate-100 rounded mt-6" />
            </div>
          ))}
        </div>
      ) : filteredSubjects.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <div className="w-11 h-11 rounded-lg bg-slate-100 text-slate-500 mx-auto flex items-center justify-center">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h2 className="font-display text-base font-semibold text-slate-900">
              {normalizedQuery
                ? `No subjects match "${searchQuery.trim()}"`
                : `No subjects shared for ${dept.shortName} Semester ${semester} yet`}
            </h2>
            <p className="text-sm text-slate-600">
              {normalizedQuery
                ? 'Try another subject name, course code, or seminar keyword.'
                : 'Add a subject and upload assignments, lab records, observations, or seminar files so your classmates can access them anytime.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {normalizedQuery ? (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors cursor-pointer"
              >
                Clear Search
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenUpload()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Upload First Material</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredSubjects.map((sub) => {
            const subMaterials = materialsBySubject.get(sub.id) || [];
            const assignmentsCount = subMaterials.filter((m) => m.category === 'assignment').length;
            const recordsCount = subMaterials.filter((m) => m.category === 'record').length;
            const observationsCount = subMaterials.filter(
              (m) => m.category === 'observation',
            ).length;
            const otherCount = subMaterials.filter(
              (m) => m.category === 'seminar' || m.category === 'notes',
            ).length;

            const summaryParts: string[] = [];
            if (assignmentsCount > 0) {
              summaryParts.push(
                `${assignmentsCount} ${assignmentsCount === 1 ? 'Assignment' : 'Assignments'}`,
              );
            }
            if (recordsCount > 0) {
              summaryParts.push(`${recordsCount} ${recordsCount === 1 ? 'Record' : 'Records'}`);
            }
            if (observationsCount > 0) {
              summaryParts.push(
                `${observationsCount} ${observationsCount === 1 ? 'Observation' : 'Observations'}`,
              );
            }
            if (otherCount > 0) {
              summaryParts.push(`${otherCount} ${otherCount === 1 ? 'Seminar/Note' : 'Seminars/Notes'}`);
            }

            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => onSelectSubject(sub)}
                className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors flex flex-col justify-between gap-5 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-display text-base font-semibold text-slate-900 group-hover:text-[#1D4ED8] transition-colors leading-snug">
                      {sub.name}
                    </h2>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#1D4ED8] group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                  </div>
                  <p className="text-xs text-slate-500">
                    {sub.code ? (
                      <span className="font-mono tabular-nums text-slate-700">{sub.code}</span>
                    ) : (
                      <span>{dept.shortName}</span>
                    )}
                    {sub.seminarName && (
                      <>
                        <span className="mx-1.5 text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span>Seminar: {sub.seminarName}</span>
                      </>
                    )}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="font-mono tabular-nums truncate">
                    {summaryParts.length > 0 ? summaryParts.join(' · ') : 'No files uploaded yet'}
                  </span>
                  <span className="text-slate-400 whitespace-nowrap shrink-0">
                    {subMaterials.length} {subMaterials.length === 1 ? 'file' : 'files'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

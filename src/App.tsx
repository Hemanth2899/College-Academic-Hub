import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { CheckCircle2, X } from 'lucide-react';
import { AuthProfileModal } from './components/AuthProfileModal';
import { DepartmentSidebar } from './components/DepartmentSidebar';
import { DocumentPreviewModal } from './components/DocumentPreviewModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MaterialsFeedView } from './components/MaterialsFeedView';
import { SubjectBrowser } from './components/SubjectBrowser';
import { SubjectDetailView } from './components/SubjectDetailView';
import { TopBar, type ActiveTab } from './components/TopBar';
import { UploadMaterialModal } from './components/UploadMaterialModal';
import { DEPARTMENTS } from './lib/constants';
import { deleteFileFromVault, fetchFileDownloadStats } from './lib/filesApi';
import { auth } from './lib/firebase';
import {
  deleteMaterialRecord,
  getSubjectById,
  getUserProfile,
  listMaterialsByDepartment,
  listMyMaterials,
  listRecentMaterials,
  listSubjectsByDepartment,
  type MaterialRecord,
  type SubjectRecord,
  type UserProfile,
} from './lib/firestore';

function readInitialUrlState(): {
  departmentId: string;
  semester: number;
  subjectId: string | null;
} {
  const params = new URLSearchParams(window.location.search);
  const rawDept = params.get('dept') || 'cse';
  const validDept = DEPARTMENTS.some((d) => d.id === rawDept) ? rawDept : 'cse';
  const rawSem = Number(params.get('sem') || '1');
  const validSem = Number.isInteger(rawSem) && rawSem >= 1 && rawSem <= 8 ? rawSem : 1;
  const rawSubject = params.get('subject');
  return {
    departmentId: validDept,
    semester: validSem,
    subjectId: rawSubject && /^[a-zA-Z0-9_-]{1,128}$/.test(rawSubject) ? rawSubject : null,
  };
}

function CampusVaultWorkspace() {
  const initial = readInitialUrlState();

  const [activeTab, setActiveTab] = useState<ActiveTab>('browse');
  const [departmentId, setDepartmentId] = useState<string>(initial.departmentId);
  const [semester, setSemester] = useState<number>(initial.semester);
  const [selectedSubject, setSelectedSubject] = useState<SubjectRecord | null>(null);
  const [pendingDeepLinkSubjectId, setPendingDeepLinkSubjectId] = useState<string | null>(
    initial.subjectId,
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Auth & Profile state
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authPendingReason, setAuthPendingReason] = useState<string | null>(null);
  const [afterAuthAction, setAfterAuthAction] = useState<null | 'upload' | 'subject-only'>(null);

  // Data state
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [deptMaterials, setDeptMaterials] = useState<MaterialRecord[]>([]);
  const [recentMaterials, setRecentMaterials] = useState<MaterialRecord[]>([]);
  const [myMaterials, setMyMaterials] = useState<MaterialRecord[]>([]);
  const [downloadStats, setDownloadStats] = useState<Record<string, number>>({});
  const [loadingDept, setLoadingDept] = useState(true);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Modals & Toast
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadModalMode, setUploadModalMode] = useState<'upload' | 'subject-only'>('upload');
  const [uploadPresetSubjectId, setUploadPresetSubjectId] = useState<string | null>(null);
  const [previewMaterial, setPreviewMaterial] = useState<MaterialRecord | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Sync URL query params for easy WhatsApp link sharing
  useEffect(() => {
    const params = new URLSearchParams();
    params.set('dept', departmentId);
    params.set('sem', String(semester));
    if (selectedSubject) {
      params.set('subject', selectedSubject.id);
    }
    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState({}, '', nextUrl);
  }, [departmentId, semester, selectedSubject]);

  // Auth listener & owner profile load
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setUserProfile(null);
        setMyMaterials([]);
        return;
      }
      try {
        const prof = await getUserProfile(nextUser.uid);
        setUserProfile(prof);
        if (!prof) {
          setAuthPendingReason(
            'Add your college phone number and department once to finish setting up your student account.',
          );
          setAuthModalOpen(true);
        } else if (afterAuthAction) {
          setAuthModalOpen(false);
          setUploadModalMode(afterAuthAction);
          setUploadModalOpen(true);
          setAfterAuthAction(null);
        }
      } catch {
        setUserProfile(null);
      }
    });
    return unsub;
  }, [afterAuthAction]);

  // Load download statistics from Express backend
  const refreshDownloadStats = useCallback(async () => {
    const stats = await fetchFileDownloadStats();
    setDownloadStats(stats);
  }, []);

  useEffect(() => {
    void refreshDownloadStats();
  }, [refreshDownloadStats]);

  // Load selected department subjects + materials
  const loadDepartmentData = useCallback(async (dept: string) => {
    setLoadingDept(true);
    setLoadError(null);
    try {
      const [subs, mats] = await Promise.all([
        listSubjectsByDepartment(dept),
        listMaterialsByDepartment(dept),
      ]);
      setSubjects(subs);
      setDeptMaterials(mats);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load department materials.');
    } finally {
      setLoadingDept(false);
    }
  }, []);

  useEffect(() => {
    void loadDepartmentData(departmentId);
  }, [departmentId, loadDepartmentData]);

  // Resolve deep-linked subject ID from URL
  useEffect(() => {
    if (!pendingDeepLinkSubjectId) return;
    const matchInLoaded = subjects.find((s) => s.id === pendingDeepLinkSubjectId);
    if (matchInLoaded) {
      setSelectedSubject(matchInLoaded);
      setSemester(matchInLoaded.semester);
      setPendingDeepLinkSubjectId(null);
      return;
    }
    if (!loadingDept) {
      getSubjectById(pendingDeepLinkSubjectId)
        .then((sub) => {
          if (sub) {
            setDepartmentId(sub.departmentId);
            setSemester(sub.semester);
            setSelectedSubject(sub);
          }
        })
        .catch(() => {})
        .finally(() => setPendingDeepLinkSubjectId(null));
    }
  }, [pendingDeepLinkSubjectId, subjects, loadingDept]);

  // Load Recent or My Uploads when switching tabs
  useEffect(() => {
    if (activeTab === 'recent') {
      setLoadingFeed(true);
      setLoadError(null);
      listRecentMaterials()
        .then(setRecentMaterials)
        .catch((err) =>
          setLoadError(err instanceof Error ? err.message : 'Unable to load recent uploads.'),
        )
        .finally(() => setLoadingFeed(false));
    } else if (activeTab === 'my-uploads' && user) {
      setLoadingFeed(true);
      setLoadError(null);
      listMyMaterials(user.uid)
        .then(setMyMaterials)
        .catch((err) =>
          setLoadError(err instanceof Error ? err.message : 'Unable to load your uploads.'),
        )
        .finally(() => setLoadingFeed(false));
    }
  }, [activeTab, user]);

  const requireAuthForAction = (mode: 'upload' | 'subject-only', presetSubjectId?: string) => {
    setUploadPresetSubjectId(presetSubjectId || null);
    if (!user) {
      setAuthPendingReason('Sign in with Google and your phone number to add subjects or upload files.');
      setAfterAuthAction(mode);
      setAuthModalOpen(true);
      return;
    }
    if (!userProfile) {
      setAuthPendingReason('Complete your student phone number before uploading materials.');
      setAfterAuthAction(mode);
      setAuthModalOpen(true);
      return;
    }
    setUploadModalMode(mode);
    setUploadModalOpen(true);
  };

  const handleSelectDepartment = (nextDept: string) => {
    setActiveTab('browse');
    setDepartmentId(nextDept);
    setSelectedSubject(null);
    setSearchQuery('');
  };

  const handleSelectSemester = (nextSem: number) => {
    setSemester(nextSem);
    setSelectedSubject(null);
    setSearchQuery('');
  };

  const handleOpenSubjectLocation = (dept: string, sem: number, subId: string) => {
    setActiveTab('browse');
    setDepartmentId(dept);
    setSemester(sem);
    setPendingDeepLinkSubjectId(subId);
  };

  const handleCopyLink = (url: string, label: string) => {
    navigator.clipboard
      .writeText(url)
      .then(() => showToast(label))
      .catch(() => showToast('Could not copy link to clipboard'));
  };

  const handleDownloadMaterial = (material: MaterialRecord) => {
    setDownloadStats((prev) => ({
      ...prev,
      [material.fileId]: (prev[material.fileId] || 0) + 1,
    }));
  };

  const handleDeleteMaterial = async (material: MaterialRecord) => {
    await deleteMaterialRecord(material.id);
    await deleteFileFromVault(material.fileId).catch(() => {});
    setDeptMaterials((prev) => prev.filter((m) => m.id !== material.id));
    setRecentMaterials((prev) => prev.filter((m) => m.id !== material.id));
    setMyMaterials((prev) => prev.filter((m) => m.id !== material.id));
    if (previewMaterial?.id === material.id) {
      setPreviewMaterial(null);
    }
    showToast('Material removed');
  };

  const handleSignOut = async () => {
    await signOut(auth);
    showToast('Signed out');
  };

  const selectedSubjectMaterials = selectedSubject
    ? deptMaterials.filter((m) => m.subjectId === selectedSubject.id)
    : [];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      <TopBar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'browse') {
            setSelectedSubject(null);
          }
        }}
        onOpenUpload={() => requireAuthForAction('upload', selectedSubject?.id)}
        onOpenAuth={() => {
          setAuthPendingReason(null);
          setAfterAuthAction(null);
          setAuthModalOpen(true);
        }}
        isSignedIn={Boolean(user)}
        mobileMenuOpen={mobileMenuOpen}
        onToggleMobileMenu={() => setMobileMenuOpen((v) => !v)}
      />

      <div className="flex-1 max-w-[1440px] w-full mx-auto flex">
        <DepartmentSidebar
          selectedDepartmentId={departmentId}
          onSelectDepartment={handleSelectDepartment}
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            if (tab !== 'browse') setSelectedSubject(null);
          }}
          userEmail={user?.email || null}
          userDisplayName={user?.displayName || null}
          userProfile={userProfile}
          onOpenAuth={() => {
            setAuthPendingReason(null);
            setAfterAuthAction(null);
            setAuthModalOpen(true);
          }}
          onSignOut={handleSignOut}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <main className="flex-1 min-w-0 px-4 sm:px-8 py-6 sm:py-8">
          {loadError && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm">
              <span className="break-words">Could not load materials. Please retry.</span>
              <button
                type="button"
                onClick={() => void loadDepartmentData(departmentId)}
                className="px-3 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}
          {activeTab === 'browse' ? (
            selectedSubject ? (
              <SubjectDetailView
                subject={selectedSubject}
                materials={selectedSubjectMaterials}
                downloadStats={downloadStats}
                currentUserUid={user?.uid || null}
                onBack={() => setSelectedSubject(null)}
                onUploadToSubject={(sub) => requireAuthForAction('upload', sub.id)}
                onPreviewMaterial={setPreviewMaterial}
                onDownloadMaterial={handleDownloadMaterial}
                onCopyLink={handleCopyLink}
                onDeleteMaterial={handleDeleteMaterial}
              />
            ) : (
              <SubjectBrowser
                departmentId={departmentId}
                semester={semester}
                onSelectSemester={handleSelectSemester}
                subjects={subjects}
                materials={deptMaterials}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                loading={loadingDept}
                onSelectSubject={(sub) => setSelectedSubject(sub)}
                onOpenUpload={(presetSubId) => requireAuthForAction('upload', presetSubId)}
                onOpenAddSubject={() => requireAuthForAction('subject-only')}
              />
            )
          ) : (
            <MaterialsFeedView
              mode={activeTab}
              materials={activeTab === 'recent' ? recentMaterials : myMaterials}
              downloadStats={downloadStats}
              loading={loadingFeed}
              isSignedIn={Boolean(user)}
              currentUserUid={user?.uid || null}
              onOpenAuth={() => {
                setAuthPendingReason(null);
                setAfterAuthAction(null);
                setAuthModalOpen(true);
              }}
              onOpenUpload={() => requireAuthForAction('upload')}
              onOpenSubjectLocation={handleOpenSubjectLocation}
              onPreviewMaterial={setPreviewMaterial}
              onDownloadMaterial={handleDownloadMaterial}
              onCopyLink={handleCopyLink}
              onDeleteMaterial={handleDeleteMaterial}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <AuthProfileModal
        open={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setAfterAuthAction(null);
        }}
        user={user}
        profile={userProfile}
        defaultDepartmentId={departmentId}
        pendingReason={authPendingReason}
        onProfileSaved={(savedProfile) => {
          setUserProfile(savedProfile);
          showToast('Student profile saved');
          if (afterAuthAction) {
            const nextMode = afterAuthAction;
            setAfterAuthAction(null);
            setUploadModalMode(nextMode);
            setUploadModalOpen(true);
          }
        }}
      />

      <UploadMaterialModal
        open={uploadModalOpen}
        mode={uploadModalMode}
        onClose={() => setUploadModalOpen(false)}
        initialDepartmentId={departmentId}
        initialSemester={semester}
        initialSubjectId={uploadPresetSubjectId}
        uploaderDisplayName={userProfile?.displayName || user?.displayName || 'Student'}
        onSubjectCreated={(created) => {
          if (created.departmentId === departmentId) {
            setSubjects((prev) => {
              if (prev.some((s) => s.id === created.id)) return prev;
              return [...prev, created].sort((a, b) => a.name.localeCompare(b.name));
            });
          }
          if (uploadModalMode === 'subject-only') {
            setDepartmentId(created.departmentId);
            setSemester(created.semester);
            showToast(`Subject "${created.name}" added to Semester ${created.semester}`);
          }
        }}
        onMaterialShared={(material, subject) => {
          setActiveTab('browse');
          setDepartmentId(subject.departmentId);
          setSemester(subject.semester);
          setSelectedSubject(subject);
          if (subject.departmentId === departmentId) {
            setSubjects((prev) => {
              if (prev.some((s) => s.id === subject.id)) return prev;
              return [...prev, subject].sort((a, b) => a.name.localeCompare(b.name));
            });
            setDeptMaterials((prev) => [material, ...prev]);
          } else {
            void loadDepartmentData(subject.departmentId);
          }
          setRecentMaterials((prev) => [material, ...prev]);
          setMyMaterials((prev) => [material, ...prev]);
          showToast(`Shared "${material.title}" with your department`);
        }}
      />

      <DocumentPreviewModal
        material={previewMaterial}
        downloads={previewMaterial ? downloadStats[previewMaterial.fileId] || 0 : 0}
        onClose={() => setPreviewMaterial(null)}
        onDownload={handleDownloadMaterial}
        onCopyLink={handleCopyLink}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 bg-slate-900 text-white text-sm px-4 py-2.5 rounded-lg shadow-lg"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-white ml-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CampusVaultWorkspace />
    </ErrorBoundary>
  );
}

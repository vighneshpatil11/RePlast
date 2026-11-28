import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { MotionConfig, motion } from 'motion/react';
import { AIAssistantScreen } from './components/AIAssistantScreen';
import { CommunityChallenges } from './components/CommunityChallenges';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExploreScreen } from './components/ExploreScreen';
import { DesktopSidebar, MobileTopBar, type AppRoute } from './components/Header';
import { HomeDashboard } from './components/HomeDashboard';
import { MobileBottomNav } from './components/MobileBottomNav';
import { PlasticScanner } from './components/PlasticScanner';
import { ProfileActivity } from './components/ProfileActivity';
import { ProjectDetails } from './components/ProjectDetails';
import { RecyclingGuide } from './components/RecyclingGuide';
import { ToastContainer } from './components/ToastContainer';
import type { AssistantInteractionMode } from './components/UnifiedAssistant';
import { WhatCanIMake } from './components/WhatCanIMake';
import { useMobileViewport } from './hooks/useMobileViewport';
import {
  DISCOVER_PROJECTS,
  FEATURED_PROJECTS,
  SAMPLE_RECENT_SCANS,
} from './data/replastData';
import {
  attachPhotoToExistingScan,
  auth,
  deleteUserConversation,
  ensureUserProfile,
  loadUserChallenges,
  loadUserConversations,
  loadUserProjects,
  loadUserScans,
  saveChallengeProgressToFirestore,
  saveConversationRecord,
  saveOrUpdateProject,
  saveScanRecord,
  signInWithGoogle,
  signOutUser,
  syncUserMetrics,
  uploadOptionalScanPhoto,
} from './lib/firebase';
import { createCompactImageThumbnail } from './lib/unifiedAssistantApi';
import type {
  ChallengeProgressState,
  ChatMessage,
  CombinedProjectResult,
  ConversationSession,
  PlasticType,
  ProjectRecommendation,
  SavedProjectRecord,
  ScanAnalysisResult,
  ToastMessage,
  UserActivitySummary,
  UserPreferences,
} from './types/replast';

const LOCAL_STORAGE_KEY = 'replast_guest_state_v1';
const PREFERENCES_STORAGE_KEY = 'replast_user_prefs_v1';
const CONVERSATIONS_STORAGE_KEY = 'replast_conversations_v1';

const DEFAULT_PREFERENCES: UserPreferences = {
  beginnerOnlyExplore: false,
  showVisualDisclaimers: true,
};

interface PersistedGuestState {
  summary: UserActivitySummary;
  scans: ScanAnalysisResult[];
  savedProjects: SavedProjectRecord[];
  challengeStates: Record<string, ChallengeProgressState>;
}

function loadPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserPreferences>;
      return {
        beginnerOnlyExplore: Boolean(parsed.beginnerOnlyExplore),
        showVisualDisclaimers:
          typeof parsed.showVisualDisclaimers === 'boolean'
            ? parsed.showVisualDisclaimers
            : true,
      };
    }
  } catch {
    // Ignore storage read errors.
  }
  return DEFAULT_PREFERENCES;
}

function loadGuestState(): PersistedGuestState {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedGuestState>;
      return {
        summary: parsed.summary || {
          ecoPoints: 0,
          scannedCount: 0,
          completedCount: 0,
          savedCount: 0,
        },
        scans:
          Array.isArray(parsed.scans) && parsed.scans.length > 0
            ? parsed.scans
            : SAMPLE_RECENT_SCANS,
        savedProjects: Array.isArray(parsed.savedProjects) ? parsed.savedProjects : [],
        challengeStates: parsed.challengeStates || {},
      };
    }
  } catch {
    // Ignore storage read errors.
  }
  return {
    summary: {
      ecoPoints: 0,
      scannedCount: 0,
      completedCount: 0,
      savedCount: 0,
    },
    scans: SAMPLE_RECENT_SCANS,
    savedProjects: [],
    challengeStates: {},
  };
}

function normalizePlasticTag(tag?: string): PlasticType {
  const upper = (tag || '').toUpperCase();
  if (upper.includes('PET')) return 'PET';
  if (upper.includes('HDPE')) return 'HDPE';
  if (upper.includes('PVC')) return 'PVC';
  if (upper.includes('LDPE')) return 'LDPE';
  if (upper === 'PP' || upper.includes('POLYPROPYLENE')) return 'PP';
  if (upper === 'PS' || upper.includes('POLYSTYRENE')) return 'PS';
  return 'UNKNOWN';
}

function generateConversationId(): string {
  return `conv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function loadGuestConversations(): ConversationSession[] {
  try {
    const raw = window.localStorage.getItem(CONVERSATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ConversationSession =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          Array.isArray(item.messages) &&
          Array.isArray(item.attachedScans),
      )
      .sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''))
      .slice(0, 25);
  } catch {
    return [];
  }
}

function saveGuestConversations(list: ConversationSession[]): void {
  try {
    window.localStorage.setItem(
      CONVERSATIONS_STORAGE_KEY,
      JSON.stringify(list.slice(0, 25)),
    );
  } catch {
    // Strip embedded thumbnails if storage quota is tight
    try {
      const lightweight = list.slice(0, 15).map((conv) => ({
        ...conv,
        messages: conv.messages.map((m) => ({
          ...m,
          attachments: m.attachments?.map((a) => ({ ...a, previewUrl: '' })),
        })),
        attachedScans: conv.attachedScans.map((s) => ({ ...s, imageUrl: undefined })),
      }));
      window.localStorage.setItem(
        CONVERSATIONS_STORAGE_KEY,
        JSON.stringify(lightweight),
      );
    } catch {
      // Ignore persistent storage errors cleanly.
    }
  }
}

function deriveConversationTitle(
  messages: ChatMessage[],
  attachedScans: ScanAnalysisResult[],
): string {
  if (attachedScans.length > 0) {
    const first = attachedScans[0];
    const base =
      attachedScans.length === 1
        ? `${first.objectName} (${first.resinCode})`
        : `${first.objectName} + ${attachedScans.length - 1} more`;
    return base.length > 72 ? `${base.slice(0, 69)}…` : base;
  }
  const firstUserMsg = messages.find(
    (m) => m.role === 'user' && m.content.trim().length > 0,
  );
  if (firstUserMsg) {
    const compact = firstUserMsg.content.replace(/\s+/g, ' ').trim();
    return compact.length > 64 ? `${compact.slice(0, 61)}…` : compact;
  }
  return 'RePlast Conversation';
}

function buildConversationSignature(
  id: string,
  messages: ChatMessage[],
  scans: ScanAnalysisResult[],
  language: string,
  focusedProjectId: string | null,
): string {
  const lastMsg = messages[messages.length - 1];
  const scanThumbSig = scans
    .map((s) => `${s.id}:${s.imageUrl ? s.imageUrl.length : 0}`)
    .join(',');
  return `${id}|${messages.length}|${lastMsg?.id || ''}|${scanThumbSig}|${language}|${focusedProjectId || ''}`;
}

function buildContextScanFromProject(project: ProjectRecommendation): ScanAnalysisResult {
  const plasticType = normalizePlasticTag(project.plasticTypes?.[0]);
  const resinCode =
    plasticType === 'UNKNOWN' ? 'Mixed / Household Plastic' : `# ${plasticType}`;
  return {
    id: `proj_ctx_${project.id}`,
    objectName: `${project.name} Materials`,
    plasticType,
    resinCode,
    confidence: plasticType === 'UNKNOWN' ? 'Uncertain' : 'Medium',
    confidencePercent: plasticType === 'UNKNOWN' ? 50 : 75,
    materialReasoning: `Context created from the selected project "${project.name}" (${project.plasticTypes?.join(', ') || 'household plastic'}).`,
    visualDisclaimer:
      'Project discussion context. Confirm stamped resin symbols locally before recycling.',
    recyclingEligibility: 'Check Local Drop-Off',
    reuseIdeas: project.category === 'Reuse' ? [project] : [],
    upcycleIdeas: project.category === 'Upcycle' || project.category === 'Combined' ? [project] : [],
    recycleGuidance: project.category === 'Recycle' ? [project] : [],
    createdAtIso: new Date().toISOString(),
    imageUrl: project.imageUrl,
  };
}

export default function App() {
  const initialGuest = loadGuestState();
  const mainScrollRef = useRef<HTMLDivElement>(null);
  const { isKeyboardOpen } = useMobileViewport();

  const [route, setRoute] = useState<AppRoute>('home');
  const [previousRoute, setPreviousRoute] = useState<AppRoute>('home');
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [preferences, setPreferences] = useState<UserPreferences>(loadPreferences);
  const [summary, setSummary] = useState<UserActivitySummary>(initialGuest.summary);
  const [scans, setScans] = useState<ScanAnalysisResult[]>(initialGuest.scans);
  const [activeScan, setActiveScan] = useState<ScanAnalysisResult | null>(null);
  const [combineResult, setCombineResult] = useState<CombinedProjectResult | null>(null);
  const [selectedProject, setSelectedProject] = useState<ProjectRecommendation>(FEATURED_PROJECTS[0]);
  const [savedProjects, setSavedProjects] = useState<SavedProjectRecord[]>(initialGuest.savedProjects);
  const [challengeStates, setChallengeStates] = useState<Record<string, ChallengeProgressState>>(
    initialGuest.challengeStates,
  );

  // Single Unified AI Assistant Conversation State (shared across text, voice, scanner, and project details)
  const [conversations, setConversations] = useState<ConversationSession[]>(
    loadGuestConversations,
  );
  const [activeConversationId, setActiveConversationId] = useState<string>(
    generateConversationId,
  );
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [unifiedMessages, setUnifiedMessages] = useState<ChatMessage[]>([]);
  const [conversationScans, setConversationScans] = useState<ScanAnalysisResult[]>([]);
  const [conversationFocusedProject, setConversationFocusedProject] =
    useState<ProjectRecommendation | null>(null);
  const [assistantLanguage, setAssistantLanguage] = useState<string>('auto');
  const [assistantInteractionMode, setAssistantInteractionMode] =
    useState<AssistantInteractionMode>('text');

  const lastSyncedSignatureRef = useRef<string>('');
  const cloudSaveTimerRef = useRef<number | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'success') => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const trendingProjects = useMemo(
    () => DISCOVER_PROJECTS.filter((p) => p.trending),
    [],
  );

  // Persist user preferences locally
  useEffect(() => {
    try {
      window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore quota errors.
    }
  }, [preferences]);

  // Persist guest session state locally when not signed into Firebase
  useEffect(() => {
    if (user) return;
    try {
      const payload: PersistedGuestState = {
        summary,
        scans: scans.slice(0, 20),
        savedProjects,
        challengeStates,
      };
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors.
    }
  }, [user, summary, scans, savedProjects, challengeStates]);

  // Persist guest conversations locally when not signed into Firebase
  useEffect(() => {
    if (user) return;
    saveGuestConversations(conversations);
  }, [user, conversations]);

  // Synchronize active conversation updates into history + cloud persistence
  useEffect(() => {
    if (unifiedMessages.length === 0 && conversationScans.length === 0) {
      return;
    }

    const focusedId = conversationFocusedProject?.id || null;
    const signature = buildConversationSignature(
      activeConversationId,
      unifiedMessages,
      conversationScans,
      assistantLanguage,
      focusedId,
    );

    if (signature === lastSyncedSignatureRef.current) {
      return;
    }
    lastSyncedSignatureRef.current = signature;

    const nowIso = new Date().toISOString();
    let updatedSession: ConversationSession | null = null;

    setConversations((prev) => {
      const existing = prev.find((c) => c.id === activeConversationId);
      const nextSession: ConversationSession = {
        id: activeConversationId,
        title: deriveConversationTitle(unifiedMessages, conversationScans),
        createdAtIso: existing?.createdAtIso || nowIso,
        updatedAtIso: nowIso,
        language: assistantLanguage,
        messages: unifiedMessages,
        attachedScans: conversationScans,
        focusedProjectId: focusedId,
      };
      updatedSession = nextSession;
      return [nextSession, ...prev.filter((c) => c.id !== activeConversationId)].slice(
        0,
        25,
      );
    });

    if (user && updatedSession) {
      const sessionToSave = updatedSession;
      if (cloudSaveTimerRef.current !== null) {
        window.clearTimeout(cloudSaveTimerRef.current);
      }
      cloudSaveTimerRef.current = window.setTimeout(() => {
        void saveConversationRecord(user.uid, sessionToSave).catch((err) => {
          console.error('Failed to persist conversation to Firestore:', err);
        });
      }, 450);
    }
  }, [
    user,
    activeConversationId,
    unifiedMessages,
    conversationScans,
    assistantLanguage,
    conversationFocusedProject,
  ]);

  const fetchCloudConversations = useCallback(async (uid: string) => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const cloudConvs = await loadUserConversations(uid);
      setConversations(cloudConvs);
    } catch (err) {
      console.error('Failed to load Firestore conversations:', err);
      setHistoryError('Could not load saved conversation history. Check your connection and retry.');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  // Listen to Firebase Auth state and hydrate Firestore records when signed in
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setConversations(loadGuestConversations());
        setHistoryLoading(false);
        setHistoryError(null);
        setAuthLoading(false);
        return;
      }

      try {
        const cloudSummary = await ensureUserProfile(firebaseUser, summary);
        const [cloudScans, cloudProjects, cloudChallenges] = await Promise.all([
          loadUserScans(firebaseUser.uid),
          loadUserProjects(firebaseUser.uid),
          loadUserChallenges(firebaseUser.uid),
        ]);

        setSummary(cloudSummary);
        setScans(cloudScans.length > 0 ? cloudScans : SAMPLE_RECENT_SCANS);
        setSavedProjects(cloudProjects);
        setChallengeStates(cloudChallenges);
        await fetchCloudConversations(firebaseUser.uid);
      } catch (err) {
        console.error('Failed to load Firestore profile:', err);
      } finally {
        setAuthLoading(false);
      }
    });

    return () => {
      unsubscribe();
      if (cloudSaveTimerRef.current !== null) {
        window.clearTimeout(cloudSaveTimerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scrollToTop = useCallback(() => {
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const navigate = (next: AppRoute) => {
    if (next !== 'project-detail') {
      setPreviousRoute(route === 'project-detail' ? previousRoute : route);
    }
    if (next !== 'assistant' && assistantInteractionMode === 'voice') {
      setAssistantInteractionMode('text');
    }
    setRoute(next);
    scrollToTop();
  };

  const ensureScanInConversation = useCallback((scan: ScanAnalysisResult) => {
    setConversationScans((prev) => {
      if (prev.some((s) => s.id === scan.id)) return prev;
      return [...prev, scan];
    });
  }, []);

  const handleAppendAssistantMessages = useCallback(
    (newMessages: ChatMessage[], newlyAnalyzedScans: ScanAnalysisResult[] = []) => {
      if (newMessages.length > 0) {
        setUnifiedMessages((prev) => [...prev, ...newMessages]);
      }

      if (newlyAnalyzedScans.length > 0) {
        setConversationScans((prev) => {
          const existingIds = new Set(prev.map((s) => s.id));
          const fresh = newlyAnalyzedScans.filter((s) => !existingIds.has(s.id));
          return [...prev, ...fresh];
        });

        setScans((prev) => {
          const newIds = new Set(newlyAnalyzedScans.map((s) => s.id));
          return [...newlyAnalyzedScans, ...prev.filter((s) => !newIds.has(s.id))];
        });

        setActiveScan(newlyAnalyzedScans[newlyAnalyzedScans.length - 1]);

        const pointsEarned = newlyAnalyzedScans.length * 25;
        setSummary((prev) => {
          const nextSummary: UserActivitySummary = {
            ...prev,
            scannedCount: prev.scannedCount + newlyAnalyzedScans.length,
            ecoPoints: prev.ecoPoints + pointsEarned,
          };
          if (user) {
            void syncUserMetrics(user.uid, nextSummary);
          }
          return nextSummary;
        });

        if (user) {
          newlyAnalyzedScans.forEach((s) => {
            void saveScanRecord(user.uid, s);
          });
        }

        pushToast(
          newlyAnalyzedScans.length === 1
            ? 'Item analyzed in chat (+25 Eco Points)'
            : `${newlyAnalyzedScans.length} items analyzed (+${pointsEarned} Eco Points)`,
        );
      }
    },
    [pushToast, user],
  );

  const handleOpenProject = (project: ProjectRecommendation) => {
    setPreviousRoute(route);
    setSelectedProject(project);
    if (activeScan) {
      const belongsToActiveScan = [
        ...activeScan.reuseIdeas,
        ...activeScan.upcycleIdeas,
        ...activeScan.recycleGuidance,
      ].some((item) => item.id === project.id);
      if (belongsToActiveScan) {
        setConversationFocusedProject(project);
      }
    }
    setRoute('project-detail');
    scrollToTop();
  };

  const handleAskAiAboutProject = (project: ProjectRecommendation) => {
    const matchingScan =
      [activeScan, ...conversationScans, ...scans]
        .filter((s): s is ScanAnalysisResult => Boolean(s))
        .find((s) =>
          [...s.reuseIdeas, ...s.upcycleIdeas, ...s.recycleGuidance].some(
            (item) => item.id === project.id,
          ),
        ) || buildContextScanFromProject(project);

    ensureScanInConversation(matchingScan);
    setConversationFocusedProject(project);
    setAssistantInteractionMode('text');
    setRoute('assistant');
    scrollToTop();
  };

  const handleSelectScan = (scan: ScanAnalysisResult) => {
    setActiveScan(scan);
    ensureScanInConversation(scan);
    navigate('scanner');
  };

  const handleScanComplete = (result: ScanAnalysisResult, file?: File | null) => {
    setActiveScan(result);
    ensureScanInConversation(result);
    setConversationFocusedProject(null);
    setScans((prev) => [result, ...prev.filter((s) => s.id !== result.id)]);

    const nextSummary: UserActivitySummary = {
      ...summary,
      scannedCount: summary.scannedCount + 1,
      ecoPoints: summary.ecoPoints + 25,
    };
    setSummary(nextSummary);
    pushToast('Scan complete (+25 Eco Points)');

    if (user) {
      void saveScanRecord(user.uid, result);
      void syncUserMetrics(user.uid, nextSummary);
    }

    if (file && !result.imageUrl) {
      void createCompactImageThumbnail(file).then((thumbnailUrl) => {
        if (!thumbnailUrl) return;
        setActiveScan((prev) =>
          prev && prev.id === result.id && !prev.imageUrl
            ? { ...prev, imageUrl: thumbnailUrl }
            : prev,
        );
        setScans((prev) =>
          prev.map((item) =>
            item.id === result.id && !item.imageUrl
              ? { ...item, imageUrl: thumbnailUrl }
              : item,
          ),
        );
        setConversationScans((prev) =>
          prev.map((item) =>
            item.id === result.id && !item.imageUrl
              ? { ...item, imageUrl: thumbnailUrl }
              : item,
          ),
        );
      });
    }
  };

  const handleSavePhotoToCloud = async (
    scan: ScanAnalysisResult,
    file: File,
  ): Promise<string> => {
    if (!user) {
      throw new Error('Sign in with Google on the Profile tab to store photos in cloud storage.');
    }
    const { imageUrl, storagePath } = await uploadOptionalScanPhoto(user.uid, scan.id, file);
    await attachPhotoToExistingScan(user.uid, scan.id, imageUrl, storagePath);

    const updatedScan: ScanAnalysisResult = { ...scan, imageUrl, storagePath };
    setActiveScan(updatedScan);
    setScans((prev) => prev.map((item) => (item.id === scan.id ? updatedScan : item)));
    pushToast('Photo saved to cloud archive');
    return imageUrl;
  };

  const handleProjectImageResolved = (projectId: string, imageUrl: string) => {
    const patchList = (list: ProjectRecommendation[]) =>
      list.map((item) => (item.id === projectId ? { ...item, imageUrl } : item));

    setActiveScan((prev) =>
      prev
        ? {
            ...prev,
            reuseIdeas: patchList(prev.reuseIdeas),
            upcycleIdeas: patchList(prev.upcycleIdeas),
            recycleGuidance: patchList(prev.recycleGuidance),
          }
        : prev,
    );

    setScans((prev) =>
      prev.map((scan) => ({
        ...scan,
        reuseIdeas: patchList(scan.reuseIdeas),
        upcycleIdeas: patchList(scan.upcycleIdeas),
        recycleGuidance: patchList(scan.recycleGuidance),
      })),
    );

    setCombineResult((prev) =>
      prev ? { ...prev, projects: patchList(prev.projects) } : prev,
    );

    setSelectedProject((prev) =>
      prev.id === projectId ? { ...prev, imageUrl } : prev,
    );

    setSavedProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, imageUrl } : p)),
    );
  };

  const getProjectFlags = (projectId: string) => {
    const found = savedProjects.find((p) => p.id === projectId);
    return {
      isFavorite: Boolean(found?.isFavorite),
      isCompleted: Boolean(found?.isCompleted),
    };
  };

  const handleToggleFavorite = (project: ProjectRecommendation) => {
    const existing = savedProjects.find((p) => p.id === project.id);
    const nextFavorite = !(existing?.isFavorite ?? false);
    const nextRecord: SavedProjectRecord = {
      ...project,
      isFavorite: nextFavorite,
      isCompleted: existing?.isCompleted ?? false,
      updatedAtIso: new Date().toISOString(),
    };

    const nextProjects = existing
      ? savedProjects.map((p) => (p.id === project.id ? nextRecord : p))
      : [nextRecord, ...savedProjects];
    setSavedProjects(nextProjects);

    const savedCount = nextProjects.filter((p) => p.isFavorite).length;
    const nextSummary: UserActivitySummary = {
      ...summary,
      savedCount,
    };
    setSummary(nextSummary);
    pushToast(nextFavorite ? 'Saved project to Profile' : 'Removed from Saved projects', 'info');

    if (user) {
      void saveOrUpdateProject(user.uid, nextRecord);
      void syncUserMetrics(user.uid, nextSummary);
    }
  };

  const handleToggleComplete = (project: ProjectRecommendation) => {
    const existing = savedProjects.find((p) => p.id === project.id);
    const wasCompleted = existing?.isCompleted ?? false;
    const nextCompleted = !wasCompleted;
    const nextRecord: SavedProjectRecord = {
      ...project,
      isFavorite: existing?.isFavorite ?? false,
      isCompleted: nextCompleted,
      updatedAtIso: new Date().toISOString(),
    };

    const nextProjects = existing
      ? savedProjects.map((p) => (p.id === project.id ? nextRecord : p))
      : [nextRecord, ...savedProjects];
    setSavedProjects(nextProjects);

    const completedCount = nextProjects.filter((p) => p.isCompleted).length;
    const pointsDelta = nextCompleted ? 50 : -50;
    const nextSummary: UserActivitySummary = {
      ...summary,
      completedCount,
      ecoPoints: Math.max(0, summary.ecoPoints + pointsDelta),
    };
    setSummary(nextSummary);
    pushToast(
      nextCompleted ? 'Project completed (+50 Eco Points)' : 'Completion status updated',
      nextCompleted ? 'success' : 'info',
    );

    if (user) {
      void saveOrUpdateProject(user.uid, nextRecord);
      void syncUserMetrics(user.uid, nextSummary);
    }
  };

  const handleJoinChallenge = (challengeId: string) => {
    const nextState: ChallengeProgressState = {
      challengeId,
      joined: true,
      progress: 0,
      completed: false,
    };
    setChallengeStates((prev) => ({ ...prev, [challengeId]: nextState }));
    pushToast('Challenge joined');
    if (user) {
      void saveChallengeProgressToFirestore(user.uid, nextState);
    }
  };

  const handleAdvanceChallenge = (
    challengeId: string,
    targetCount: number,
    reward: number,
  ) => {
    const prev = challengeStates[challengeId] || {
      challengeId,
      joined: true,
      progress: 0,
      completed: false,
    };
    if (prev.completed) return;

    const nextProgress = Math.min(targetCount, prev.progress + 1);
    const nowCompleted = nextProgress >= targetCount;
    const nextState: ChallengeProgressState = {
      challengeId,
      joined: true,
      progress: nextProgress,
      completed: nowCompleted,
    };
    setChallengeStates((prevMap) => ({ ...prevMap, [challengeId]: nextState }));

    if (nowCompleted) {
      const nextSummary: UserActivitySummary = {
        ...summary,
        ecoPoints: summary.ecoPoints + reward,
      };
      setSummary(nextSummary);
      pushToast(`Challenge completed (+${reward} Eco Points)`);
      if (user) {
        void syncUserMetrics(user.uid, nextSummary);
      }
    } else {
      pushToast(`Challenge progress logged (${nextProgress}/${targetCount})`, 'info');
    }

    if (user) {
      void saveChallengeProgressToFirestore(user.uid, nextState);
    }
  };

  const handleSelectConversation = useCallback(
    (conversationId: string) => {
      const target = conversations.find((c) => c.id === conversationId);
      if (!target) return;

      const resolvedProject = target.focusedProjectId
        ? target.attachedScans
            .flatMap((s) => [...s.reuseIdeas, ...s.upcycleIdeas, ...s.recycleGuidance])
            .find((p) => p.id === target.focusedProjectId) || null
        : null;

      lastSyncedSignatureRef.current = buildConversationSignature(
        target.id,
        target.messages,
        target.attachedScans,
        target.language || 'auto',
        resolvedProject?.id || null,
      );

      setActiveConversationId(target.id);
      setUnifiedMessages(target.messages);
      setConversationScans(target.attachedScans);
      setAssistantLanguage(target.language || 'auto');
      setConversationFocusedProject(resolvedProject);
      if (target.attachedScans.length > 0) {
        setActiveScan(target.attachedScans[target.attachedScans.length - 1]);
      }
      pushToast(`Resumed "${target.title}"`, 'info');
    },
    [conversations, pushToast],
  );

  const handleStartNewConversation = useCallback(() => {
    const freshId = generateConversationId();
    lastSyncedSignatureRef.current = '';
    setActiveConversationId(freshId);
    setUnifiedMessages([]);
    setConversationScans([]);
    setConversationFocusedProject(null);
  }, []);

  const handleResetCurrentConversation = useCallback(() => {
    const deletingId = activeConversationId;
    const freshId = generateConversationId();
    lastSyncedSignatureRef.current = '';
    setConversations((prev) => prev.filter((c) => c.id !== deletingId));
    setActiveConversationId(freshId);
    setUnifiedMessages([]);
    setConversationScans([]);
    setConversationFocusedProject(null);
    if (user) {
      void deleteUserConversation(user.uid, deletingId).catch(() => {
        // Ignore if conversation was not yet written to Firestore
      });
    }
    pushToast('Current conversation cleared', 'info');
  }, [activeConversationId, pushToast, user]);

  const handleDeleteConversation = useCallback(
    (conversationId: string) => {
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      if (conversationId === activeConversationId) {
        lastSyncedSignatureRef.current = '';
        setActiveConversationId(generateConversationId());
        setUnifiedMessages([]);
        setConversationScans([]);
        setConversationFocusedProject(null);
      }
      if (user) {
        void deleteUserConversation(user.uid, conversationId).catch((err) => {
          console.error('Failed to delete conversation:', err);
          setHistoryError('Could not delete conversation from cloud storage.');
        });
      }
      pushToast('Conversation deleted', 'info');
    },
    [activeConversationId, pushToast, user],
  );

  const handleRetryLoadHistory = useCallback(() => {
    if (user) {
      void fetchCloudConversations(user.uid);
    } else {
      setHistoryError(null);
      setConversations(loadGuestConversations());
    }
  }, [fetchCloudConversations, user]);

  const handleResetGuestData = () => {
    if (user) return;
    try {
      window.localStorage.removeItem(LOCAL_STORAGE_KEY);
      window.localStorage.removeItem(PREFERENCES_STORAGE_KEY);
      window.localStorage.removeItem(CONVERSATIONS_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
    setSummary({
      ecoPoints: 0,
      scannedCount: 0,
      completedCount: 0,
      savedCount: 0,
    });
    setScans(SAMPLE_RECENT_SCANS);
    setActiveScan(null);
    setSavedProjects([]);
    setChallengeStates({});
    lastSyncedSignatureRef.current = '';
    setConversations([]);
    setActiveConversationId(generateConversationId());
    setUnifiedMessages([]);
    setConversationScans([]);
    setConversationFocusedProject(null);
    setAssistantInteractionMode('text');
    setPreferences(DEFAULT_PREFERENCES);
    pushToast('Local guest session reset', 'info');
  };

  const activeProjectFlags = getProjectFlags(selectedProject.id);
  const isAssistantRoute = route === 'assistant';
  const hideMobileNav = isKeyboardOpen;

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <div
          className={`${
            isAssistantRoute ? 'app-shell-locked' : 'app-shell'
          } flex flex-col md:flex-row bg-[#F8F8F3] text-[#202923]`}
        >
          {/* Desktop Navigation Sidebar */}
          <DesktopSidebar
            activeRoute={route}
            onNavigate={navigate}
            user={user}
            ecoPoints={summary.ecoPoints}
          />

          {/* Content Column */}
          <div
            className={`flex-1 min-w-0 min-h-0 flex flex-col ${
              isAssistantRoute ? 'h-full overflow-hidden' : 'md:h-full md:overflow-hidden'
            }`}
          >
            <MobileTopBar onNavigate={navigate} ecoPoints={summary.ecoPoints} />

            {isAssistantRoute ? (
              <main
                ref={mainScrollRef}
                className={`flex-1 min-h-0 flex flex-col overflow-hidden max-w-6xl w-full mx-auto px-0 sm:px-6 lg:px-10 pt-0 sm:pt-5 ${
                  hideMobileNav
                    ? 'pb-0 sm:pb-5'
                    : 'pb-[calc(4rem+env(safe-area-inset-bottom,0px))] md:pb-5'
                }`}
              >
                <AIAssistantScreen
                  messages={unifiedMessages}
                  attachedScans={conversationScans}
                  selectedProject={conversationFocusedProject}
                  selectedLanguage={assistantLanguage}
                  interactionMode={assistantInteractionMode}
                  isKeyboardOpen={isKeyboardOpen}
                  conversations={conversations}
                  activeConversationId={activeConversationId}
                  historyLoading={historyLoading}
                  historyError={historyError}
                  onAppendMessages={handleAppendAssistantMessages}
                  onSelectProject={setConversationFocusedProject}
                  onLanguageChange={setAssistantLanguage}
                  onInteractionModeChange={setAssistantInteractionMode}
                  onOpenProject={handleOpenProject}
                  onResetConversation={handleResetCurrentConversation}
                  onSelectConversation={handleSelectConversation}
                  onDeleteConversation={handleDeleteConversation}
                  onRetryLoadHistory={handleRetryLoadHistory}
                  onStartNewConversation={handleStartNewConversation}
                  onNavigate={navigate}
                />
              </main>
            ) : (
              <main
                ref={mainScrollRef}
                className="flex-1 md:min-h-0 md:overflow-y-auto md:overscroll-y-contain"
              >
                <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-10 pt-4 sm:pt-8 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:pb-12">
                  <motion.div
                    key={route}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  >
                    {route === 'home' && (
                      <HomeDashboard
                        user={user}
                        summary={summary}
                        recentScans={scans}
                        featuredProjects={trendingProjects}
                        onNavigate={navigate}
                        onSelectScan={handleSelectScan}
                        onOpenProject={handleOpenProject}
                      />
                    )}

                    {route === 'explore' && (
                      <ExploreScreen
                        projects={DISCOVER_PROJECTS}
                        savedProjects={savedProjects}
                        defaultBeginnerOnly={preferences.beginnerOnlyExplore}
                        onOpenProject={handleOpenProject}
                        onToggleFavorite={handleToggleFavorite}
                        onNavigate={navigate}
                      />
                    )}

                    {route === 'scanner' && (
                      <PlasticScanner
                        activeScan={activeScan}
                        user={user}
                        chatMessages={unifiedMessages}
                        attachedScans={conversationScans}
                        selectedChatProject={conversationFocusedProject}
                        assistantLanguage={assistantLanguage}
                        showVisualDisclaimers={preferences.showVisualDisclaimers}
                        conversations={conversations}
                        activeConversationId={activeConversationId}
                        historyLoading={historyLoading}
                        historyError={historyError}
                        onScanComplete={handleScanComplete}
                        onOpenProject={handleOpenProject}
                        onSavePhotoToCloud={handleSavePhotoToCloud}
                        onProjectImageResolved={handleProjectImageResolved}
                        onAppendChatMessages={handleAppendAssistantMessages}
                        onSelectChatProject={setConversationFocusedProject}
                        onAssistantLanguageChange={setAssistantLanguage}
                        onSelectConversation={handleSelectConversation}
                        onDeleteConversation={handleDeleteConversation}
                        onRetryLoadHistory={handleRetryLoadHistory}
                        onStartNewConversation={handleStartNewConversation}
                        onResetConversation={handleResetCurrentConversation}
                        onOpenAssistant={(mode) => {
                          if (activeScan) {
                            ensureScanInConversation(activeScan);
                          }
                          setAssistantInteractionMode(mode);
                          setRoute('assistant');
                        }}
                      />
                    )}

                    {route === 'combine' && (
                      <WhatCanIMake
                        lastResult={combineResult}
                        onResultReady={setCombineResult}
                        onOpenProject={handleOpenProject}
                        onProjectImageResolved={handleProjectImageResolved}
                      />
                    )}

                    {route === 'guide' && <RecyclingGuide />}

                    {route === 'community' && (
                      <CommunityChallenges
                        challengeStates={challengeStates}
                        onJoinChallenge={handleJoinChallenge}
                        onAdvanceChallenge={handleAdvanceChallenge}
                      />
                    )}

                    {route === 'profile' && (
                      <ProfileActivity
                        user={user}
                        authLoading={authLoading}
                        summary={summary}
                        savedProjects={savedProjects}
                        scans={scans}
                        preferences={preferences}
                        onUpdatePreferences={setPreferences}
                        onResetGuestData={handleResetGuestData}
                        onSignIn={async () => {
                          await signInWithGoogle();
                          pushToast('Signed in with Google');
                        }}
                        onSignOut={async () => {
                          await signOutUser();
                          pushToast('Signed out', 'info');
                        }}
                        onOpenProject={handleOpenProject}
                        onSelectScan={handleSelectScan}
                        onNavigate={navigate}
                      />
                    )}

                    {route === 'project-detail' && (
                      <ProjectDetails
                        project={selectedProject}
                        isFavorite={activeProjectFlags.isFavorite}
                        isCompleted={activeProjectFlags.isCompleted}
                        onBack={() => navigate(previousRoute)}
                        onToggleFavorite={handleToggleFavorite}
                        onToggleComplete={handleToggleComplete}
                        onAskAiAboutProject={handleAskAiAboutProject}
                        onProjectImageResolved={handleProjectImageResolved}
                      />
                    )}
                  </motion.div>
                </div>

                <footer className="hidden md:block border-t border-[#E5EAE4] bg-white/70">
                  <div className="max-w-6xl mx-auto px-6 lg:px-10 py-5 flex items-center justify-between text-xs text-[#78847C]">
                    <span>RePlast · Don&apos;t Throw It. Transform It.</span>
                    <span>Visual identification is an estimate; verify local recycling rules.</span>
                  </div>
                </footer>
              </main>
            )}

            <MobileBottomNav
              activeRoute={route}
              onNavigate={navigate}
              hidden={hideMobileNav}
            />
          </div>

          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </div>
      </MotionConfig>
    </ErrorBoundary>
  );
}

import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  getDownloadURL,
  getStorage,
  ref,
  uploadBytes,
} from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  ChallengeProgressState,
  ChatMessage,
  ConversationSession,
  SavedProjectRecord,
  ScanAnalysisResult,
  UserActivitySummary,
} from '../types/replast';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testFirestoreConnection();

export async function signInWithGoogle(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

function clampStr(val: string | undefined, maxLen: number, fallback = ''): string {
  const s = (val ?? fallback).trim();
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `item_${Date.now()}`;
}

export async function ensureUserProfile(
  user: User,
  initialSummary?: UserActivitySummary,
): Promise<UserActivitySummary> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      return {
        ecoPoints: typeof data.ecoPoints === 'number' ? data.ecoPoints : 0,
        scannedCount: typeof data.scannedCount === 'number' ? data.scannedCount : 0,
        completedCount: typeof data.completedCount === 'number' ? data.completedCount : 0,
        savedCount: typeof data.savedCount === 'number' ? data.savedCount : 0,
      };
    }

    const summary: UserActivitySummary = initialSummary ?? {
      ecoPoints: 0,
      scannedCount: 0,
      completedCount: 0,
      savedCount: 0,
    };

    await setDoc(userRef, {
      uid: user.uid,
      displayName: clampStr(user.displayName || 'RePlast Member', 100, 'RePlast Member'),
      ecoPoints: Math.max(0, summary.ecoPoints),
      scannedCount: Math.max(0, summary.scannedCount),
      completedCount: Math.max(0, summary.completedCount),
      savedCount: Math.max(0, summary.savedCount),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return summary;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function syncUserMetrics(
  userId: string,
  summary: UserActivitySummary,
): Promise<void> {
  const userPath = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      ecoPoints: Math.max(0, Math.min(10000000, summary.ecoPoints)),
      scannedCount: Math.max(0, Math.min(1000000, summary.scannedCount)),
      completedCount: Math.max(0, Math.min(1000000, summary.completedCount)),
      savedCount: Math.max(0, Math.min(1000000, summary.savedCount)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function uploadOptionalScanPhoto(
  userId: string,
  scanId: string,
  file: File,
): Promise<{ imageUrl: string; storagePath: string }> {
  const safeId = sanitizeId(scanId);
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const storagePath = `users/${userId}/scans/${safeId}.${ext}`;
  const storageRef = ref(storage, storagePath);
  await uploadBytes(storageRef, file, { contentType: file.type });
  const imageUrl = await getDownloadURL(storageRef);
  return { imageUrl, storagePath };
}

export async function saveScanRecord(
  userId: string,
  scan: ScanAnalysisResult,
  optionalImage?: { imageUrl: string; storagePath: string },
): Promise<void> {
  const safeId = sanitizeId(scan.id);
  const scanPath = `users/${userId}/scans/${safeId}`;
  const recommendations = [
    ...scan.reuseIdeas,
    ...scan.upcycleIdeas,
    ...scan.recycleGuidance,
  ]
    .slice(0, 12)
    .map((rec) => ({
      id: sanitizeId(rec.id),
      name: clampStr(rec.name, 140),
      category: rec.category,
      description: clampStr(rec.description, 600),
      difficulty: rec.difficulty,
      estimatedTime: clampStr(rec.estimatedTime, 60),
      requiredMaterials: rec.requiredMaterials.slice(0, 12).map((m) => clampStr(m, 140)),
      steps: rec.steps.slice(0, 12).map((s) => clampStr(s, 280)),
      safetyNotes: clampStr(rec.safetyNotes, 500),
    }));

  const payload: Record<string, unknown> = {
    id: safeId,
    userId,
    objectName: clampStr(scan.objectName, 120, 'Plastic Item'),
    plasticType: scan.plasticType,
    resinCode: clampStr(scan.resinCode, 24, 'Unknown'),
    confidence: scan.confidence,
    confidencePercent: Math.max(0, Math.min(100, Math.round(scan.confidencePercent))),
    materialReasoning: clampStr(scan.materialReasoning, 800, 'Visual assessment.'),
    visualDisclaimer: clampStr(scan.visualDisclaimer, 400, 'Visual identification is not laboratory testing.'),
    recommendations,
    createdAt: serverTimestamp(),
  };

  if (optionalImage) {
    payload.imageUrl = clampStr(optionalImage.imageUrl, 1000);
    payload.storagePath = clampStr(optionalImage.storagePath, 300);
  }

  try {
    await setDoc(doc(db, 'users', userId, 'scans', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, scanPath);
  }
}

export async function attachPhotoToExistingScan(
  userId: string,
  scanId: string,
  imageUrl: string,
  storagePath: string,
): Promise<void> {
  const safeId = sanitizeId(scanId);
  const scanPath = `users/${userId}/scans/${safeId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'scans', safeId), {
      imageUrl: clampStr(imageUrl, 1000),
      storagePath: clampStr(storagePath, 300),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, scanPath);
  }
}

export async function loadUserScans(userId: string): Promise<ScanAnalysisResult[]> {
  const scansPath = `users/${userId}/scans`;
  try {
    const q = query(collection(db, 'users', userId, 'scans'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const recs = Array.isArray(data.recommendations) ? data.recommendations : [];
      const createdAtIso =
        data.createdAt && typeof data.createdAt.toDate === 'function'
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString();

      return {
        id: String(data.id || d.id),
        objectName: String(data.objectName || 'Plastic Item'),
        plasticType: data.plasticType || 'UNKNOWN',
        resinCode: String(data.resinCode || 'Unknown'),
        confidence: data.confidence || 'Uncertain',
        confidencePercent: typeof data.confidencePercent === 'number' ? data.confidencePercent : 50,
        materialReasoning: String(data.materialReasoning || ''),
        visualDisclaimer: String(data.visualDisclaimer || ''),
        recyclingEligibility: 'Check Local Drop-Off',
        reuseIdeas: recs.filter((r) => r.category === 'Reuse'),
        upcycleIdeas: recs.filter((r) => r.category === 'Upcycle'),
        recycleGuidance: recs.filter((r) => r.category === 'Recycle'),
        createdAtIso,
        imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
        storagePath: typeof data.storagePath === 'string' ? data.storagePath : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, scansPath);
  }
}

export async function saveOrUpdateProject(
  userId: string,
  project: SavedProjectRecord,
): Promise<void> {
  const safeId = sanitizeId(project.id);
  const projectPath = `users/${userId}/projects/${safeId}`;
  const docRef = doc(db, 'users', userId, 'projects', safeId);

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        isFavorite: Boolean(project.isFavorite),
        isCompleted: Boolean(project.isCompleted),
        updatedAt: serverTimestamp(),
      });
    } else {
      const payload: Record<string, unknown> = {
        id: safeId,
        userId,
        title: clampStr(project.name, 140, 'Upcycle Project'),
        category: project.category,
        description: clampStr(project.description, 1000, 'Transform plastic waste safely.'),
        difficulty: project.difficulty,
        estimatedTime: clampStr(project.estimatedTime, 60, '20 mins'),
        materials: project.requiredMaterials.slice(0, 20).map((m) => clampStr(m, 140)),
        steps: project.steps.slice(0, 20).map((s) => clampStr(s, 300)),
        safetyNotes: clampStr(project.safetyNotes, 600, 'Wear gloves if trimming rigid edges.'),
        plasticTypes: (project.plasticTypes && project.plasticTypes.length > 0
          ? project.plasticTypes
          : ['PET']
        )
          .slice(0, 10)
          .map((t) => clampStr(t, 40)),
        isFavorite: Boolean(project.isFavorite),
        isCompleted: Boolean(project.isCompleted),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (project.imageUrl) {
        payload.imageUrl = clampStr(project.imageUrl, 1000);
      }
      await setDoc(docRef, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, projectPath);
  }
}

export async function loadUserProjects(userId: string): Promise<SavedProjectRecord[]> {
  const projectsPath = `users/${userId}/projects`;
  try {
    const q = query(collection(db, 'users', userId, 'projects'), orderBy('updatedAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const updatedAtIso =
        data.updatedAt && typeof data.updatedAt.toDate === 'function'
          ? data.updatedAt.toDate().toISOString()
          : new Date().toISOString();
      return {
        id: String(data.id || d.id),
        name: String(data.title || 'Project'),
        category: data.category || 'Upcycle',
        description: String(data.description || ''),
        difficulty: data.difficulty || 'Easy',
        estimatedTime: String(data.estimatedTime || '15 mins'),
        requiredMaterials: Array.isArray(data.materials) ? data.materials : [],
        steps: Array.isArray(data.steps) ? data.steps : [],
        safetyNotes: String(data.safetyNotes || ''),
        plasticTypes: Array.isArray(data.plasticTypes) ? data.plasticTypes : [],
        imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
        isFavorite: Boolean(data.isFavorite),
        isCompleted: Boolean(data.isCompleted),
        updatedAtIso,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, projectsPath);
  }
}

export async function saveChallengeProgressToFirestore(
  userId: string,
  state: ChallengeProgressState,
): Promise<void> {
  const safeId = sanitizeId(state.challengeId);
  const path = `users/${userId}/challenges/${safeId}`;
  const docRef = doc(db, 'users', userId, 'challenges', safeId);

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const prev = existingSnap.data();
      if (prev.completed === true) {
        return;
      }
      await updateDoc(docRef, {
        progress: Math.max(0, Math.min(100, state.progress)),
        completed: Boolean(state.completed),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        challengeId: safeId,
        userId,
        joined: Boolean(state.joined),
        progress: Math.max(0, Math.min(100, state.progress)),
        completed: Boolean(state.completed),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserChallenges(
  userId: string,
): Promise<Record<string, ChallengeProgressState>> {
  const path = `users/${userId}/challenges`;
  try {
    const snap = await getDocs(collection(db, 'users', userId, 'challenges'));
    const result: Record<string, ChallengeProgressState> = {};
    for (const d of snap.docs) {
      const data = d.data();
      const id = String(data.challengeId || d.id);
      result[id] = {
        challengeId: id,
        joined: Boolean(data.joined),
        progress: typeof data.progress === 'number' ? data.progress : 0,
        completed: Boolean(data.completed),
      };
    }
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function compactMessagesForFirestore(messages: ChatMessage[]): string {
  const sliced = messages.slice(-60).map((m) => ({
    ...m,
    content: clampStr(m.content, 3500),
    ...(m.attachments
      ? {
          attachments: m.attachments.slice(0, 3).map((att) => ({
            ...att,
            previewUrl:
              att.previewUrl && att.previewUrl.length <= 45000 && !att.previewUrl.startsWith('blob:')
                ? att.previewUrl
                : undefined,
          })),
        }
      : {}),
  }));
  let json = JSON.stringify(sliced);
  if (json.length > 520000) {
    const stripped = sliced.map((m) => ({
      ...m,
      attachments: m.attachments?.map((att) => ({ ...att, previewUrl: undefined })),
      analyzedScans: undefined,
    }));
    json = JSON.stringify(stripped).slice(0, 520000);
  }
  return json;
}

function compactScansForFirestore(scans: ScanAnalysisResult[]): string {
  const sliced = scans.slice(-12).map((s) => ({
    ...s,
    imageUrl:
      s.imageUrl && s.imageUrl.length <= 45000 && !s.imageUrl.startsWith('blob:')
        ? s.imageUrl
        : undefined,
    reuseIdeas: s.reuseIdeas.slice(0, 2).map((r) => ({ ...r, imageUrl: undefined })),
    upcycleIdeas: s.upcycleIdeas.slice(0, 4).map((r) => ({ ...r, imageUrl: undefined })),
    recycleGuidance: s.recycleGuidance.slice(0, 2).map((r) => ({ ...r, imageUrl: undefined })),
  }));
  let json = JSON.stringify(sliced);
  if (json.length > 280000) {
    const stripped = sliced.map((s) => ({ ...s, imageUrl: undefined }));
    json = JSON.stringify(stripped).slice(0, 280000);
  }
  return json;
}

export async function saveConversationRecord(
  userId: string,
  session: ConversationSession,
): Promise<void> {
  const safeId = sanitizeId(session.id);
  const convPath = `users/${userId}/conversations/${safeId}`;
  const docRef = doc(db, 'users', userId, 'conversations', safeId);
  const title = clampStr(session.title, 118, 'RePlast Conversation');
  const language = clampStr(session.language, 30, 'auto');
  const messagesJson = compactMessagesForFirestore(session.messages);
  const attachedScansJson = compactScansForFirestore(session.attachedScans);
  const messageCount = Math.max(0, Math.min(200, session.messages.length));
  const focusedProjectId = session.focusedProjectId ? sanitizeId(session.focusedProjectId) : null;

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        title,
        language,
        messagesJson,
        attachedScansJson,
        focusedProjectId,
        messageCount,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        id: safeId,
        userId,
        title,
        language,
        messagesJson,
        attachedScansJson,
        focusedProjectId,
        messageCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, convPath);
  }
}

export async function loadUserConversations(userId: string): Promise<ConversationSession[]> {
  const convsPath = `users/${userId}/conversations`;
  try {
    const q = query(
      collection(db, 'users', userId, 'conversations'),
      orderBy('updatedAt', 'desc'),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      let messages: ChatMessage[] = [];
      let attachedScans: ScanAnalysisResult[] = [];
      try {
        const parsedMsgs = JSON.parse(String(data.messagesJson || '[]'));
        if (Array.isArray(parsedMsgs)) messages = parsedMsgs;
      } catch {
        messages = [];
      }
      try {
        const parsedScans = JSON.parse(String(data.attachedScansJson || '[]'));
        if (Array.isArray(parsedScans)) attachedScans = parsedScans;
      } catch {
        attachedScans = [];
      }

      const createdAtIso =
        data.createdAt && typeof data.createdAt.toDate === 'function'
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString();
      const updatedAtIso =
        data.updatedAt && typeof data.updatedAt.toDate === 'function'
          ? data.updatedAt.toDate().toISOString()
          : createdAtIso;

      return {
        id: String(data.id || d.id),
        title: String(data.title || 'RePlast Conversation'),
        createdAtIso,
        updatedAtIso,
        language: typeof data.language === 'string' ? data.language : 'auto',
        messages,
        attachedScans,
        focusedProjectId:
          typeof data.focusedProjectId === 'string' ? data.focusedProjectId : null,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, convsPath);
  }
}

export async function deleteUserConversation(
  userId: string,
  conversationId: string,
): Promise<void> {
  const safeId = sanitizeId(conversationId);
  const convPath = `users/${userId}/conversations/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'conversations', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, convPath);
  }
}

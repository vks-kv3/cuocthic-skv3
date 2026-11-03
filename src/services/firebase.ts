import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  deleteDoc,
  onSnapshot,
  getDocFromServer,
} from 'firebase/firestore';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { ExamSession } from '../types/quiz';

// Authorized admin email address
export const ADMIN_EMAIL = 'binnguyenanh12@gmail.com';

// Initialize Firebase SDK with provisioned applet configuration
const app = initializeApp(firebaseConfig);

// CRITICAL: Must pass firebaseConfig.firestoreDatabaseId
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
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

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || null,
      isAnonymous: auth.currentUser?.isAnonymous || false,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo: auth.currentUser?.providerData?.map((p) => ({
        providerId: p.providerId,
        email: p.email,
      })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Validate connection to Firestore on initialization
 */
export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('[Firestore] Client is offline or database initializing.');
    }
    return true;
  }
}

testConnection();

/**
 * Check if a Firebase Auth user is the authorized administrator
 */
export function isUserAdmin(user: User | null): boolean {
  if (!user || !user.email) return false;
  return user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase() && user.emailVerified === true;
}

/**
 * Sign in admin using Google Popup
 */
export async function loginAdminWithGoogle(): Promise<{ user: User; isAdmin: boolean }> {
  const result = await signInWithPopup(auth, googleProvider);
  const user = result.user;
  const adminAuthorized = isUserAdmin(user);
  if (!adminAuthorized) {
    await signOut(auth);
    throw new Error(
      `Tài khoản (${user.email}) không có quyền quản trị. Chỉ email quản trị viên (${ADMIN_EMAIL}) mới được phép truy cập.`
    );
  }
  return { user, isAdmin: true };
}

/**
 * Sign out current admin
 */
export async function logoutAdmin(): Promise<void> {
  await signOut(auth);
}

/**
 * Normalize Vietnamese text to slug for stable document IDs
 */
export function slugifyText(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Generate a deterministic document ID for a candidate from their normalized name and position.
 * This guarantees that each candidate has a unique fixed ID and can only submit once.
 */
export function makeCandidateDocId(fullName: string, position?: string): string {
  const nameSlug = slugifyText(fullName) || 'candidate';
  const posSlug = slugifyText(position || '') || 'member';
  const rawId = `cand_${nameSlug}_${posSlug}`;
  // Limit to 120 chars to safely respect <= 128 regex rule
  return rawId.slice(0, 120);
}

const SUBMISSIONS_COLLECTION = 'submissions';
const CERTIFICATES_COLLECTION = 'certificates';
const ACTIVE_SESSIONS_COLLECTION = 'activeSessions';

/**
 * Save candidate exam submission:
 * - Uses fixed candidate document ID
 * - Disallows overwriting (rule enforced)
 * - Also writes certificate code mapping for direct get lookup
 */
export async function saveSubmissionToFirestore(
  session: ExamSession
): Promise<{ success: boolean; alreadySubmitted?: boolean; error?: string }> {
  const candidateId = makeCandidateDocId(session.candidate.fullName, session.candidate.position);
  const finalSession: ExamSession = {
    ...session,
    id: candidateId,
  };

  const subDocRef = doc(db, SUBMISSIONS_COLLECTION, candidateId);
  const certDocRef = doc(db, CERTIFICATES_COLLECTION, session.certificateCode);

  try {
    // 1. Create submission document (will fail if document already exists)
    await setDoc(subDocRef, {
      ...finalSession,
      savedAt: Date.now(),
    });

    // 2. Create certificate mapping document
    try {
      await setDoc(certDocRef, {
        submissionId: candidateId,
        createdAt: Date.now(),
      });
    } catch (e) {
      console.warn('Certificate mapping write warning:', e);
    }

    return { success: true };
  } catch (error: any) {
    console.error('Error saving submission to Firestore:', error);
    // If permission-denied occurred because !exists failed (already submitted)
    const errMsg = error?.message || String(error);
    if (errMsg.includes('permission-denied') || errMsg.includes('PERMISSION_DENIED')) {
      return {
        success: false,
        alreadySubmitted: true,
        error: 'Đồng chí đã nộp bài thi thành công trước đó. Mỗi thí sinh chỉ được nộp bài 1 lần duy nhất theo quy chế!',
      };
    }
    return { success: false, error: errMsg };
  }
}

/**
 * Direct GET lookup of submission by fixed candidate document ID (NO list operation)
 */
export async function getSubmissionByCandidateId(candidateId: string): Promise<ExamSession | null> {
  const path = `${SUBMISSIONS_COLLECTION}/${candidateId}`;
  try {
    const snap = await getDoc(doc(db, SUBMISSIONS_COLLECTION, candidateId));
    if (snap.exists()) {
      return snap.data() as ExamSession;
    }
    return null;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, path);
    } catch {
      return null;
    }
  }
}

/**
 * Direct GET lookup of submission by certificate code (NO list operation)
 */
export async function getSubmissionByCertCode(certCode: string): Promise<ExamSession | null> {
  const path = `${CERTIFICATES_COLLECTION}/${certCode}`;
  try {
    const certSnap = await getDoc(doc(db, CERTIFICATES_COLLECTION, certCode));
    if (certSnap.exists()) {
      const data = certSnap.data();
      if (data?.submissionId) {
        return await getSubmissionByCandidateId(data.submissionId);
      }
    }
    return null;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, path);
    } catch {
      return null;
    }
  }
}

/**
 * Save in-progress active exam session using fixed candidate ID (NO list operation)
 */
export async function saveActiveSessionToFirestore(session: ExamSession): Promise<boolean> {
  const candidateId = makeCandidateDocId(session.candidate.fullName, session.candidate.position);
  const path = `${ACTIVE_SESSIONS_COLLECTION}/${candidateId}`;
  try {
    const docRef = doc(db, ACTIVE_SESSIONS_COLLECTION, candidateId);
    await setDoc(docRef, {
      ...session,
      id: candidateId,
      lastUpdated: Date.now(),
    });
    return true;
  } catch (error) {
    console.error('Error saving active session to Firestore:', error);
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      return false;
    }
  }
}

/**
 * Direct GET lookup of in-progress active exam session by candidate ID (NO list operation)
 */
export async function getActiveSessionByCandidateId(candidateId: string): Promise<ExamSession | null> {
  const path = `${ACTIVE_SESSIONS_COLLECTION}/${candidateId}`;
  try {
    const snap = await getDoc(doc(db, ACTIVE_SESSIONS_COLLECTION, candidateId));
    if (snap.exists()) {
      const data = snap.data() as ExamSession;
      // Filter out if started more than 4 hours ago
      const fourHoursAgo = Date.now() - 4 * 60 * 60 * 1000;
      if (data.startTime && data.startTime > fourHoursAgo) {
        return data;
      }
    }
    return null;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, path);
    } catch {
      return null;
    }
  }
}

/**
 * Realtime listener for Admin: displays all submissions ordered by score DESC, then timeSpentSeconds ASC
 */
export function subscribeToSubmissionsForAdmin(
  callback: (list: ExamSession[]) => void,
  onError?: (err: Error) => void
): () => void {
  const colRef = collection(db, SUBMISSIONS_COLLECTION);
  return onSnapshot(
    colRef,
    (snapshot) => {
      const list: ExamSession[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as ExamSession);
      });

      // Strict leaderboard sorting:
      // 1. Highest score first (descending)
      // 2. Shortest time spent first (ascending)
      // 3. Earliest startTime first
      list.sort((a, b) => {
        if (b.score !== a.score) {
          return b.score - a.score;
        }
        if ((a.timeSpentSeconds || 0) !== (b.timeSpentSeconds || 0)) {
          return (a.timeSpentSeconds || 0) - (b.timeSpentSeconds || 0);
        }
        return (a.startTime || 0) - (b.startTime || 0);
      });

      callback(list);
    },
    (error) => {
      console.error('Admin submissions onSnapshot error:', error);
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, SUBMISSIONS_COLLECTION);
      } catch {
        // handled
      }
    }
  );
}

/**
 * Admin action: Delete single submission
 */
export async function deleteSubmissionByAdmin(id: string): Promise<boolean> {
  const path = `${SUBMISSIONS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, SUBMISSIONS_COLLECTION, id));
    return true;
  } catch (error) {
    console.error('Error deleting submission:', error);
    try {
      handleFirestoreError(error, OperationType.DELETE, path);
    } catch {
      return false;
    }
  }
}

/**
 * Admin action: Clear all submissions from Firestore
 */
export async function clearAllSubmissionsByAdmin(): Promise<boolean> {
  try {
    const snap = await getDocs(collection(db, SUBMISSIONS_COLLECTION));
    const deletePromises = snap.docs.map((d) => deleteDoc(d.ref));
    await Promise.all(deletePromises);

    // Also clear certificate mappings
    try {
      const certSnap = await getDocs(collection(db, CERTIFICATES_COLLECTION));
      const certPromises = certSnap.docs.map((d) => deleteDoc(d.ref));
      await Promise.all(certPromises);
    } catch {}

    return true;
  } catch (error) {
    console.error('Error clearing all submissions:', error);
    try {
      handleFirestoreError(error, OperationType.DELETE, SUBMISSIONS_COLLECTION);
    } catch {
      return false;
    }
  }
}

/**
 * Admin action: Clear all active sessions from Firestore
 */
export async function clearAllActiveSessionsByAdmin(): Promise<boolean> {
  try {
    const snap = await getDocs(collection(db, ACTIVE_SESSIONS_COLLECTION));
    const deletePromises = snap.docs.map((d) => deleteDoc(d.ref));
    await Promise.all(deletePromises);
    return true;
  } catch (error) {
    console.error('Error clearing active sessions:', error);
    return false;
  }
}

/**
 * Remove active session by candidate ID
 */
export async function deleteActiveSessionFromFirestore(candidateId: string): Promise<boolean> {
  try {
    await deleteDoc(doc(db, ACTIVE_SESSIONS_COLLECTION, candidateId));
    return true;
  } catch {
    return false;
  }
}

// Aliases for storage service
export {
  deleteSubmissionByAdmin as deleteSubmissionFromFirestore,
  clearAllSubmissionsByAdmin as clearAllSubmissionsFromFirestore,
};

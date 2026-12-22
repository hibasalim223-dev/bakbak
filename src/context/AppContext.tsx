import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  OperationType,
  handleFirestoreError,
  getTodayDateKey,
  getYesterdayDateKey,
  safeId,
} from '../lib/firebase';
import type {
  UserProfile,
  UserDocumentRecord,
  PracticeSessionRecord,
  DailyActivityRecord,
  MistakeRecord,
  SavedPlanRecord,
  EvaluationReport,
  SessionMode,
  TranscriptItem,
  ToolExecutionLog,
  VoiceOption,
} from '../types';

interface ToastMessage {
  id: string;
  tone: 'info' | 'success' | 'error';
  text: string;
}

interface AppContextValue {
  authReady: boolean;
  user: User | null;
  dataLoading: boolean;
  profile: UserProfile | null;
  documents: UserDocumentRecord[];
  sessions: PracticeSessionRecord[];
  dailyActivity: DailyActivityRecord[];
  mistakes: MistakeRecord[];
  plans: SavedPlanRecord[];
  voices: VoiceOption[];
  todayActivity: DailyActivityRecord | null;
  resumeDoc: UserDocumentRecord | null;
  jdDoc: UserDocumentRecord | null;
  comparisonDoc: UserDocumentRecord | null;
  signIn: () => Promise<void>;
  logOut: () => Promise<void>;
  refreshData: () => Promise<void>;
  updateProfile: (patch: Partial<Pick<UserProfile, 'displayName' | 'careerInterests' | 'targetRoles' | 'learningGoals' | 'preferredVoice' | 'preferredLanguage' | 'dailyGoalMinutes'>>) => Promise<void>;
  saveUserDocument: (payload: {
    docType: 'resume' | 'jd' | 'comparison';
    title: string;
    fileName?: string;
    companyInfo?: string;
    rawTextPreview?: string;
    analysis: Record<string, unknown>;
  }) => Promise<UserDocumentRecord | null>;
  deleteUserDocument: (docId: string) => Promise<void>;
  saveCompletedSession: (payload: {
    mode: SessionMode;
    category?: string;
    title: string;
    durationSeconds: number;
    wordCount: number;
    transcript: TranscriptItem[];
    toolsExecuted: ToolExecutionLog[];
    evaluation: EvaluationReport;
  }) => Promise<PracticeSessionRecord | null>;
  deleteSession: (sessionId: string) => Promise<void>;
  deleteMistake: (mistakeId: string) => Promise<void>;
  savePlan: (payload: {
    planType: 'interview_plan' | 'daily_plan' | 'weekly_report';
    title: string;
    content: Record<string, unknown>;
  }) => Promise<SavedPlanRecord | null>;
  deletePlan: (planId: string) => Promise<void>;
  clearAllMemory: () => Promise<void>;
  buildHistoryContext: () => Record<string, unknown>;
  notify: (text: string, tone?: 'info' | 'success' | 'error') => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [documents, setDocuments] = useState<UserDocumentRecord[]>([]);
  const [sessions, setSessions] = useState<PracticeSessionRecord[]>([]);
  const [dailyActivity, setDailyActivity] = useState<DailyActivityRecord[]>([]);
  const [mistakes, setMistakes] = useState<MistakeRecord[]>([]);
  const [plans, setPlans] = useState<SavedPlanRecord[]>([]);
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = safeId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, tone, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load dynamic Gemini Live voices list
  useEffect(() => {
    fetch('/api/voices')
      .then((r) => r.json())
      .then((data: { voices?: VoiceOption[] }) => {
        if (Array.isArray(data.voices)) setVoices(data.voices);
      })
      .catch(() => {
        // non-blocking
      });
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const ensureAndLoadUser = useCallback(async (uid: string, currentUser: User) => {
    setDataLoading(true);
    const userPath = `users/${uid}`;
    try {
      const userRef = doc(db, 'users', uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        const fresh: Record<string, unknown> = {
          uid,
          displayName: (currentUser.displayName || 'Candidate').slice(0, 120),
          email: (currentUser.email || '').slice(0, 200),
          careerInterests: '',
          targetRoles: '',
          learningGoals: 'Build clear, structured spoken English and placement interview readiness.',
          preferredVoice: 'Zephyr',
          preferredLanguage: 'en-US',
          dailyGoalMinutes: 30,
          currentStreak: 0,
          bestStreak: 0,
          totalSpeakingMinutes: 0,
          lastActiveDate: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, fresh);
        setProfile({
          uid,
          displayName: String(fresh.displayName),
          email: String(fresh.email),
          careerInterests: '',
          targetRoles: '',
          learningGoals: String(fresh.learningGoals),
          preferredVoice: 'Zephyr',
          preferredLanguage: 'en-US',
          dailyGoalMinutes: 30,
          currentStreak: 0,
          bestStreak: 0,
          totalSpeakingMinutes: 0,
          lastActiveDate: '',
        });
      } else {
        setProfile(snap.data() as UserProfile);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, userPath);
    }

    try {
      const [docsSnap, sessionsSnap, activitySnap, mistakesSnap, plansSnap] = await Promise.all([
        getDocs(query(collection(db, 'users', uid, 'documents'), where('ownerId', '==', uid), limit(30))),
        getDocs(query(collection(db, 'users', uid, 'sessions'), where('ownerId', '==', uid), orderBy('createdAt', 'desc'), limit(60))),
        getDocs(query(collection(db, 'users', uid, 'dailyActivity'), where('ownerId', '==', uid), limit(90))),
        getDocs(query(collection(db, 'users', uid, 'mistakes'), where('ownerId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'users', uid, 'plans'), where('ownerId', '==', uid), orderBy('createdAt', 'desc'), limit(25))),
      ]);

      setDocuments(docsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserDocumentRecord, 'id'>) })));
      setSessions(sessionsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PracticeSessionRecord, 'id'>) })));
      setDailyActivity(activitySnap.docs.map((d) => d.data() as DailyActivityRecord));
      setMistakes(
        mistakesSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MistakeRecord, 'id'>) }))
          .sort((a, b) => (b.count || 0) - (a.count || 0))
      );
      setPlans(plansSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedPlanRecord, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `users/${uid}`);
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setProfile(null);
      setDocuments([]);
      setSessions([]);
      setDailyActivity([]);
      setMistakes([]);
      setPlans([]);
      return;
    }
    ensureAndLoadUser(user.uid, user).catch((err) => {
      console.error(err);
      notify('Could not load your saved Bakbak history. Please refresh.', 'error');
    });
  }, [authReady, user, ensureAndLoadUser, notify]);

  const refreshData = useCallback(async () => {
    if (!user) return;
    await ensureAndLoadUser(user.uid, user);
  }, [user, ensureAndLoadUser]);

  const signIn = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Signed in. Your personal memory and streaks are synced.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      notify(msg.includes('popup-closed') ? 'Sign-in cancelled.' : msg, 'error');
    }
  }, [notify]);

  const logOut = useCallback(async () => {
    await signOut(auth);
    notify('Signed out.', 'info');
  }, [notify]);

  const updateProfile = useCallback(
    async (
      patch: Partial<
        Pick<
          UserProfile,
          | 'displayName'
          | 'careerInterests'
          | 'targetRoles'
          | 'learningGoals'
          | 'preferredVoice'
          | 'preferredLanguage'
          | 'dailyGoalMinutes'
        >
      >
    ) => {
      if (!user) {
        notify('Sign in to save your profile preferences.', 'info');
        return;
      }
      const path = `users/${user.uid}`;
      try {
        const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (patch.displayName !== undefined) clean.displayName = patch.displayName.slice(0, 120);
        if (patch.careerInterests !== undefined) clean.careerInterests = patch.careerInterests.slice(0, 500);
        if (patch.targetRoles !== undefined) clean.targetRoles = patch.targetRoles.slice(0, 500);
        if (patch.learningGoals !== undefined) clean.learningGoals = patch.learningGoals.slice(0, 800);
        if (patch.preferredVoice !== undefined) clean.preferredVoice = patch.preferredVoice.slice(0, 80);
        if (patch.preferredLanguage !== undefined) clean.preferredLanguage = patch.preferredLanguage.slice(0, 40);
        if (patch.dailyGoalMinutes !== undefined) {
          clean.dailyGoalMinutes = Math.min(240, Math.max(5, Number(patch.dailyGoalMinutes) || 30));
        }
        await updateDoc(doc(db, 'users', user.uid), clean);
        setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
        notify('Preferences saved.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, notify]
  );

  const saveUserDocument = useCallback(
    async (payload: {
      docType: 'resume' | 'jd' | 'comparison';
      title: string;
      fileName?: string;
      companyInfo?: string;
      rawTextPreview?: string;
      analysis: Record<string, unknown>;
    }): Promise<UserDocumentRecord | null> => {
      const id = safeId(payload.docType);
      const localRecord: UserDocumentRecord = {
        id,
        ownerId: user?.uid || 'guest',
        docType: payload.docType,
        title: payload.title.slice(0, 200),
        fileName: (payload.fileName || '').slice(0, 200),
        companyInfo: (payload.companyInfo || '').slice(0, 2000),
        rawTextPreview: (payload.rawTextPreview || '').slice(0, 6000),
        analysis: payload.analysis,
      };
      if (!user) {
        setDocuments((prev) => [localRecord, ...prev.filter((d) => d.docType !== payload.docType)]);
        notify('Analysis ready for this session. Sign in to save permanently.', 'info');
        return localRecord;
      }
      const path = `users/${user.uid}/documents/${id}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'documents', id), {
          ownerId: user.uid,
          docType: payload.docType,
          title: localRecord.title,
          fileName: localRecord.fileName || '',
          companyInfo: localRecord.companyInfo || '',
          rawTextPreview: localRecord.rawTextPreview || '',
          analysis: payload.analysis,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setDocuments((prev) => [localRecord, ...prev]);
        notify(`Saved ${payload.docType === 'jd' ? 'job description' : payload.docType} analysis.`, 'success');
        return localRecord;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, notify]
  );

  const deleteUserDocument = useCallback(
    async (docId: string) => {
      if (!user) {
        setDocuments((prev) => prev.filter((d) => d.id !== docId));
        return;
      }
      const path = `users/${user.uid}/documents/${docId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'documents', docId));
        setDocuments((prev) => prev.filter((d) => d.id !== docId));
        notify('Document deleted from memory.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user, notify]
  );

  const saveCompletedSession = useCallback(
    async (payload: {
      mode: SessionMode;
      category?: string;
      title: string;
      durationSeconds: number;
      wordCount: number;
      transcript: TranscriptItem[];
      toolsExecuted: ToolExecutionLog[];
      evaluation: EvaluationReport;
    }): Promise<PracticeSessionRecord | null> => {
      const dateKey = getTodayDateKey();
      const id = safeId('sess');
      const clampedDuration = Math.min(14400, Math.max(0, Math.round(payload.durationSeconds)));
      const minutesAdded = Math.round((clampedDuration / 60) * 10) / 10;
      const eng = payload.evaluation.english;
      const intv = payload.evaluation.interview;
      const fillerTotal = (eng.fillerWordsDetected || []).reduce((acc, f) => acc + (f.count || 0), 0);

      const boundedTranscript = payload.transcript.slice(-120).map((t) => ({
        id: String(t.id).slice(0, 80),
        role: t.role,
        text: String(t.text).slice(0, 2000),
        timestamp: String(t.timestamp).slice(0, 40),
      }));

      const boundedTools = payload.toolsExecuted.slice(-25).map((t) => ({
        id: String(t.id).slice(0, 80),
        name: String(t.name).slice(0, 80),
        summary: String(t.summary).slice(0, 400),
        status: t.status,
        timestamp: String(t.timestamp).slice(0, 40),
      }));

      const record: PracticeSessionRecord = {
        id,
        ownerId: user?.uid || 'guest',
        mode: payload.mode,
        category: (payload.category || '').slice(0, 100),
        title: payload.title.slice(0, 200),
        durationSeconds: clampedDuration,
        wordCount: Math.min(50000, Math.max(0, payload.wordCount)),
        englishScore: Math.min(100, Math.max(0, Math.round(eng.overallScore || 0))),
        interviewScore: intv ? Math.min(100, Math.max(0, Math.round(intv.overallScore || 0))) : undefined,
        grammarScore: Math.min(100, Math.max(0, Math.round(eng.grammar || 0))),
        vocabularyScore: Math.min(100, Math.max(0, Math.round(eng.vocabulary || 0))),
        fluencyScore: Math.min(100, Math.max(0, Math.round(eng.fluency || 0))),
        clarityScore: Math.min(100, Math.max(0, Math.round(eng.clarity || 0))),
        fillerCount: fillerTotal,
        transcript: boundedTranscript,
        toolsExecuted: boundedTools,
        evaluation: payload.evaluation,
        dateKey,
      };

      if (!user) {
        setSessions((prev) => [record, ...prev]);
        notify('Evaluation generated. Sign in to save sessions and build streaks.', 'info');
        return record;
      }

      const sessPath = `users/${user.uid}/sessions/${id}`;
      try {
        const docBody: Record<string, unknown> = {
          ownerId: user.uid,
          mode: record.mode,
          category: record.category || '',
          title: record.title,
          durationSeconds: record.durationSeconds,
          wordCount: record.wordCount,
          englishScore: record.englishScore,
          grammarScore: record.grammarScore,
          vocabularyScore: record.vocabularyScore,
          fluencyScore: record.fluencyScore,
          clarityScore: record.clarityScore,
          fillerCount: record.fillerCount,
          transcript: record.transcript,
          toolsExecuted: record.toolsExecuted,
          evaluation: record.evaluation,
          dateKey,
          createdAt: serverTimestamp(),
        };
        if (record.interviewScore !== undefined) {
          docBody.interviewScore = record.interviewScore;
        }
        await setDoc(doc(db, 'users', user.uid, 'sessions', id), docBody);

        // Update daily activity and streak
        const goalMinutes = profile?.dailyGoalMinutes || 30;
        const existingToday = dailyActivity.find((a) => a.dateKey === dateKey);
        const newMinutes = Math.round(((existingToday?.minutesCompleted || 0) + minutesAdded) * 10) / 10;
        const newCount = (existingToday?.sessionCount || 0) + 1;
        const goalReached = newMinutes >= goalMinutes;

        await setDoc(doc(db, 'users', user.uid, 'dailyActivity', dateKey), {
          ownerId: user.uid,
          dateKey,
          minutesCompleted: newMinutes,
          sessionCount: newCount,
          goalReached,
          updatedAt: serverTimestamp(),
        });

        let newStreak = profile?.currentStreak || 0;
        const lastDate = profile?.lastActiveDate || '';
        const yesterday = getYesterdayDateKey();
        if (goalReached && lastDate !== dateKey) {
          newStreak = lastDate === yesterday ? newStreak + 1 : 1;
        } else if (!existingToday && newStreak === 0 && minutesAdded > 0 && lastDate === '') {
          // Only increment completed streak when 30-min daily goal is reached (strict!)
          newStreak = goalReached ? 1 : 0;
        }
        const bestStreak = Math.max(profile?.bestStreak || 0, newStreak);
        const totalSpeakingMinutes = Math.round(((profile?.totalSpeakingMinutes || 0) + minutesAdded) * 10) / 10;

        await updateDoc(doc(db, 'users', user.uid), {
          currentStreak: newStreak,
          bestStreak,
          totalSpeakingMinutes,
          lastActiveDate: goalReached ? dateKey : lastDate,
          updatedAt: serverTimestamp(),
        });

        // Track repeated mistakes (max 3 per session to conserve writes)
        const mistakeEntries = (payload.evaluation.repeatedMistakes || []).slice(0, 3);
        const nextMistakes = [...mistakes];
        for (const mText of mistakeEntries) {
          const cleanPattern = String(mText).trim().slice(0, 300);
          if (!cleanPattern) continue;
          const match = nextMistakes.find(
            (m) => m.pattern.toLowerCase() === cleanPattern.toLowerCase()
          );
          if (match) {
            const updatedCount = (match.count || 1) + 1;
            await updateDoc(doc(db, 'users', user.uid, 'mistakes', match.id), {
              count: updatedCount,
              lastSeenDate: dateKey,
              updatedAt: serverTimestamp(),
            });
            match.count = updatedCount;
            match.lastSeenDate = dateKey;
          } else {
            const mId = safeId('mst');
            const correction =
              payload.evaluation.sentenceCorrections?.find((sc) =>
                cleanPattern.toLowerCase().includes(sc.original.toLowerCase().slice(0, 12))
              )?.improved || '';
            await setDoc(doc(db, 'users', user.uid, 'mistakes', mId), {
              ownerId: user.uid,
              category: 'English',
              pattern: cleanPattern,
              correction: correction.slice(0, 400),
              count: 1,
              lastSeenDate: dateKey,
              updatedAt: serverTimestamp(),
            });
            nextMistakes.push({
              id: mId,
              ownerId: user.uid,
              category: 'English',
              pattern: cleanPattern,
              correction,
              count: 1,
              lastSeenDate: dateKey,
            });
          }
        }

        setSessions((prev) => [record, ...prev]);
        setDailyActivity((prev) => {
          const filtered = prev.filter((a) => a.dateKey !== dateKey);
          return [...filtered, { ownerId: user.uid, dateKey, minutesCompleted: newMinutes, sessionCount: newCount, goalReached }];
        });
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                currentStreak: newStreak,
                bestStreak,
                totalSpeakingMinutes,
                lastActiveDate: goalReached ? dateKey : prev.lastActiveDate,
              }
            : prev
        );
        setMistakes(nextMistakes.sort((a, b) => (b.count || 0) - (a.count || 0)));

        notify(
          goalReached
            ? `Session saved! Daily ${goalMinutes}-minute goal reached.`
            : `Session saved (+${minutesAdded} min toward your ${goalMinutes}-min daily goal).`,
          'success'
        );
        return record;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, sessPath);
      }
    },
    [user, profile, dailyActivity, mistakes, notify]
  );

  const deleteSession = useCallback(
    async (sessionId: string) => {
      if (!user) {
        setSessions((prev) => prev.filter((s) => s.id !== sessionId));
        return;
      }
      const path = `users/${user.uid}/sessions/${sessionId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'sessions', sessionId));
        setSessions((prev) => prev.filter((s) => s.id !== sessionId));
        notify('Session deleted.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user, notify]
  );

  const deleteMistake = useCallback(
    async (mistakeId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/mistakes/${mistakeId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'mistakes', mistakeId));
        setMistakes((prev) => prev.filter((m) => m.id !== mistakeId));
        notify('Mistake entry removed.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user, notify]
  );

  const savePlan = useCallback(
    async (payload: {
      planType: 'interview_plan' | 'daily_plan' | 'weekly_report';
      title: string;
      content: Record<string, unknown>;
    }): Promise<SavedPlanRecord | null> => {
      const id = safeId('plan');
      const rec: SavedPlanRecord = {
        id,
        ownerId: user?.uid || 'guest',
        planType: payload.planType,
        title: payload.title.slice(0, 200),
        content: payload.content,
      };
      if (!user) {
        setPlans((prev) => [rec, ...prev]);
        return rec;
      }
      const path = `users/${user.uid}/plans/${id}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'plans', id), {
          ownerId: user.uid,
          planType: rec.planType,
          title: rec.title,
          content: rec.content,
          createdAt: serverTimestamp(),
        });
        setPlans((prev) => [rec, ...prev]);
        notify('Plan saved to your history.', 'success');
        return rec;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, notify]
  );

  const deletePlan = useCallback(
    async (planId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/plans/${planId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'plans', planId));
        setPlans((prev) => prev.filter((p) => p.id !== planId));
        notify('Saved plan deleted.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user, notify]
  );

  const clearAllMemory = useCallback(async () => {
    if (!user) {
      setDocuments([]);
      setSessions([]);
      setDailyActivity([]);
      setMistakes([]);
      setPlans([]);
      notify('Local session memory cleared.', 'success');
      return;
    }
    try {
      const batch = writeBatch(db);
      for (const d of documents) batch.delete(doc(db, 'users', user.uid, 'documents', d.id));
      for (const s of sessions) batch.delete(doc(db, 'users', user.uid, 'sessions', s.id));
      for (const a of dailyActivity) batch.delete(doc(db, 'users', user.uid, 'dailyActivity', a.dateKey));
      for (const m of mistakes) batch.delete(doc(db, 'users', user.uid, 'mistakes', m.id));
      for (const p of plans) batch.delete(doc(db, 'users', user.uid, 'plans', p.id));
      batch.update(doc(db, 'users', user.uid), {
        currentStreak: 0,
        bestStreak: 0,
        totalSpeakingMinutes: 0,
        lastActiveDate: '',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setDocuments([]);
      setSessions([]);
      setDailyActivity([]);
      setMistakes([]);
      setPlans([]);
      setProfile((prev) =>
        prev ? { ...prev, currentStreak: 0, bestStreak: 0, totalSpeakingMinutes: 0, lastActiveDate: '' } : prev
      );
      notify('All saved memory, history, and streaks deleted.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}`);
    }
  }, [user, documents, sessions, dailyActivity, mistakes, plans, notify]);

  const resumeDoc = useMemo(() => documents.find((d) => d.docType === 'resume') || null, [documents]);
  const jdDoc = useMemo(() => documents.find((d) => d.docType === 'jd') || null, [documents]);
  const comparisonDoc = useMemo(() => documents.find((d) => d.docType === 'comparison') || null, [documents]);
  const todayActivity = useMemo(
    () => dailyActivity.find((a) => a.dateKey === getTodayDateKey()) || null,
    [dailyActivity]
  );

  const buildHistoryContext = useCallback((): Record<string, unknown> => {
    return {
      targetRoles: profile?.targetRoles || '',
      careerInterests: profile?.careerInterests || '',
      learningGoals: profile?.learningGoals || '',
      resumeSummary: resumeDoc?.analysis || null,
      jdSummary: jdDoc?.analysis || null,
      comparison: comparisonDoc?.analysis || null,
      recentSessions: sessions.slice(0, 8).map((s) => ({
        mode: s.mode,
        category: s.category,
        title: s.title,
        englishScore: s.englishScore,
        interviewScore: s.interviewScore,
        dateKey: s.dateKey,
        topWeaknesses: s.evaluation?.topWeaknesses?.slice(0, 3) || [],
      })),
      repeatedMistakes: mistakes.slice(0, 8).map((m) => ({
        category: m.category,
        pattern: m.pattern,
        correction: m.correction,
        count: m.count,
      })),
      currentStreak: profile?.currentStreak || 0,
      bestStreak: profile?.bestStreak || 0,
      todayMinutes: todayActivity?.minutesCompleted || 0,
      totalSpeakingMinutes: profile?.totalSpeakingMinutes || 0,
    };
  }, [profile, resumeDoc, jdDoc, comparisonDoc, sessions, mistakes, todayActivity]);

  const value: AppContextValue = {
    authReady,
    user,
    dataLoading,
    profile,
    documents,
    sessions,
    dailyActivity,
    mistakes,
    plans,
    voices,
    todayActivity,
    resumeDoc,
    jdDoc,
    comparisonDoc,
    signIn,
    logOut,
    refreshData,
    updateProfile,
    saveUserDocument,
    deleteUserDocument,
    saveCompletedSession,
    deleteSession,
    deleteMistake,
    savePlan,
    deletePlan,
    clearAllMemory,
    buildHistoryContext,
    notify,
    toasts,
    dismissToast,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}

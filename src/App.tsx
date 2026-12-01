import { useState, useEffect } from 'react';
import { Question, ContestConfig, ExamSession, CandidateInfo } from './types/quiz';
import { StorageService, generateExamSession } from './services/storage';
import { Header } from './components/Header';
import { ExamRegistration } from './components/ExamRegistration';
import { ExamRoom } from './components/ExamRoom';
import { ExamResult } from './components/ExamResult';
import { AdminPanel } from './components/AdminPanel';
import { auth, isUserAdmin, subscribeToSubmissionsForAdmin } from './services/firebase';
import { onAuthStateChanged } from 'firebase/auth';

export default function App() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [config, setConfig] = useState<ContestConfig>(() => StorageService.getConfig());
  const [submissions, setSubmissions] = useState<ExamSession[]>(() => StorageService.getSubmissions());
  const [activeSession, setActiveSession] = useState<ExamSession | null>(null);
  const [completedSession, setCompletedSession] = useState<ExamSession | null>(null);

  // Admin / Organizer panel states (Firebase Google Auth)
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(() => isUserAdmin(auth.currentUser));
  const [showAdminView, setShowAdminView] = useState<boolean>(false);

  // Initialize data on mount
  useEffect(() => {
    const loadedQuestions = StorageService.getQuestions();
    const loadedConfig = StorageService.getConfig();
    const loadedSubmissions = StorageService.getSubmissions();
    const loadedActive = StorageService.getActiveSession();

    setQuestions(loadedQuestions);
    setConfig(loadedConfig);
    setSubmissions(loadedSubmissions);
    if (loadedActive) {
      setActiveSession(loadedActive);
    }

    // Monitor Firebase Auth state for admin
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      const adminStatus = isUserAdmin(user);
      setIsAdminLoggedIn(adminStatus);
    });

    return () => {
      unsubscribeAuth();
    };
  }, []);

  // When admin is logged in, subscribe to realtime submissions from Firestore
  useEffect(() => {
    if (!isAdminLoggedIn) return;

    const unsubscribe = subscribeToSubmissionsForAdmin((adminList) => {
      setSubmissions(adminList);
    });

    return () => {
      unsubscribe();
    };
  }, [isAdminLoggedIn]);

  // Candidate begins exam
  const handleStartExam = (candidate: CandidateInfo) => {
    const newSession = generateExamSession(candidate, config, questions);
    setActiveSession(newSession);
    StorageService.saveActiveSession(newSession);
    setCompletedSession(null);
  };

  // Realtime updates during exam
  const handleUpdateSession = (updatedSession: ExamSession) => {
    setActiveSession(updatedSession);
    StorageService.saveActiveSession(updatedSession);
  };

  // Candidate finishes exam
  const handleSubmitExam = (finalSession: ExamSession) => {
    const updated = StorageService.saveSubmission(finalSession);
    setSubmissions(updated);
    StorageService.saveActiveSession(null);
    setActiveSession(null);
    setCompletedSession(finalSession);
  };

  const handleRetakeExam = () => {
    setCompletedSession(null);
    setActiveSession(null);
    StorageService.saveActiveSession(null);
  };

  // View a submitted exam from lookup or history
  const handleViewResult = (session: ExamSession) => {
    setCompletedSession(session);
    setActiveSession(null);
    setShowAdminView(false);
  };

  // Resume an active in-progress exam
  const handleResumeSession = (session: ExamSession) => {
    setActiveSession(session);
    StorageService.saveActiveSession(session);
    setCompletedSession(null);
    setShowAdminView(false);
  };

  const handleSaveConfig = (updated: ContestConfig) => {
    setConfig(updated);
    StorageService.saveConfig(updated);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-['Be_Vietnam_Pro',sans-serif] selection:bg-blue-600 selection:text-white">
      {/* Header with Admin Status */}
      <Header
        isAdminLoggedIn={isAdminLoggedIn}
        showAdminView={showAdminView}
        submissionsCount={submissions.length}
        onAdminToggle={() => setShowAdminView(!showAdminView)}
      />

      {/* Main Content Area */}
      <main className="flex-1 pb-16">
        {showAdminView ? (
          <AdminPanel
            config={config}
            onSaveConfig={handleSaveConfig}
            onClose={() => setShowAdminView(false)}
          />
        ) : completedSession ? (
          <ExamResult
            session={completedSession}
            config={config}
            onRetakeExam={handleRetakeExam}
            onBackToHome={() => setCompletedSession(null)}
          />
        ) : activeSession ? (
          <ExamRoom
            session={activeSession}
            config={config}
            onUpdateSession={handleUpdateSession}
            onSubmitExam={handleSubmitExam}
          />
        ) : (
          <ExamRegistration
            config={config}
            totalQuestions={questions.length}
            submissions={submissions}
            onStartExam={handleStartExam}
            onViewResult={handleViewResult}
            onResumeSession={handleResumeSession}
          />
        )}
      </main>

      {/* Clean Light Footer */}
      <footer className="bg-white border-t border-slate-200/80 py-5 text-center text-xs text-slate-500">
        <div className="w-full px-4 sm:px-6 lg:px-10 flex flex-col sm:flex-row items-center justify-between gap-2.5">
          <div className="text-slate-600">
            &copy; 2026 <strong className="text-slate-800">Viện kiểm sát nhân dân khu vực 3 - Quảng Trị</strong>
          </div>
          <div className="flex items-center gap-3 text-slate-500 text-[11px]">
            <span>Cuộc thi: “{config.subTitle}”</span>
            <span>&bull;</span>
            <span>Hệ thống thi trắc nghiệm trực tuyến (Bảo mật Cloud Firestore)</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

import { useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { ExamView } from './components/ExamView';
import { Header } from './components/Header';
import { IdentityForm } from './components/IdentityForm';
import { ResultView } from './components/ResultView';
import { TeacherPanel } from './components/TeacherPanel';
import { SCHOOL_CONFIG, STORAGE_KEYS } from './constants';
import { INITIAL_QUESTIONS } from './data/questions';
import { ExamResult, Question, StudentIdentity } from './types';

export default function App() {
  const [stage, setStage] = useState<1 | 2 | 3 | 4>(1);
  const [previousStage, setPreviousStage] = useState<1 | 2 | 3 | 4>(1);
  const [student, setStudent] = useState<StudentIdentity | null>(null);
  const [examResult, setExamResult] = useState<ExamResult | null>(null);

  const [questions, setQuestions] = useState<Question[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.QUESTIONS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === INITIAL_QUESTIONS.length) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_QUESTIONS;
  });

  const [allowReview, setAllowReview] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.ALLOW_REVIEW) === 'true';
    } catch {
      return false;
    }
  });

  const [strictSecurityMode, setStrictSecurityMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.STRICT_MODE);
      if (saved !== null) return saved === 'true';
    } catch {
      // ignore storage errors
    }
    return true;
  });

  const [isTeacherAuth, setIsTeacherAuth] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const handleOpenTeacherPanel = () => {
    if (isTeacherAuth) {
      setPreviousStage(stage);
      setStage(4);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setShowAuthModal(true);
    }
  };

  const handleBackToStudentView = () => {
    setStage(previousStage === 4 ? 1 : previousStage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartExam = (identity: StudentIdentity) => {
    setStudent(identity);
    setStage(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinishExam = (result: ExamResult) => {
    setExamResult(result);
    setStage(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRestart = () => {
    setExamResult(null);
    setStage(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUpdateQuestion = (updated: Question) => {
    setQuestions((prev) => {
      const next = prev.map((q) => (q.id === updated.id ? updated : q));
      try {
        localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleResetDefaultQuestions = () => {
    setQuestions(INITIAL_QUESTIONS);
    try {
      localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(INITIAL_QUESTIONS));
    } catch {
      // ignore storage errors
    }
  };

  const handleToggleAllowReview = (val: boolean) => {
    setAllowReview(val);
    try {
      localStorage.setItem(STORAGE_KEYS.ALLOW_REVIEW, String(val));
    } catch {
      // ignore storage errors
    }
  };

  const handleToggleStrictSecurityMode = (val: boolean) => {
    setStrictSecurityMode(val);
    try {
      localStorage.setItem(STORAGE_KEYS.STRICT_MODE, String(val));
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        currentStage={stage}
        onOpenTeacherPanel={handleOpenTeacherPanel}
        onBackToStudentView={handleBackToStudentView}
      />

      <main className="flex-1">
        {stage === 1 && (
          <IdentityForm
            onStartExam={handleStartExam}
            initialIdentity={student || undefined}
            strictSecurityMode={strictSecurityMode}
            totalQuestions={questions.length}
          />
        )}

        {stage === 2 && student && (
          <ExamView
            student={student}
            questions={questions}
            strictSecurityMode={strictSecurityMode}
            onFinishExam={handleFinishExam}
          />
        )}

        {stage === 3 && examResult && (
          <ResultView
            result={examResult}
            questions={questions}
            allowReview={allowReview}
            onRestart={handleRestart}
          />
        )}

        {stage === 4 && (
          <TeacherPanel
            questions={questions}
            onUpdateQuestion={handleUpdateQuestion}
            onResetDefaultQuestions={handleResetDefaultQuestions}
            allowReview={allowReview}
            onToggleAllowReview={handleToggleAllowReview}
            strictSecurityMode={strictSecurityMode}
            onToggleStrictSecurityMode={handleToggleStrictSecurityMode}
          />
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 py-5 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="font-semibold text-slate-700">{SCHOOL_CONFIG.SEKOLAH}</span>
          <span>
            {SCHOOL_CONFIG.MATA_PELAJARAN} · Kelas {SCHOOL_CONFIG.KELAS} · KKTP{' '}
            {SCHOOL_CONFIG.KKTP}
          </span>
        </div>
      </footer>

      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        onSuccess={() => {
          setIsTeacherAuth(true);
          setShowAuthModal(false);
          setPreviousStage(stage);
          setStage(4);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
  );
}

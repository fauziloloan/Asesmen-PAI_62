import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ImageOff,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { SCHOOL_CONFIG } from '../constants';
import { ExamResult, ItemResponse, Question, StudentIdentity, ViolationLog } from '../types';
import {
  formatDuration,
  formatTimer,
  shuffleQuestionsByDifficulty,
} from '../utils/assessmentAnalytics';
import { submitExamResult } from '../utils/storageSync';

interface ExamViewProps {
  student: StudentIdentity;
  questions: Question[];
  strictSecurityMode: boolean;
  onFinishExam: (result: ExamResult) => void;
}

type AnswerValue = string | string[] | Record<string, boolean>;

export function ExamView({
  student,
  questions,
  strictSecurityMode,
  onFinishExam,
}: ExamViewProps) {
  const orderedQuestions = useMemo(() => shuffleQuestionsByDifficulty(questions), [questions]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>({});
  const [secondsLeft, setSecondsLeft] = useState(SCHOOL_CONFIG.EXAM_DURATION_SECONDS);
  const [violations, setViolations] = useState(0);
  const [warningModal, setWarningModal] = useState<{ count: number; reason: string } | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [autoSubmitMessage, setAutoSubmitMessage] = useState('');
  const [imageErrors, setImageErrors] = useState<Record<number, boolean>>({});

  const startTimeRef = useRef(Date.now());
  const submittedRef = useRef(false);
  const violationsRef = useRef(0);
  const violationLogsRef = useRef<ViolationLog[]>([]);
  const lastViolationTsRef = useRef(0);
  const answersRef = useRef<Record<number, AnswerValue>>({});
  answersRef.current = answers;

  const currentQuestion = orderedQuestions[currentIdx];
  const totalQuestions = orderedQuestions.length;

  const isQuestionAnswered = useCallback(
    (idx: number, ansMap: Record<number, AnswerValue> = answers): boolean => {
      const q = orderedQuestions[idx];
      const val = ansMap[idx];
      if (!q || val === undefined) return false;
      if (q.type === 'pg') {
        return typeof val === 'string' && val.length > 0;
      }
      if (q.type === 'pgk') {
        return Array.isArray(val) && val.length > 0;
      }
      if (q.type === 'pgk_kategori') {
        return (
          typeof val === 'object' &&
          !Array.isArray(val) &&
          (q.statements || []).every((s) => val[s.id] !== undefined)
        );
      }
      return false;
    },
    [orderedQuestions, answers]
  );

  const answeredCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < totalQuestions; i++) {
      if (isQuestionAnswered(i, answers)) count += 1;
    }
    return count;
  }, [answers, isQuestionAnswered, totalQuestions]);

  const progressPct = Math.round((answeredCount / Math.max(1, totalQuestions)) * 100);

  const buildResult = useCallback(
    (
      reason: 'normal' | 'time_up' | 'violation_limit',
      terminationNote?: string
    ): ExamResult => {
      let scoreSum = 0;
      let correctFullCount = 0;
      const itemResponses: Record<number, ItemResponse> = {};
      const detailJawaban: Record<string, AnswerValue | null> = {};
      const currentAnswers = answersRef.current;

      orderedQuestions.forEach((q, idx) => {
        const userVal = currentAnswers[idx];
        const orig = questions.find((item) => item.id === q.originalQuestionId) || q;
        detailJawaban[String(orig.id)] = userVal ?? null;

        if (q.type === 'pg') {
          const correctOpt = orig.options?.find((o) => o.id === orig.correctAnswer);
          const isRight = Boolean(correctOpt && userVal === correctOpt.text);
          if (isRight) {
            scoreSum += 1;
            correctFullCount += 1;
          }
          itemResponses[orig.id] = {
            questionId: orig.id,
            isCorrect: isRight,
            score: isRight ? 1 : 0,
            maxScore: 1,
            status: isRight ? 'benar' : 'salah',
            userAnswerText: typeof userVal === 'string' ? userVal : '-',
          };
        } else if (q.type === 'pgk') {
          const correctIds = Array.isArray(orig.correctAnswer) ? orig.correctAnswer : [];
          const correctTexts = (orig.options || [])
            .filter((o) => correctIds.includes(o.id))
            .map((o) => o.text);
          const selected = Array.isArray(userVal) ? userVal : [];
          const allExact =
            correctTexts.length === selected.length &&
            correctTexts.every((t) => selected.includes(t));
          const hits = selected.filter((t) => correctTexts.includes(t)).length;

          if (allExact && correctTexts.length > 0) {
            scoreSum += 1;
            correctFullCount += 1;
            itemResponses[orig.id] = {
              questionId: orig.id,
              isCorrect: true,
              score: 1,
              maxScore: 1,
              status: 'benar',
              userAnswerText: selected.join(', '),
            };
          } else if (hits > 0) {
            const partial = Math.round((hits / Math.max(1, correctTexts.length)) * 100) / 100;
            scoreSum += partial;
            itemResponses[orig.id] = {
              questionId: orig.id,
              isCorrect: false,
              score: partial,
              maxScore: 1,
              status: 'sebagian',
              userAnswerText: selected.join(', '),
            };
          } else {
            itemResponses[orig.id] = {
              questionId: orig.id,
              isCorrect: false,
              score: 0,
              maxScore: 1,
              status: 'salah',
              userAnswerText: selected.length > 0 ? selected.join(', ') : 'Kosong',
            };
          }
        } else if (q.type === 'pgk_kategori') {
          const stmts = orig.statements || [];
          const userMap =
            typeof userVal === 'object' && userVal !== null && !Array.isArray(userVal)
              ? userVal
              : {};
          let hits = 0;
          stmts.forEach((s) => {
            if (userMap[s.id] === s.correctAnswer) hits += 1;
          });

          if (hits === stmts.length && stmts.length > 0) {
            scoreSum += 1;
            correctFullCount += 1;
            itemResponses[orig.id] = {
              questionId: orig.id,
              isCorrect: true,
              score: 1,
              maxScore: 1,
              status: 'benar',
              userAnswerText: 'Semua Benar',
            };
          } else if (hits > 0) {
            const partial = Math.round((hits / Math.max(1, stmts.length)) * 100) / 100;
            scoreSum += partial;
            itemResponses[orig.id] = {
              questionId: orig.id,
              isCorrect: false,
              score: partial,
              maxScore: 1,
              status: 'sebagian',
              userAnswerText: `${hits}/${stmts.length} Pernyataan Benar`,
            };
          } else {
            itemResponses[orig.id] = {
              questionId: orig.id,
              isCorrect: false,
              score: 0,
              maxScore: 1,
              status: 'salah',
              userAnswerText: 'Salah Semua',
            };
          }
        }
      });

      const finalScore = Math.round((scoreSum / Math.max(1, totalQuestions)) * 100);
      const wrongCount = totalQuestions - correctFullCount;
      const status = finalScore >= SCHOOL_CONFIG.KKTP ? 'Lulus' : 'Belum Lulus';
      const elapsedSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
      const tglLahirStr = student.tglLahir
        ? `${student.tglLahir.hari} ${student.tglLahir.bulan} ${student.tglLahir.tahun}`
        : '-';

      return {
        id: `res-${Date.now()}`,
        timestamp: new Date().toLocaleString('id-ID'),
        nama: student.nama,
        noAbsen: student.noAbsen,
        kelas: SCHOOL_CONFIG.KELAS,
        tglLahir: tglLahirStr,
        mataPelajaran: SCHOOL_CONFIG.MATA_PELAJARAN,
        sekolah: SCHOOL_CONFIG.SEKOLAH,
        benar: correctFullCount,
        salah: wrongCount,
        nilai: finalScore,
        status,
        durasiPengerjaan: formatDuration(elapsedSec),
        detailJawaban,
        itemResponses,
        violationsCount: violationsRef.current,
        violationLogs: [...violationLogsRef.current],
        submissionReason: reason,
        terminationNote,
      };
    },
    [orderedQuestions, questions, student, totalQuestions]
  );

  const exitFullscreenSafely = async () => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore fullscreen exit error
    }
  };

  const handleFinalizeExam = useCallback(
    async (reason: 'normal' | 'time_up' | 'violation_limit', note?: string) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setIsSubmitting(true);
      setShowConfirmModal(false);
      setWarningModal(null);

      if (reason === 'violation_limit') {
        setAutoSubmitMessage(
          'Ujian dihentikan otomatis karena pelanggaran berpindah tab/halaman mencapai 3 kali. Sedang mengirim jawaban...'
        );
      } else if (reason === 'time_up') {
        setAutoSubmitMessage('Waktu ujian telah habis. Sedang mengirim jawaban...');
      }

      const result = buildResult(reason, note);
      try {
        await submitExamResult(result);
      } finally {
        await exitFullscreenSafely();
        onFinishExam(result);
      }
    },
    [buildResult, onFinishExam]
  );

  useEffect(() => {
    if (!strictSecurityMode) return;
    const enterFullscreen = async () => {
      try {
        if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        // ignore fullscreen restrictions in iframe
      }
    };
    enterFullscreen();
  }, [strictSecurityMode]);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleFinalizeExam('time_up', 'Waktu pengerjaan 120 menit telah habis.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [handleFinalizeExam]);

  useEffect(() => {
    if (!strictSecurityMode) return;

    const recordViolation = (reason: string) => {
      if (submittedRef.current) return;
      const now = Date.now();
      if (now - lastViolationTsRef.current < 1500) return;
      lastViolationTsRef.current = now;

      const nextCount = violationsRef.current + 1;
      violationsRef.current = nextCount;
      setViolations(nextCount);
      violationLogsRef.current = [
        ...violationLogsRef.current,
        { timestamp: new Date().toLocaleTimeString('id-ID'), reason },
      ];

      if (nextCount >= SCHOOL_CONFIG.MAX_VIOLATIONS) {
        handleFinalizeExam(
          'violation_limit',
          `Ujian dihentikan otomatis karena terdeteksi meninggalkan halaman atau berpindah tab sebanyak ${SCHOOL_CONFIG.MAX_VIOLATIONS} kali.`
        );
      } else {
        setWarningModal({ count: nextCount, reason });
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        recordViolation('Berpindah tab atau meminimalkan jendela browser');
      }
    };

    const onWindowBlur = () => {
      recordViolation('Fokus layar keluar dari halaman ujian');
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [strictSecurityMode, handleFinalizeExam]);

  const handleSelectPg = (optionText: string) => {
    setAnswers((prev) => ({ ...prev, [currentIdx]: optionText }));
  };

  const handleTogglePgk = (optionText: string) => {
    setAnswers((prev) => {
      const existing = Array.isArray(prev[currentIdx]) ? (prev[currentIdx] as string[]) : [];
      const next = existing.includes(optionText)
        ? existing.filter((t) => t !== optionText)
        : [...existing, optionText];
      return { ...prev, [currentIdx]: next };
    });
  };

  const handleSelectStatement = (statementId: string, val: boolean) => {
    setAnswers((prev) => {
      const existing =
        typeof prev[currentIdx] === 'object' &&
        prev[currentIdx] !== null &&
        !Array.isArray(prev[currentIdx])
          ? { ...(prev[currentIdx] as Record<string, boolean>) }
          : {};
      existing[statementId] = val;
      return { ...prev, [currentIdx]: existing };
    });
  };

  const isLowTime = secondsLeft <= 300;
  const cognitiveLabel =
    currentQuestion.levelKognitif === 'L1'
      ? 'LOTS'
      : currentQuestion.levelKognitif === 'L2'
      ? 'MOTS'
      : 'HOTS';
  const difficultyLabel =
    currentQuestion.difficulty === 'Sukar' ? 'Sulit' : currentQuestion.difficulty;

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-slate-800">{student.nama}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">Absen {student.noAbsen}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {answeredCount}/{totalQuestions} Terjawab ({progressPct}%)
            </span>
          </div>
          <div className="w-48 sm:w-72 h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {strictSecurityMode && violations > 0 && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold tabular-nums">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
              <span>
                Peringatan {violations}/{SCHOOL_CONFIG.MAX_VIOLATIONS}
              </span>
            </div>
          )}

          <div
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-mono font-bold tabular-nums ${
              isLowTime
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-slate-50 border-slate-200 text-slate-900'
            }`}
          >
            <Clock className="w-4 h-4" aria-hidden="true" />
            <span>{formatTimer(secondsLeft)}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              <span className="font-bold text-emerald-700 tabular-nums">
                Soal {currentIdx + 1} dari {totalQuestions}
              </span>
              <span aria-hidden="true">·</span>
              <span>{currentQuestion.elemen}</span>
              <span aria-hidden="true">·</span>
              <span>{currentQuestion.topic}</span>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {cognitiveLabel} · {difficultyLabel}
            </span>
          </div>

          {currentQuestion.imageUrl && (
            <figure className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
              {imageErrors[currentQuestion.id] ? (
                <div className="w-full h-48 flex flex-col items-center justify-center gap-2 bg-slate-100 text-slate-500 px-4 text-center">
                  <ImageOff className="w-6 h-6" aria-hidden="true" />
                  <p className="text-xs font-medium">{currentQuestion.topic}</p>
                </div>
              ) : (
                <img
                  src={currentQuestion.imageUrl}
                  alt={currentQuestion.imageCaption || `Ilustrasi soal nomor ${currentIdx + 1}`}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setImageErrors((prev) => ({ ...prev, [currentQuestion.id]: true }))
                  }
                  className="w-full max-h-80 object-cover"
                />
              )}
              {currentQuestion.imageCaption && (
                <figcaption className="px-4 py-2.5 text-xs text-slate-600 bg-slate-50 border-t border-slate-200">
                  {currentQuestion.imageCaption}
                </figcaption>
              )}
            </figure>
          )}

          <div className="text-base sm:text-lg text-slate-900 leading-relaxed font-medium">
            {currentQuestion.text}
          </div>

          {currentQuestion.type === 'pg' && currentQuestion.options && (
            <div className="space-y-3 pt-1" role="radiogroup" aria-label="Pilihan Jawaban">
              {currentQuestion.options.map((opt) => {
                const selected = answers[currentIdx] === opt.text;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectPg(opt.text)}
                    className={`w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3.5 cursor-pointer min-h-[52px] focus-visible:outline-2 focus-visible:outline-emerald-700 ${
                      selected
                        ? 'bg-emerald-50 border-emerald-600 text-slate-900'
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                        selected ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {opt.id}
                    </span>
                    <span className="text-sm sm:text-base leading-relaxed">{opt.text}</span>
                  </button>
                );
              })}
            </div>
          )}

          {currentQuestion.type === 'pgk' && currentQuestion.options && (
            <div className="space-y-3 pt-1">
              <p className="text-xs font-semibold text-emerald-700">
                Pilih lebih dari satu jawaban yang benar:
              </p>
              {currentQuestion.options.map((opt) => {
                const selectedArr = Array.isArray(answers[currentIdx])
                  ? (answers[currentIdx] as string[])
                  : [];
                const selected = selectedArr.includes(opt.text);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleTogglePgk(opt.text)}
                    className={`w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3.5 cursor-pointer min-h-[52px] focus-visible:outline-2 focus-visible:outline-emerald-700 ${
                      selected
                        ? 'bg-emerald-50 border-emerald-600 text-slate-900'
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                        selected ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {opt.id}
                    </span>
                    <span className="text-sm sm:text-base leading-relaxed">{opt.text}</span>
                  </button>
                );
              })}
            </div>
          )}

          {currentQuestion.type === 'pgk_kategori' && currentQuestion.statements && (
            <div className="space-y-3 pt-1">
              <p className="text-xs font-semibold text-emerald-700">
                Tentukan Benar atau Salah untuk setiap pernyataan berikut:
              </p>
              {currentQuestion.statements.map((stmt, sIdx) => {
                const currentMap =
                  typeof answers[currentIdx] === 'object' &&
                  answers[currentIdx] !== null &&
                  !Array.isArray(answers[currentIdx])
                    ? (answers[currentIdx] as Record<string, boolean>)
                    : {};
                const val = currentMap[stmt.id];
                return (
                  <div
                    key={stmt.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <p className="text-sm text-slate-800 leading-relaxed">
                      <span className="font-semibold text-slate-900 mr-1.5">{sIdx + 1}.</span>
                      {stmt.text}
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSelectStatement(stmt.id, true)}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer min-h-[40px] ${
                          val === true
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        Benar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectStatement(stmt.id, false)}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer min-h-[40px] ${
                          val === false
                            ? 'bg-rose-700 text-white border-rose-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        Salah
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-5 border-t border-slate-100 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              disabled={currentIdx === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl transition-colors cursor-pointer min-h-[44px]"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Sebelumnya</span>
            </button>

            {currentIdx < totalQuestions - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(totalQuestions - 1, i + 1))}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors cursor-pointer min-h-[44px]"
              >
                <span>Selanjutnya</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                id="btn-open-submit-confirm"
                onClick={() => setShowConfirmModal(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors cursor-pointer min-h-[44px]"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>Selesai &amp; Kumpulkan</span>
              </button>
            )}
          </div>
        </div>

        <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Navigasi Nomor Soal</h3>
            <span className="text-xs text-slate-500 tabular-nums">
              {answeredCount}/{totalQuestions}
            </span>
          </div>

          <div className="grid grid-cols-5 sm:grid-cols-10 lg:grid-cols-5 gap-2">
            {orderedQuestions.map((q, idx) => {
              const answered = isQuestionAnswered(idx, answers);
              const active = idx === currentIdx;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  aria-label={`Soal nomor ${idx + 1}${answered ? ' sudah dijawab' : ' belum dijawab'}`}
                  className={`h-10 rounded-lg text-xs font-bold tabular-nums transition-colors cursor-pointer border ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : answered
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-400 inline-block" />
              Terjawab
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-white border border-slate-300 inline-block" />
              Belum
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-slate-900 inline-block" />
              Aktif
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowConfirmModal(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-xs sm:text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors cursor-pointer min-h-[44px]"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>Kumpulkan Jawaban</span>
          </button>
        </aside>
      </div>

      {warningModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900">
                  Peringatan Integritas ({warningModal.count}/{SCHOOL_CONFIG.MAX_VIOLATIONS})
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                  Sistem mendeteksi Anda meninggalkan layar ujian ({warningModal.reason}). Jika
                  mencapai {SCHOOL_CONFIG.MAX_VIOLATIONS} kali, ujian akan otomatis dikumpulkan.
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setWarningModal(null)}
                className="px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl cursor-pointer min-h-[44px]"
              >
                Saya Mengerti &amp; Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}

      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-xl space-y-4">
            <h4 className="text-lg font-bold text-slate-900">Konfirmasi Pengumpulan Jawaban</h4>
            <p className="text-sm text-slate-600 leading-relaxed">
              Anda telah menjawab{' '}
              <strong className="text-slate-900 tabular-nums">
                {answeredCount} dari {totalQuestions}
              </strong>{' '}
              soal.
              {answeredCount < totalQuestions
                ? ` Masih terdapat ${totalQuestions - answeredCount} soal yang belum diisi.`
                : ' Seluruh soal telah terjawab.'}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer min-h-[44px]"
              >
                Periksa Lagi
              </button>
              <button
                type="button"
                id="btn-confirm-submit"
                disabled={isSubmitting}
                onClick={() => handleFinalizeExam('normal')}
                className="px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl cursor-pointer disabled:opacity-50 min-h-[44px]"
              >
                {isSubmitting ? 'Mengirim Jawaban...' : 'Ya, Kumpulkan Sekarang'}
              </button>
            </div>
          </div>
        </div>
      )}

      {autoSubmitMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-xl text-center space-y-3">
            <ShieldAlert className="w-10 h-10 text-rose-600 mx-auto" aria-hidden="true" />
            <h4 className="text-base font-bold text-slate-900">Mengakhiri Ujian</h4>
            <p className="text-sm text-slate-600 leading-relaxed">{autoSubmitMessage}</p>
          </div>
        </div>
      )}
    </section>
  );
}

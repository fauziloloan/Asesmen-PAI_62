import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Code2,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { SCHOOL_CONFIG, STORAGE_KEYS } from '../constants';
import { ExamResult, Question } from '../types';
import {
  analyzeExamItems,
  generateBlueprintSummary,
  getCorrectAnswerDisplay,
} from '../utils/assessmentAnalytics';
import { downloadItemAnalysisExcel, downloadRecapExcel } from '../utils/excelGenerator';
import {
  downloadBlueprintPdf,
  downloadQuestionPaperPdf,
  downloadRecapPdf,
  downloadStudentResultPdf,
} from '../utils/pdfGenerator';
import {
  clearExamResults,
  deleteExamResult,
  fetchExamResults,
  getGasUrl,
  getLocalResults,
  setGasUrl,
} from '../utils/storageSync';
import { EditQuestionModal } from './EditQuestionModal';
import { GasGuideModal } from './GasGuideModal';

interface TeacherPanelProps {
  questions: Question[];
  onUpdateQuestion: (updated: Question) => void;
  onResetDefaultQuestions: () => void;
  allowReview: boolean;
  onToggleAllowReview: (val: boolean) => void;
  strictSecurityMode: boolean;
  onToggleStrictSecurityMode: (val: boolean) => void;
}

type TeacherTab = 'rekap' | 'kisikisi' | 'banksoal' | 'analisis' | 'pengaturan';

export function TeacherPanel({
  questions,
  onUpdateQuestion,
  onResetDefaultQuestions,
  allowReview,
  onToggleAllowReview,
  strictSecurityMode,
  onToggleStrictSecurityMode,
}: TeacherPanelProps) {
  const [activeTab, setActiveTab] = useState<TeacherTab>('rekap');
  const [results, setResults] = useState<ExamResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [silentRefreshing, setSilentRefreshing] = useState(false);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'info'; message: string } | null>(null);
  const [lastSyncTime, setLastSyncTime] = useState('');
  const [liveSync, setLiveSync] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.LIVE_SYNC);
      return saved === null || saved === 'true';
    } catch {
      return true;
    }
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [sortBy, setSortBy] = useState<'timestamp' | 'nama' | 'noAbsen' | 'nilai'>('timestamp');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [detailResult, setDetailResult] = useState<ExamResult | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExamResult | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showClearAllModal, setShowClearAllModal] = useState(false);
  const [clearConfirmText, setClearConfirmText] = useState('');
  const [isClearing, setIsClearing] = useState(false);

  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [showGasGuide, setShowGasGuide] = useState(false);
  const [gasUrlInput, setGasUrlInput] = useState(() => getGasUrl());
  const [showResetQuestionsModal, setShowResetQuestionsModal] = useState(false);

  const [bpSearch, setBpSearch] = useState('');
  const [bpElemenFilter, setBpElemenFilter] = useState('Semua');
  const [bpLevelFilter, setBpLevelFilter] = useState('Semua');

  const [bankSearch, setBankSearch] = useState('');
  const [bankElemenFilter, setBankElemenFilter] = useState('Semua');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const fetchingRef = useRef(false);

  const showToast = (type: 'success' | 'info', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 5000);
  };

  const loadData = useCallback(async (silent = false) => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    if (silent) {
      setSilentRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const { results: loaded, source } = await fetchExamResults();
      setResults(loaded);
      setLastSyncTime(new Date().toLocaleTimeString('id-ID'));
      setSyncWarning(
        source === 'local'
          ? 'Menampilkan data dari memori lokal perangkat. Pastikan URL Google Apps Script aktif untuk sinkronisasi cloud.'
          : null
      );
    } catch {
      setResults(getLocalResults());
      setSyncWarning('Gagal menghubungi Google Spreadsheet. Data dimuat dari memori lokal.');
    } finally {
      setLoading(false);
      setSilentRefreshing(false);
      fetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    loadData(false);
    const interval = setInterval(() => {
      if (liveSync && !document.hidden) {
        loadData(true);
      }
    }, 12000);

    const onFocus = () => {
      if (liveSync) loadData(true);
    };
    const onSubmitted = () => {
      loadData(true);
    };

    let channel: BroadcastChannel | null = null;
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      channel = new BroadcastChannel(STORAGE_KEYS.SYNC_CHANNEL);
      channel.onmessage = () => loadData(true);
    }

    window.addEventListener('focus', onFocus);
    window.addEventListener('sd2_exam_submitted', onSubmitted);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('sd2_exam_submitted', onSubmitted);
      channel?.close();
    };
  }, [liveSync, loadData]);

  const handleToggleLiveSync = () => {
    setLiveSync((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEYS.LIVE_SYNC, String(next));
      } catch {
        // ignore storage errors
      }
      if (next) loadData(true);
      return next;
    });
  };

  const subjectOptions = useMemo(() => {
    const set = new Set<string>([SCHOOL_CONFIG.MATA_PELAJARAN]);
    results.forEach((r) => {
      if (r.mataPelajaran) set.add(r.mataPelajaran);
    });
    return Array.from(set);
  }, [results]);

  const stats = useMemo(() => {
    const total = results.length;
    if (total === 0) return { total: 0, passed: 0, remedial: 0, avg: 0 };
    const passed = results.filter(
      (r) => r.status === 'Lulus' || r.nilai >= SCHOOL_CONFIG.KKTP
    ).length;
    const avg =
      Math.round((results.reduce((acc, r) => acc + Number(r.nilai || 0), 0) / total) * 10) / 10;
    return { total, passed, remedial: total - passed, avg };
  }, [results]);

  const filteredResults = useMemo(() => {
    let list = [...results];
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (r) =>
          r.nama.toLowerCase().includes(q) || String(r.noAbsen).toLowerCase().includes(q)
      );
    }
    if (subjectFilter !== 'Semua') {
      list = list.filter(
        (r) =>
          (r.mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN).toUpperCase() ===
          subjectFilter.toUpperCase()
      );
    }
    if (statusFilter !== 'Semua') {
      list = list.filter((r) => {
        const passed = r.status === 'Lulus' || r.nilai >= SCHOOL_CONFIG.KKTP;
        return statusFilter === 'Lulus' ? passed : !passed;
      });
    }

    list.sort((a, b) => {
      let va: string | number = a[sortBy] ?? '';
      let vb: string | number = b[sortBy] ?? '';
      if (sortBy === 'nilai' || sortBy === 'noAbsen') {
        va = Number(va) || 0;
        vb = Number(vb) || 0;
      } else {
        va = String(va).toLowerCase();
        vb = String(vb).toLowerCase();
      }
      if (va < vb) return sortDir === 'asc' ? -1 : 1;
      if (va > vb) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });

    return list;
  }, [results, searchQuery, subjectFilter, statusFilter, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredResults.length / 10));
  const paginatedResults = useMemo(() => {
    const start = (page - 1) * 10;
    return filteredResults.slice(start, start + 10);
  }, [filteredResults, page]);

  const handleSort = (col: 'timestamp' | 'nama' | 'noAbsen' | 'nilai') => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteExamResult(
        deleteTarget.timestamp,
        deleteTarget.nama,
        deleteTarget.mataPelajaran
      );
      setResults((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      showToast('success', `Data siswa "${deleteTarget.nama}" berhasil dihapus.`);
    } finally {
      setIsDeleting(false);
      setDeleteTarget(null);
    }
  };

  const handleConfirmClearAll = async () => {
    setIsClearing(true);
    try {
      const resp = await clearExamResults(
        subjectFilter === 'Semua' ? undefined : subjectFilter,
        subjectFilter === 'Semua'
      );
      setResults((prev) =>
        subjectFilter === 'Semua'
          ? []
          : prev.filter(
              (r) =>
                (r.mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN).toUpperCase() !==
                subjectFilter.toUpperCase()
            )
      );
      showToast('success', resp.message);
    } finally {
      setIsClearing(false);
      setShowClearAllModal(false);
      setClearConfirmText('');
    }
  };

  const blueprintSummary = useMemo(() => generateBlueprintSummary(questions), [questions]);

  const filteredBlueprints = useMemo(
    () =>
      blueprintSummary.blueprints.filter((bp) => {
        if (bpSearch.trim()) {
          const q = bpSearch.toLowerCase();
          if (
            !(
              bp.materiPokok.toLowerCase().includes(q) ||
              bp.indikatorSoal.toLowerCase().includes(q) ||
              bp.tujuanPembelajaran.toLowerCase().includes(q) ||
              bp.elemen.toLowerCase().includes(q)
            )
          ) {
            return false;
          }
        }
        if (bpElemenFilter !== 'Semua' && bp.elemen !== bpElemenFilter) return false;
        if (bpLevelFilter !== 'Semua' && bp.levelKognitif !== bpLevelFilter) return false;
        return true;
      }),
    [blueprintSummary.blueprints, bpSearch, bpElemenFilter, bpLevelFilter]
  );

  const elemenOptions = useMemo(
    () => Array.from(new Set(questions.map((q) => q.elemen))),
    [questions]
  );

  const filteredBankQuestions = useMemo(
    () =>
      questions.filter((q) => {
        if (bankElemenFilter !== 'Semua' && q.elemen !== bankElemenFilter) return false;
        if (bankSearch.trim()) {
          const s = bankSearch.toLowerCase();
          return (
            q.text.toLowerCase().includes(s) ||
            q.topic.toLowerCase().includes(s) ||
            String(q.id).includes(s)
          );
        }
        return true;
      }),
    [questions, bankElemenFilter, bankSearch]
  );

  const itemAnalysis = useMemo(
    () => analyzeExamItems(questions, results),
    [questions, results]
  );

  const handleDownloadQuestionPaper = async () => {
    setIsGeneratingPdf(true);
    try {
      await downloadQuestionPaperPdf(questions);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleSaveGasUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setGasUrl(gasUrlInput);
    showToast('success', 'URL Google Apps Script berhasil disimpan.');
    loadData(false);
  };

  const tabs: Array<{ id: TeacherTab; label: string; icon: React.ReactNode }> = [
    { id: 'rekap', label: 'Rekap Nilai', icon: <Users className="w-4 h-4" /> },
    { id: 'kisikisi', label: 'Kisi-Kisi Soal', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'banksoal', label: 'Bank Soal & Naskah', icon: <Edit3 className="w-4 h-4" /> },
    { id: 'analisis', label: 'Analisis Butir Soal', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'pengaturan', label: 'Pengaturan', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
            <span>Panel Guru</span>
            <span aria-hidden="true">·</span>
            <span>{SCHOOL_CONFIG.SEKOLAH}</span>
            <span aria-hidden="true">·</span>
            <span>Kelas {SCHOOL_CONFIG.KELAS}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-1">
            Rekapitulasi &amp; Pengelolaan Tes Sumatif
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleToggleLiveSync}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer whitespace-nowrap min-h-[40px] ${
              liveSync
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
            }`}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${silentRefreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>
              {liveSync
                ? `Live Auto-Sync${lastSyncTime ? ` · ${lastSyncTime}` : ''}`
                : 'Auto-Sync Dijeda'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => loadData(false)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap min-h-[40px]"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-3 ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <span className="font-semibold">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-500 hover:text-slate-800 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-200/70 rounded-xl overflow-x-auto">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
                active
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'rekap' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
              <span className="text-xs font-medium text-slate-500 block">Total Peserta</span>
              <span className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1 block">
                {stats.total} Siswa
              </span>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
              <span className="text-xs font-medium text-slate-500 block">
                Tuntas (KKTP {SCHOOL_CONFIG.KKTP})
              </span>
              <span className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-1 block">
                {stats.passed} Siswa
              </span>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
              <span className="text-xs font-medium text-slate-500 block">Perlu Remedial</span>
              <span className="text-2xl font-extrabold text-amber-700 tabular-nums mt-1 block">
                {stats.remedial} Siswa
              </span>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
              <span className="text-xs font-medium text-slate-500 block">Rata-Rata Nilai</span>
              <span className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1 block">
                {stats.avg}
              </span>
            </div>
          </div>

          {syncWarning && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-3">
              <span>{syncWarning}</span>
              <button
                type="button"
                onClick={() => setActiveTab('pengaturan')}
                className="px-3 py-1.5 bg-amber-200 hover:bg-amber-300 text-amber-950 font-bold rounded-lg whitespace-nowrap cursor-pointer"
              >
                Atur URL
              </button>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Cari nama atau no absen..."
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-600 focus:outline-none min-h-[40px]"
                  />
                </div>

                <select
                  aria-label="Filter mata pelajaran"
                  value={subjectFilter}
                  onChange={(e) => {
                    setSubjectFilter(e.target.value);
                    setPage(1);
                  }}
                  className="px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none min-h-[40px]"
                >
                  <option value="Semua">Semua Mapel</option>
                  {subjectOptions.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter status kelulusan"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none min-h-[40px]"
                >
                  <option value="Semua">Semua Status</option>
                  <option value="Lulus">Lulus</option>
                  <option value="Belum Lulus">Belum Lulus</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadRecapPdf(filteredResults.length > 0 ? filteredResults : results)
                  }
                  disabled={results.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl disabled:opacity-45 cursor-pointer whitespace-nowrap min-h-[40px]"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Unduh Rekap PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => downloadRecapExcel(results, questions)}
                  disabled={results.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl disabled:opacity-45 cursor-pointer whitespace-nowrap min-h-[40px]"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Unduh Excel (.xlsx)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowClearAllModal(true)}
                  disabled={results.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl disabled:opacity-45 cursor-pointer whitespace-nowrap min-h-[40px]"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Hapus Semua</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-3 text-center w-12">No</th>
                    <th
                      className="py-3 px-3 cursor-pointer hover:bg-slate-100"
                      onClick={() => handleSort('timestamp')}
                    >
                      Timestamp
                    </th>
                    <th
                      className="py-3 px-3 cursor-pointer hover:bg-slate-100"
                      onClick={() => handleSort('nama')}
                    >
                      Nama Siswa
                    </th>
                    <th className="py-3 px-3">Mata Pelajaran</th>
                    <th
                      className="py-3 px-3 text-center cursor-pointer hover:bg-slate-100"
                      onClick={() => handleSort('noAbsen')}
                    >
                      Absen
                    </th>
                    <th className="py-3 px-3 text-center">Benar</th>
                    <th className="py-3 px-3 text-center">Salah</th>
                    <th
                      className="py-3 px-3 text-center cursor-pointer hover:bg-slate-100"
                      onClick={() => handleSort('nilai')}
                    >
                      Nilai
                    </th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-3 text-center">Integritas</th>
                    <th className="py-3 px-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {paginatedResults.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-10 text-center text-slate-500">
                        Belum ada data hasil pengerjaan tes yang tercatat.
                      </td>
                    </tr>
                  ) : (
                    paginatedResults.map((res, idx) => {
                      const passed =
                        res.status === 'Lulus' || res.nilai >= SCHOOL_CONFIG.KKTP;
                      return (
                        <tr key={res.id} className="hover:bg-slate-50">
                          <td className="py-3 px-3 text-center tabular-nums text-slate-500">
                            {(page - 1) * 10 + idx + 1}
                          </td>
                          <td className="py-3 px-3 tabular-nums text-slate-600 whitespace-nowrap">
                            {res.timestamp}
                          </td>
                          <td className="py-3 px-3 font-semibold text-slate-900">
                            {res.nama}
                          </td>
                          <td className="py-3 px-3 text-slate-600">
                            {res.mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN}
                          </td>
                          <td className="py-3 px-3 text-center tabular-nums">
                            {res.noAbsen}
                          </td>
                          <td className="py-3 px-3 text-center tabular-nums text-emerald-700 font-semibold">
                            {res.benar}
                          </td>
                          <td className="py-3 px-3 text-center tabular-nums text-rose-700 font-semibold">
                            {res.salah}
                          </td>
                          <td className="py-3 px-3 text-center tabular-nums font-bold text-slate-900">
                            {res.nilai}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            {passed ? (
                              <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Lulus
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                                Remedial
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            {res.submissionReason === 'violation_limit' ? (
                              <span className="inline-flex items-center gap-1 font-bold text-red-700">
                                <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                                Auto-Submit (3x)
                              </span>
                            ) : (res.violationsCount ?? 0) > 0 ? (
                              <span className="text-amber-700 font-semibold tabular-nums">
                                {res.violationsCount}x Peringatan
                              </span>
                            ) : (
                              <span className="text-slate-500">Bersih</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setDetailResult(res)}
                                title="Lihat detail hasil"
                                className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(res)}
                                title="Hapus data siswa"
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                <span className="tabular-nums">
                  Halaman {page} dari {totalPages} ({filteredResults.length} data)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page === 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={page === totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'kisikisi' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Matriks Kisi-Kisi Penulisan Soal
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Pemetaan Capaian Pembelajaran, Tujuan Pembelajaran, Indikator Soal, dan Level
                Kognitif ({questions.length} butir).
              </p>
            </div>
            <button
              type="button"
              onClick={() => downloadBlueprintPdf(questions)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Unduh PDF Kisi-Kisi Resmi</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-xs font-bold text-slate-700">Distribusi Elemen / CP</h3>
              <div className="space-y-2.5">
                {blueprintSummary.elemenDistribution.map((item) => (
                  <div key={item.elemen} className="text-xs">
                    <div className="flex justify-between text-slate-700 mb-1">
                      <span className="truncate pr-2">{item.elemen}</span>
                      <span className="font-bold tabular-nums">
                        {item.count} ({item.percentage}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600"
                        style={{ width: `${item.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-xs font-bold text-slate-700">Distribusi Level Kognitif</h3>
              <div className="space-y-2.5">
                {blueprintSummary.levelDistribution.map((item) => (
                  <div key={item.level} className="text-xs">
                    <div className="flex justify-between text-slate-700 mb-1">
                      <span>{item.label}</span>
                      <span className="font-bold tabular-nums">
                        {item.count} ({item.percentage}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600"
                        style={{ width: `${item.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-xs font-bold text-slate-700">Tingkat Kesukaran</h3>
              <div className="space-y-2.5">
                {blueprintSummary.difficultyDistribution.map((item) => (
                  <div key={item.difficulty} className="text-xs">
                    <div className="flex justify-between text-slate-700 mb-1">
                      <span>{item.difficulty}</span>
                      <span className="font-bold tabular-nums">
                        {item.count} ({item.percentage}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-slate-700"
                        style={{ width: `${item.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                value={bpSearch}
                onChange={(e) => setBpSearch(e.target.value)}
                placeholder="Cari materi atau indikator..."
                className="flex-1 min-w-[200px] max-w-xs px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-600 focus:outline-none min-h-[40px]"
              />
              <select
                aria-label="Filter elemen kisi-kisi"
                value={bpElemenFilter}
                onChange={(e) => setBpElemenFilter(e.target.value)}
                className="px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white min-h-[40px]"
              >
                <option value="Semua">Semua Elemen</option>
                {elemenOptions.map((el) => (
                  <option key={el} value={el}>
                    {el}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter level kognitif"
                value={bpLevelFilter}
                onChange={(e) => setBpLevelFilter(e.target.value)}
                className="px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white min-h-[40px]"
              >
                <option value="Semua">Semua Level</option>
                <option value="L1">L1</option>
                <option value="L2">L2</option>
                <option value="L3">L3</option>
              </select>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-3 text-center w-12">No</th>
                    <th className="py-3 px-3 w-40">Elemen / CP</th>
                    <th className="py-3 px-3">Tujuan Pembelajaran</th>
                    <th className="py-3 px-3 w-44">Materi Pokok</th>
                    <th className="py-3 px-3">Indikator Soal</th>
                    <th className="py-3 px-3 text-center w-16">Level</th>
                    <th className="py-3 px-3 text-center w-24">Kesukaran</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredBlueprints.map((bp) => (
                    <tr key={bp.questionId} className="hover:bg-slate-50">
                      <td className="py-3 px-3 text-center font-mono font-bold tabular-nums">
                        {bp.noSoal}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900">{bp.elemen}</td>
                      <td className="py-3 px-3 text-slate-600 leading-relaxed">
                        {bp.tujuanPembelajaran}
                      </td>
                      <td className="py-3 px-3 text-slate-800">{bp.materiPokok}</td>
                      <td className="py-3 px-3 text-slate-600 leading-relaxed">
                        {bp.indikatorSoal}
                      </td>
                      <td className="py-3 px-3 text-center font-mono font-bold">
                        {bp.levelKognitif}
                      </td>
                      <td className="py-3 px-3 text-center text-slate-700">{bp.difficulty}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'banksoal' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Bank Soal &amp; Naskah Cetak</h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Kelola butir soal aktif, sunting redaksi atau kunci jawaban, dan unduh naskah siap
                cetak.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadQuestionPaper}
                disabled={isGeneratingPdf}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl cursor-pointer disabled:opacity-50 min-h-[42px]"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>{isGeneratingPdf ? 'Menyiapkan PDF...' : 'Unduh Naskah Soal (PDF)'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowResetQuestionsModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer min-h-[42px]"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Reset Soal Default</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                value={bankSearch}
                onChange={(e) => setBankSearch(e.target.value)}
                placeholder="Cari nomor atau narasi soal..."
                className="flex-1 min-w-[200px] max-w-xs px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-600 focus:outline-none min-h-[40px]"
              />
              <select
                aria-label="Filter elemen bank soal"
                value={bankElemenFilter}
                onChange={(e) => setBankElemenFilter(e.target.value)}
                className="px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white min-h-[40px]"
              >
                <option value="Semua">Semua Elemen</option>
                {elemenOptions.map((el) => (
                  <option key={el} value={el}>
                    {el}
                  </option>
                ))}
              </select>
            </div>

            <div className="divide-y divide-slate-200">
              {filteredBankQuestions.map((q) => (
                <div
                  key={q.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-bold text-slate-900 tabular-nums">Soal #{q.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>{q.elemen}</span>
                      <span aria-hidden="true">·</span>
                      <span>{q.topic}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">
                        {q.levelKognitif} / {q.difficulty}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 leading-relaxed">{q.text}</p>
                    <p className="text-xs text-emerald-700 font-semibold">
                      Kunci: {getCorrectAnswerDisplay(q)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setEditingQuestion(q)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl shrink-0 cursor-pointer self-start"
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit Soal</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'analisis' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Analisis Butir Soal (Teori Tes Klasik)
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Menghitung Indeks Kesukaran Empiris (P) dan Daya Pembeda (D) berdasarkan data
                respons peserta didik.
              </p>
            </div>
            <button
              type="button"
              onClick={() => downloadItemAnalysisExcel(results, questions)}
              disabled={results.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl cursor-pointer disabled:opacity-45 min-h-[42px]"
            >
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              <span>Unduh Matriks Analisis (.xlsx)</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-3 text-center w-12">No</th>
                    <th className="py-3 px-3">Elemen &amp; Materi</th>
                    <th className="py-3 px-3 text-center">Kunci</th>
                    <th className="py-3 px-3 text-center">Benar</th>
                    <th className="py-3 px-3 text-center">Salah</th>
                    <th className="py-3 px-3 text-center">Ketercapaian</th>
                    <th className="py-3 px-3 text-center">Kesukaran (P)</th>
                    <th className="py-3 px-3 text-center">Daya Pembeda (D)</th>
                    <th className="py-3 px-3">Rekomendasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {itemAnalysis.map((item) => (
                    <tr key={item.questionId} className="hover:bg-slate-50">
                      <td className="py-3 px-3 text-center font-mono font-bold tabular-nums">
                        {item.questionNumber}
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-semibold text-slate-900 block">{item.topic}</span>
                        <span className="text-[11px] text-slate-500">
                          {item.elemen} · {item.levelKognitif}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center font-mono font-bold">
                        {item.correctAnswerDisplay}
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-emerald-700 tabular-nums">
                        {item.correctCount}
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-rose-700 tabular-nums">
                        {item.incorrectCount}
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums">
                        {item.persentaseKetercapaian}%
                      </td>
                      <td className="py-3 px-3 text-center tabular-nums">
                        <span className="font-mono font-bold">{item.indeksKesukaran}</span>
                        <span className="text-[11px] text-slate-500 block">
                          {item.klasifikasiKesukaran}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center tabular-nums">
                        <span className="font-mono font-bold">{item.dayaPembeda}</span>
                        <span className="text-[11px] text-slate-500 block">
                          {item.interpretasiDayaPembeda}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-600">{item.rekomendasi}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'pengaturan' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Pengaturan Pelaksanaan Ujian
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Atur keamanan ujian dan akses pembahasan setelah siswa selesai mengerjakan.
              </p>
            </div>

            <div className="space-y-4 pt-2 border-t border-slate-100">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Izinkan Siswa Melihat Pembahasan &amp; Kunci
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Jika diaktifkan, halaman laporan hasil tes siswa menampilkan kunci jawaban dan
                    pembahasan lengkap.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={allowReview}
                  onClick={() => onToggleAllowReview(!allowReview)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    allowReview ? 'bg-emerald-700' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                      allowReview ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-start justify-between gap-4 pt-4 border-t border-slate-100">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Mode Pengawasan Ketat (Anti-Pindah Tab)
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Mengaktifkan layar penuh dan memantau perpindahan tab browser dengan batas 3
                    kali pelanggaran sebelum auto-submit.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={strictSecurityMode}
                  onClick={() => onToggleStrictSecurityMode(!strictSecurityMode)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    strictSecurityMode ? 'bg-emerald-700' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                      strictSecurityMode ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Sinkronisasi Google Spreadsheet
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Hubungkan aplikasi dengan URL Web App Google Apps Script sekolah.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGasGuide(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl cursor-pointer whitespace-nowrap"
              >
                <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Panduan &amp; Skrip GAS</span>
              </button>
            </div>

            <form onSubmit={handleSaveGasUrl} className="space-y-4 pt-2 border-t border-slate-100">
              <div>
                <label
                  htmlFor="input-gas-url"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  URL Google Apps Script Web App (/exec)
                </label>
                <input
                  id="input-gas-url"
                  type="url"
                  value={gasUrlInput}
                  onChange={(e) => setGasUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full px-3.5 py-2.5 text-xs font-mono rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-600 focus:outline-none min-h-[44px]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setGasUrlInput(SCHOOL_CONFIG.GOOGLE_APPS_SCRIPT_URL);
                    setGasUrl('');
                    showToast('info', 'URL Spreadsheet dikembalikan ke konfigurasi bawaan sekolah.');
                  }}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  Gunakan URL Bawaan Sekolah
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl cursor-pointer"
                >
                  <Save className="w-4 h-4" aria-hidden="true" />
                  <span>Simpan URL</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detailResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-slate-200 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Detail Hasil Peserta Didik</h3>
              <button
                type="button"
                onClick={() => setDetailResult(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs sm:text-sm">
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Nama Siswa</span>
                <span className="font-bold text-slate-900">{detailResult.nama}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Nomor Absen / Kelas</span>
                <span className="font-medium text-slate-800 tabular-nums">
                  {detailResult.noAbsen} / Kelas {detailResult.kelas}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Tanggal Lahir</span>
                <span className="font-medium text-slate-800">{detailResult.tglLahir || '-'}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Waktu Pengerjaan</span>
                <span className="font-medium text-slate-800 tabular-nums">
                  {detailResult.timestamp}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Benar / Salah / Nilai</span>
                <span className="font-bold text-emerald-700 tabular-nums">
                  {detailResult.benar} Benar · {detailResult.salah} Salah · Nilai{' '}
                  {detailResult.nilai}
                </span>
              </div>
            </div>
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => downloadStudentResultPdf(detailResult)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download Lembar Hasil (PDF)</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailResult(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-xl space-y-4">
            <h4 className="text-base font-bold text-slate-900">Hapus Data Nilai Siswa?</h4>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Data atas nama <strong>{deleteTarget.nama}</strong> (Absen {deleteTarget.noAbsen})
              akan dihapus dari daftar lokal dan Google Spreadsheet.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? 'Menghapus...' : 'Ya, Hapus Data'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showClearAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-xl space-y-4">
            <h4 className="text-base font-bold text-slate-900">Konfirmasi Hapus Semua Data</h4>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Tindakan ini akan menghapus seluruh rekapan nilai siswa pada filter aktif (
              {subjectFilter}). Ketik <strong className="text-red-600">HAPUS</strong> untuk
              melanjutkan.
            </p>
            <input
              type="text"
              value={clearConfirmText}
              onChange={(e) => setClearConfirmText(e.target.value)}
              placeholder="Ketik HAPUS..."
              className="w-full px-3 py-2 text-xs sm:text-sm font-bold uppercase rounded-xl border border-slate-300 focus:ring-2 focus:ring-red-500 focus:outline-none"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isClearing}
                onClick={() => {
                  setShowClearAllModal(false);
                  setClearConfirmText('');
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isClearing || clearConfirmText.trim().toUpperCase() !== 'HAPUS'}
                onClick={handleConfirmClearAll}
                className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer disabled:opacity-40"
              >
                {isClearing ? 'Menghapus...' : `Hapus Semua (${results.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {showResetQuestionsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-xl space-y-4">
            <h4 className="text-base font-bold text-slate-900">
              Kembalikan Soal ke Pengaturan Awal?
            </h4>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Seluruh perubahan yang pernah Anda lakukan pada Bank Soal akan dikembalikan ke 50 soal
              standar bawaan.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowResetQuestionsModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetDefaultQuestions();
                  setShowResetQuestionsModal(false);
                  showToast('success', 'Bank soal berhasil dikembalikan ke default.');
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                Ya, Reset Soal
              </button>
            </div>
          </div>
        </div>
      )}

      <EditQuestionModal
        question={editingQuestion}
        isOpen={Boolean(editingQuestion)}
        onClose={() => setEditingQuestion(null)}
        onSave={(updated) => {
          onUpdateQuestion(updated);
          showToast('success', `Soal #${updated.id} berhasil diperbarui.`);
        }}
      />

      <GasGuideModal isOpen={showGasGuide} onClose={() => setShowGasGuide(false)} />
    </section>
  );
}

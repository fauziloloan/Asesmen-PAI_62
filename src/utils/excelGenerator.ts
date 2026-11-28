import * as XLSX from 'xlsx';
import { SCHOOL_CONFIG } from '../constants';
import { ExamResult, Question } from '../types';
import { analyzeExamItems, getQuestionTypeLabel } from './assessmentAnalytics';

function sanitizeSheetName(name: string): string {
  return name.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Sheet';
}

function buildAutoFitSheet(
  rows: Array<Array<string | number>>,
  minColWidth = 10,
  maxColWidth = 44
): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const colCount = rows[0]?.length || 0;
  const cols: XLSX.ColInfo[] = [];

  for (let c = 0; c < colCount; c++) {
    let width = minColWidth;
    for (let r = 0; r < rows.length; r++) {
      const cell = rows[r]?.[c];
      const len = String(cell ?? '').length + 2;
      if (len > width) width = len;
    }
    cols.push({ wch: Math.min(width, maxColWidth) });
  }

  ws['!cols'] = cols;
  if (rows.length > 1 && colCount > 0) {
    ws['!autofilter'] = {
      ref: XLSX.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: rows.length - 1, c: colCount - 1 },
      }),
    };
  }
  return ws;
}

function getIntegritySummary(result: ExamResult) {
  const statusSubmit =
    result.submissionReason === 'violation_limit'
      ? 'Auto-Submit (Batas Pelanggaran 3x)'
      : result.submissionReason === 'time_up'
      ? 'Auto-Submit (Waktu Habis)'
      : 'Submit Normal';

  const catatan =
    result.terminationNote ||
    (result.violationsCount && result.violationsCount > 0
      ? `${result.violationsCount}x peringatan pindah tab`
      : 'Bersih');

  const logHistory =
    result.violationLogs && result.violationLogs.length > 0
      ? result.violationLogs.map((l) => `${l.timestamp} (${l.reason})`).join('; ')
      : '-';

  return { statusSubmit, catatan, logHistory };
}

export function downloadRecapExcel(results: ExamResult[], questions: Question[]): void {
  const wb = XLSX.utils.book_new();

  const header1 = [
    'No',
    'Timestamp',
    'Nama Siswa',
    'Mata Pelajaran',
    'Kelas',
    'Nomor Absen',
    'Tanggal Lahir',
    'Benar',
    'Salah',
    'Nilai',
    'Status',
    'Durasi Pengerjaan',
    'Jumlah Pelanggaran',
    'Status Pengerjaan',
    'Catatan Integritas',
  ];

  const rows1 = results.map((res, idx) => {
    const passed = res.status === 'Lulus' || (res.nilai ?? 0) >= SCHOOL_CONFIG.KKTP;
    const { statusSubmit, catatan } = getIntegritySummary(res);
    return [
      idx + 1,
      res.timestamp || '-',
      res.nama || '-',
      res.mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN,
      res.kelas || SCHOOL_CONFIG.KELAS,
      res.noAbsen || '-',
      res.tglLahir || '-',
      Number(res.benar ?? 0),
      Number(res.salah ?? 0),
      Number(res.nilai ?? 0),
      passed ? 'Lulus' : 'Belum Lulus',
      res.durasiPengerjaan || '-',
      Number(res.violationsCount ?? 0),
      statusSubmit,
      catatan,
    ];
  });

  XLSX.utils.book_append_sheet(
    wb,
    buildAutoFitSheet([header1, ...rows1]),
    sanitizeSheetName('Rekap Nilai')
  );

  const total = results.length;
  const passedCount = results.filter(
    (r) => r.status === 'Lulus' || (r.nilai ?? 0) >= SCHOOL_CONFIG.KKTP
  ).length;
  const remedialCount = total - passedCount;
  const avg =
    total > 0
      ? Math.round((results.reduce((acc, r) => acc + (r.nilai ?? 0), 0) / total) * 10) / 10
      : 0;
  const sorted = [...results].sort((a, b) => (b.nilai ?? 0) - (a.nilai ?? 0));
  const highest = sorted[0];
  const lowest = sorted[sorted.length - 1];
  const dist90 = results.filter((r) => (r.nilai ?? 0) >= 90).length;
  const distKKTP = results.filter(
    (r) => (r.nilai ?? 0) >= SCHOOL_CONFIG.KKTP && (r.nilai ?? 0) < 90
  ).length;
  const distBelow = results.filter((r) => (r.nilai ?? 0) < SCHOOL_CONFIG.KKTP).length;
  const totalViolations = results.reduce((acc, r) => acc + Number(r.violationsCount ?? 0), 0);
  const autoSubmitCount = results.filter((r) => r.submissionReason === 'violation_limit').length;

  const summaryRows: Array<Array<string | number>> = [
    ['Indikator Statistik', 'Nilai / Ringkasan', 'Keterangan'],
    ['Satuan Pendidikan', SCHOOL_CONFIG.SEKOLAH, SCHOOL_CONFIG.ALAMAT_SEKOLAH],
    ['Mata Pelajaran Utama', SCHOOL_CONFIG.MATA_PELAJARAN, `Materi: ${SCHOOL_CONFIG.MATERI}`],
    ['Kelas & KKTP Acuan', SCHOOL_CONFIG.KELAS, `KKTP Minimal: ${SCHOOL_CONFIG.KKTP}`],
    ['Total Peserta Ujian', total, 'Seluruh data siswa terekam'],
    [
      'Jumlah Tuntas (Lulus KKTP)',
      passedCount,
      total > 0 ? `${Math.round((passedCount / total) * 1000) / 10}%` : '0%',
    ],
    [
      'Jumlah Remedial (Belum Tuntas)',
      remedialCount,
      total > 0 ? `${Math.round((remedialCount / total) * 1000) / 10}%` : '0%',
    ],
    ['Rata-Rata Nilai Kelas', avg, `Batas KKTP: ${SCHOOL_CONFIG.KKTP}`],
    [
      'Nilai Tertinggi',
      highest ? Number(highest.nilai ?? 0) : 0,
      highest ? `${highest.nama} (Absen ${highest.noAbsen})` : '-',
    ],
    [
      'Nilai Terendah',
      lowest ? Number(lowest.nilai ?? 0) : 0,
      lowest ? `${lowest.nama} (Absen ${lowest.noAbsen})` : '-',
    ],
    ['Distribusi Nilai 90 - 100 (Sangat Baik)', dist90, 'Kategori Pengayaan'],
    [`Distribusi Nilai ${SCHOOL_CONFIG.KKTP} - 89 (Tuntas)`, distKKTP, 'Memenuhi KKTP'],
    [`Distribusi Nilai < ${SCHOOL_CONFIG.KKTP} (Remedial)`, distBelow, 'Perlu Tindak Lanjut'],
    ['Total Kejadian Pindah Tab (Pelanggaran)', totalViolations, 'Akumulasi log keamanan siswa'],
    ['Siswa Auto-Submit (Batas Pelanggaran 3x)', autoSubmitCount, 'Dihentikan otomatis sistem'],
  ];

  XLSX.utils.book_append_sheet(
    wb,
    buildAutoFitSheet(summaryRows, 14, 48),
    sanitizeSheetName('Ringkasan Statistik')
  );

  const itemStats = analyzeExamItems(questions, results);
  const header3 = [
    'No Soal',
    'Elemen / CP',
    'Topik / Materi Pokok',
    'Bentuk Soal',
    'Level Kognitif',
    'Kunci Jawaban',
    'Jumlah Benar',
    'Benar Sebagian',
    'Jumlah Salah',
    'Ketercapaian (%)',
    'Kesukaran Empiris',
    'Daya Pembeda (D)',
    'Interpretasi Daya Pembeda',
  ];

  const rows3 = itemStats.map((st) => [
    st.questionNumber,
    st.elemen,
    st.topic,
    getQuestionTypeLabel(st.type),
    st.levelKognitif,
    st.correctAnswerDisplay,
    st.correctCount,
    st.partialCount,
    st.incorrectCount,
    st.persentaseKetercapaian,
    st.klasifikasiKesukaran,
    st.dayaPembeda,
    st.interpretasiDayaPembeda,
  ]);

  XLSX.utils.book_append_sheet(
    wb,
    buildAutoFitSheet([header3, ...rows3], 10, 40),
    sanitizeSheetName('Detail Jawaban & Butir')
  );

  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Rekap_Nilai_Tes_Sumatif_Kelas_${SCHOOL_CONFIG.KELAS}_${dateStr}.xlsx`);
}

export function downloadItemAnalysisExcel(results: ExamResult[], questions: Question[]): void {
  const wb = XLSX.utils.book_new();
  const itemStats = analyzeExamItems(questions, results);

  const matrixHeader: Array<string | number> = [
    'No',
    'Absen',
    'Nama Siswa',
    'Kelas',
    ...questions.map((_, i) => `S${i + 1}`),
    'Total Benar',
    'Nilai',
    'Status',
    'Durasi',
    'Pelanggaran',
    'Waktu Submit',
  ];

  const matrixRows = results.map((res, idx) => {
    const scores = questions.map((q) => {
      const resp = res.itemResponses?.[q.id];
      return resp ? Number(resp.score) : '-';
    });
    const passed = res.status === 'Lulus' || (res.nilai ?? 0) >= SCHOOL_CONFIG.KKTP;
    return [
      idx + 1,
      res.noAbsen || '-',
      res.nama || '-',
      res.kelas || SCHOOL_CONFIG.KELAS,
      ...scores,
      Number(res.benar ?? 0),
      Number(res.nilai ?? 0),
      passed ? 'Lulus' : 'Belum Lulus',
      res.durasiPengerjaan || '-',
      Number(res.violationsCount ?? 0),
      res.timestamp || '-',
    ];
  });

  const footerCorrect = ['', '', 'Jumlah Benar per Soal', '', ...itemStats.map((s) => s.correctCount), '', '', '', '', '', ''];
  const footerPct = ['', '', 'Ketercapaian (%)', '', ...itemStats.map((s) => s.persentaseKetercapaian), '', '', '', '', '', ''];
  const footerDiff = ['', '', 'Kesukaran Empiris', '', ...itemStats.map((s) => s.klasifikasiKesukaran), '', '', '', '', '', ''];
  const footerDisc = ['', '', 'Daya Pembeda (D)', '', ...itemStats.map((s) => s.dayaPembeda), '', '', '', '', '', ''];

  XLSX.utils.book_append_sheet(
    wb,
    buildAutoFitSheet([matrixHeader, ...matrixRows, footerCorrect, footerPct, footerDiff, footerDisc], 6, 32),
    sanitizeSheetName('Matriks Jawaban')
  );

  const statHeader = [
    'No Soal',
    'Elemen',
    'Topik / Materi Pokok',
    'Level Kognitif',
    'Kunci Jawaban',
    'Jumlah Benar',
    'Jumlah Salah',
    'Ketercapaian (%)',
    'Indeks Kesukaran (P)',
    'Klasifikasi Kesukaran',
    'Daya Pembeda (D)',
    'Interpretasi',
    'Rekomendasi',
  ];

  const statRows = itemStats.map((s) => [
    s.questionNumber,
    s.elemen,
    s.topic,
    s.levelKognitif,
    s.correctAnswerDisplay,
    s.correctCount,
    s.incorrectCount,
    s.persentaseKetercapaian,
    s.indeksKesukaran,
    s.klasifikasiKesukaran,
    s.dayaPembeda,
    s.interpretasiDayaPembeda,
    s.rekomendasi,
  ]);

  XLSX.utils.book_append_sheet(
    wb,
    buildAutoFitSheet([statHeader, ...statRows], 10, 42),
    sanitizeSheetName('Statistik Butir Soal')
  );

  const integrityHeader = [
    'No',
    'Absen',
    'Nama Siswa',
    'Kelas',
    'Mata Pelajaran',
    'Benar',
    'Salah',
    'Nilai',
    'Status',
    'Pelanggaran',
    'Status Pengerjaan',
    'Catatan Integritas',
    'Riwayat Waktu Pelanggaran',
    'Timestamp',
  ];

  const integrityRows = results.map((res, idx) => {
    const passed = res.status === 'Lulus' || (res.nilai ?? 0) >= SCHOOL_CONFIG.KKTP;
    const { statusSubmit, catatan, logHistory } = getIntegritySummary(res);
    return [
      idx + 1,
      res.noAbsen || '-',
      res.nama || '-',
      res.kelas || SCHOOL_CONFIG.KELAS,
      res.mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN,
      Number(res.benar ?? 0),
      Number(res.salah ?? 0),
      Number(res.nilai ?? 0),
      passed ? 'Lulus' : 'Belum Lulus',
      Number(res.violationsCount ?? 0),
      statusSubmit,
      catatan,
      logHistory,
      res.timestamp || '-',
    ];
  });

  XLSX.utils.book_append_sheet(
    wb,
    buildAutoFitSheet([integrityHeader, ...integrityRows], 10, 48),
    sanitizeSheetName('Rekap Nilai & Integritas')
  );

  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Matriks_Analisis_Butir_Soal_Kelas_${SCHOOL_CONFIG.KELAS}_${dateStr}.xlsx`);
}

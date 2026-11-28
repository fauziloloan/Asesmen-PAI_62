export type QuestionType = 'pg' | 'pgk' | 'pgk_kategori';
export type CognitiveLevel = 'L1' | 'L2' | 'L3';
export type DifficultyLevel = 'Mudah' | 'Sedang' | 'Sukar';

export interface QuestionOption {
  id: string;
  text: string;
}

export interface StatementItem {
  id: string;
  text: string;
  correctAnswer: boolean;
}

export interface Question {
  id: number;
  originalQuestionId?: number;
  type: QuestionType;
  elemen: string;
  topic: string;
  levelKognitif: CognitiveLevel;
  difficulty: DifficultyLevel;
  bobot: number;
  tujuanPembelajaran: string;
  indikatorSoal: string;
  text: string;
  imageUrl?: string;
  imageCaption?: string;
  options?: QuestionOption[];
  statements?: StatementItem[];
  correctAnswer?: string | string[];
  explanation: string;
}

export interface BirthDate {
  hari: string;
  bulan: string;
  tahun: string;
}

export interface StudentIdentity {
  nama: string;
  noAbsen: string;
  tglLahir?: BirthDate;
}

export interface ViolationLog {
  timestamp: string;
  reason: string;
}

export interface ItemResponse {
  questionId: number;
  isCorrect: boolean;
  score: number;
  maxScore: number;
  status: 'benar' | 'sebagian' | 'salah';
  userAnswerText: string;
}

export interface ExamResult {
  id: string;
  timestamp: string;
  nama: string;
  noAbsen: string;
  kelas: string;
  tglLahir: string;
  mataPelajaran: string;
  sekolah: string;
  benar: number;
  salah: number;
  nilai: number;
  status: string;
  durasiPengerjaan?: string;
  detailJawaban?: Record<string, string | string[] | Record<string, boolean> | null>;
  itemResponses?: Record<number, ItemResponse>;
  violationsCount?: number;
  violationLogs?: ViolationLog[];
  submissionReason?: 'normal' | 'time_up' | 'violation_limit';
  terminationNote?: string;
}

export interface BlueprintItem {
  noSoal: number;
  questionId: number;
  elemen: string;
  tujuanPembelajaran: string;
  materiPokok: string;
  indikatorSoal: string;
  levelKognitif: CognitiveLevel;
  difficulty: DifficultyLevel;
  bentukSoal: string;
  bobot: number;
}

export interface BlueprintSummary {
  blueprints: BlueprintItem[];
  elemenDistribution: Array<{ elemen: string; count: number; percentage: number }>;
  levelDistribution: Array<{ level: CognitiveLevel; label: string; count: number; percentage: number }>;
  difficultyDistribution: Array<{ difficulty: DifficultyLevel; count: number; percentage: number }>;
  typeDistribution: Array<{ type: QuestionType; label: string; count: number; percentage: number }>;
}

export interface ItemAnalysisStat {
  questionId: number;
  questionNumber: number;
  elemen: string;
  topic: string;
  type: QuestionType;
  levelKognitif: CognitiveLevel;
  difficulty: DifficultyLevel;
  correctAnswerDisplay: string;
  totalAttempts: number;
  correctCount: number;
  partialCount: number;
  incorrectCount: number;
  persentaseKetercapaian: number;
  indeksKesukaran: number;
  klasifikasiKesukaran: string;
  dayaPembeda: number;
  interpretasiDayaPembeda: string;
  rekomendasi: string;
}

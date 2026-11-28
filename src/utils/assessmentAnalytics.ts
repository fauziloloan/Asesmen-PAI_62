import {
  BlueprintSummary,
  CognitiveLevel,
  DifficultyLevel,
  ExamResult,
  ItemAnalysisStat,
  Question,
  QuestionType,
} from '../types';

export function formatIndonesianDate(date = new Date()): string {
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function getQuestionTypeLabel(type: QuestionType): string {
  if (type === 'pgk') return 'Pilihan Ganda Kompleks (PGK)';
  if (type === 'pgk_kategori') return 'PGK Kategori (Benar / Salah)';
  return 'Pilihan Ganda (PG)';
}

export function getCorrectAnswerDisplay(question: Question): string {
  if (question.type === 'pg') {
    return typeof question.correctAnswer === 'string' ? question.correctAnswer : '-';
  }
  if (question.type === 'pgk') {
    return Array.isArray(question.correctAnswer) ? question.correctAnswer.join(', ') : '-';
  }
  if (question.type === 'pgk_kategori' && question.statements) {
    return question.statements
      .map((s, idx) => `P${idx + 1}:${s.correctAnswer ? 'B' : 'S'}`)
      .join(' | ');
  }
  return '-';
}

export function generateBlueprintSummary(questions: Question[]): BlueprintSummary {
  const total = Math.max(1, questions.length);
  const blueprints = questions.map((q, idx) => ({
    noSoal: idx + 1,
    questionId: q.id,
    elemen: q.elemen,
    tujuanPembelajaran: q.tujuanPembelajaran,
    materiPokok: q.topic,
    indikatorSoal: q.indikatorSoal,
    levelKognitif: q.levelKognitif,
    difficulty: q.difficulty,
    bentukSoal: getQuestionTypeLabel(q.type),
    bobot: q.bobot || 1,
  }));

  const elemenMap = new Map<string, number>();
  questions.forEach((q) => {
    elemenMap.set(q.elemen, (elemenMap.get(q.elemen) || 0) + 1);
  });

  const levelConfigs: Array<{ level: CognitiveLevel; label: string }> = [
    { level: 'L1', label: 'L1 · LOTS (Pengetahuan & Pemahaman)' },
    { level: 'L2', label: 'L2 · MOTS (Penerapan & Ilustrasi)' },
    { level: 'L3', label: 'L3 · HOTS (Analisis & Pemecahan Masalah)' },
  ];

  const difficulties: DifficultyLevel[] = ['Mudah', 'Sedang', 'Sukar'];

  const typeConfigs: Array<{ type: QuestionType; label: string }> = [
    { type: 'pg', label: 'Pilihan Ganda (PG)' },
    { type: 'pgk', label: 'PG Kompleks (PGK)' },
    { type: 'pgk_kategori', label: 'PGK Kategori (B/S)' },
  ];

  return {
    blueprints,
    elemenDistribution: Array.from(elemenMap.entries()).map(([elemen, count]) => ({
      elemen,
      count,
      percentage: Math.round((count / total) * 100),
    })),
    levelDistribution: levelConfigs.map((cfg) => {
      const count = questions.filter((q) => q.levelKognitif === cfg.level).length;
      return {
        level: cfg.level,
        label: cfg.label,
        count,
        percentage: Math.round((count / total) * 100),
      };
    }),
    difficultyDistribution: difficulties.map((diff) => {
      const count = questions.filter((q) => q.difficulty === diff).length;
      return {
        difficulty: diff,
        count,
        percentage: Math.round((count / total) * 100),
      };
    }),
    typeDistribution: typeConfigs
      .map((cfg) => {
        const count = questions.filter((q) => q.type === cfg.type).length;
        return {
          type: cfg.type,
          label: cfg.label,
          count,
          percentage: Math.round((count / total) * 100),
        };
      })
      .filter((t) => t.count > 0),
  };
}

export function analyzeExamItems(
  questions: Question[],
  results: ExamResult[]
): ItemAnalysisStat[] {
  const validResults = results.filter(
    (r) => r.itemResponses && Object.keys(r.itemResponses).length > 0
  );
  const sorted = [...validResults].sort((a, b) => (b.nilai || 0) - (a.nilai || 0));
  const groupSize = Math.max(1, Math.round(sorted.length * 0.27));
  const upperGroup = sorted.slice(0, groupSize);
  const lowerGroup = sorted.slice(-groupSize);

  return questions.map((q, idx) => {
    let correctCount = 0;
    let partialCount = 0;
    let incorrectCount = 0;
    let scoreSum = 0;
    let totalAttempts = 0;

    validResults.forEach((res) => {
      const resp = res.itemResponses?.[q.id];
      if (!resp) return;
      totalAttempts += 1;
      scoreSum += Number(resp.score || 0);
      if (resp.status === 'benar' || resp.isCorrect) {
        correctCount += 1;
      } else if (resp.status === 'sebagian') {
        partialCount += 1;
      } else {
        incorrectCount += 1;
      }
    });

    const indeksKesukaran = totalAttempts > 0 ? Math.round((scoreSum / totalAttempts) * 100) / 100 : 0;
    const persentaseKetercapaian =
      totalAttempts > 0 ? Math.round((scoreSum / totalAttempts) * 100) : 0;

    let klasifikasiKesukaran = 'Belum Ada Data';
    if (totalAttempts > 0) {
      klasifikasiKesukaran =
        indeksKesukaran >= 0.71 ? 'Mudah' : indeksKesukaran >= 0.31 ? 'Sedang' : 'Sukar';
    }

    let dayaPembeda = 0;
    if (validResults.length >= 2) {
      const upperAvg =
        upperGroup.reduce((acc, r) => acc + Number(r.itemResponses?.[q.id]?.score || 0), 0) /
        upperGroup.length;
      const lowerAvg =
        lowerGroup.reduce((acc, r) => acc + Number(r.itemResponses?.[q.id]?.score || 0), 0) /
        lowerGroup.length;
      dayaPembeda = Math.round((upperAvg - lowerAvg) * 100) / 100;
    }

    let interpretasiDayaPembeda = 'Belum Ada Data';
    let rekomendasi = 'Menunggu minimal 2 data pengerjaan lengkap';

    if (validResults.length >= 2) {
      if (dayaPembeda >= 0.4) {
        interpretasiDayaPembeda = 'Sangat Baik';
        rekomendasi = 'Pertahankan dalam bank soal';
      } else if (dayaPembeda >= 0.3) {
        interpretasiDayaPembeda = 'Baik';
        rekomendasi = 'Layak digunakan kembali';
      } else if (dayaPembeda >= 0.2) {
        interpretasiDayaPembeda = 'Cukup';
        rekomendasi = 'Pertimbangkan revisi pengecoh';
      } else if (dayaPembeda >= 0) {
        interpretasiDayaPembeda = 'Jelek';
        rekomendasi = 'Perlu revisi redaksi/pengecoh';
      } else {
        interpretasiDayaPembeda = 'Negatif (Ditolak)';
        rekomendasi = 'Ganti atau perbaiki kunci soal';
      }
    }

    return {
      questionId: q.id,
      questionNumber: idx + 1,
      elemen: q.elemen,
      topic: q.topic,
      type: q.type,
      levelKognitif: q.levelKognitif,
      difficulty: q.difficulty,
      correctAnswerDisplay: getCorrectAnswerDisplay(q),
      totalAttempts,
      correctCount,
      partialCount,
      incorrectCount,
      persentaseKetercapaian,
      indeksKesukaran,
      klasifikasiKesukaran,
      dayaPembeda,
      interpretasiDayaPembeda,
      rekomendasi,
    };
  });
}

export function shuffleQuestionsByDifficulty(questions: Question[]): Question[] {
  const shuffle = (arr: Question[]): Question[] => {
    const copy = arr.map((q) => ({ ...q, originalQuestionId: q.originalQuestionId ?? q.id }));
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const mudah = shuffle(questions.filter((q) => q.difficulty === 'Mudah'));
  const sedang = shuffle(questions.filter((q) => q.difficulty === 'Sedang'));
  const sukar = shuffle(questions.filter((q) => q.difficulty === 'Sukar'));
  const other = shuffle(
    questions.filter(
      (q) => q.difficulty !== 'Mudah' && q.difficulty !== 'Sedang' && q.difficulty !== 'Sukar'
    )
  );

  return [...mudah, ...sedang, ...sukar, ...other];
}

export function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDuration(seconds: number): string {
  return `${Math.floor(seconds / 60)} menit ${seconds % 60} detik`;
}

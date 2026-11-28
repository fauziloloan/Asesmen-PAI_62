import React, { useEffect, useState } from 'react';
import { Save, X } from 'lucide-react';
import { CognitiveLevel, DifficultyLevel, Question, QuestionOption, StatementItem } from '../types';

interface EditQuestionModalProps {
  question: Question | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updated: Question) => void;
}

export function EditQuestionModal({
  question,
  isOpen,
  onClose,
  onSave,
}: EditQuestionModalProps) {
  const [elemen, setElemen] = useState('');
  const [topic, setTopic] = useState('');
  const [tujuanPembelajaran, setTujuanPembelajaran] = useState('');
  const [indikatorSoal, setIndikatorSoal] = useState('');
  const [levelKognitif, setLevelKognitif] = useState<CognitiveLevel>('L1');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Mudah');
  const [text, setText] = useState('');
  const [options, setOptions] = useState<QuestionOption[]>([]);
  const [statements, setStatements] = useState<StatementItem[]>([]);
  const [correctPg, setCorrectPg] = useState('A');
  const [correctPgk, setCorrectPgk] = useState<string[]>([]);
  const [explanation, setExplanation] = useState('');

  useEffect(() => {
    if (!question) return;
    setElemen(question.elemen);
    setTopic(question.topic);
    setTujuanPembelajaran(question.tujuanPembelajaran);
    setIndikatorSoal(question.indikatorSoal);
    setLevelKognitif(question.levelKognitif);
    setDifficulty(question.difficulty);
    setText(question.text);
    setOptions(question.options ? question.options.map((o) => ({ ...o })) : []);
    setStatements(question.statements ? question.statements.map((s) => ({ ...s })) : []);
    setCorrectPg(typeof question.correctAnswer === 'string' ? question.correctAnswer : 'A');
    setCorrectPgk(Array.isArray(question.correctAnswer) ? [...question.correctAnswer] : []);
    setExplanation(question.explanation);
  }, [question]);

  if (!isOpen || !question) return null;

  const updateOptionText = (idx: number, val: string) => {
    setOptions((prev) => prev.map((o, i) => (i === idx ? { ...o, text: val } : o)));
  };

  const updateStatementText = (idx: number, val: string) => {
    setStatements((prev) => prev.map((s, i) => (i === idx ? { ...s, text: val } : s)));
  };

  const updateStatementCorrect = (idx: number, val: boolean) => {
    setStatements((prev) => prev.map((s, i) => (i === idx ? { ...s, correctAnswer: val } : s)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...question,
      elemen: elemen.trim(),
      topic: topic.trim(),
      tujuanPembelajaran: tujuanPembelajaran.trim(),
      indikatorSoal: indikatorSoal.trim(),
      levelKognitif,
      difficulty,
      text: text.trim(),
      explanation: explanation.trim(),
      options: question.type === 'pgk_kategori' ? undefined : options,
      statements: question.type === 'pgk_kategori' ? statements : undefined,
      correctAnswer:
        question.type === 'pg' ? correctPg : question.type === 'pgk' ? correctPgk : undefined,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-xl border border-slate-200 max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 shrink-0">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              Edit Soal #{question.id} · {question.elemen}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Perubahan tersimpan langsung pada memori perangkat untuk sesi tes berikutnya.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup editor soal"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto py-4 space-y-4 pr-1 flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Elemen / Capaian
              </label>
              <input
                type="text"
                value={elemen}
                onChange={(e) => setElemen(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Topik / Materi Pokok
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Level Kognitif
              </label>
              <select
                value={levelKognitif}
                onChange={(e) => setLevelKognitif(e.target.value as CognitiveLevel)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              >
                <option value="L1">L1 (LOTS - Pemahaman)</option>
                <option value="L2">L2 (MOTS - Penerapan)</option>
                <option value="L3">L3 (HOTS - Penalaran)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tingkat Kesukaran
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              >
                <option value="Mudah">Mudah</option>
                <option value="Sedang">Sedang</option>
                <option value="Sukar">Sukar</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tujuan Pembelajaran
            </label>
            <input
              type="text"
              value={tujuanPembelajaran}
              onChange={(e) => setTujuanPembelajaran(e.target.value)}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Indikator Soal
            </label>
            <input
              type="text"
              value={indikatorSoal}
              onChange={(e) => setIndikatorSoal(e.target.value)}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Narasi Pertanyaan
            </label>
            <textarea
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full px-3 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-600 focus:outline-none leading-relaxed"
              required
            />
          </div>

          {question.type === 'pg' && options.length > 0 && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Pilihan Jawaban &amp; Kunci (Pilih radio button untuk kunci)
              </label>
              {options.map((opt, idx) => (
                <div key={opt.id} className="flex items-center gap-2.5">
                  <input
                    type="radio"
                    name="correct-pg"
                    checked={correctPg === opt.id}
                    onChange={() => setCorrectPg(opt.id)}
                    aria-label={`Jadikan ${opt.id} sebagai kunci`}
                    className="w-4 h-4 accent-emerald-700 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-700 w-5">{opt.id}.</span>
                  <input
                    type="text"
                    value={opt.text}
                    onChange={(e) => updateOptionText(idx, e.target.value)}
                    className="flex-1 px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                    required
                  />
                </div>
              ))}
            </div>
          )}

          {question.type === 'pgk' && options.length > 0 && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Pilihan Jawaban &amp; Kunci Kompleks (Centang semua jawaban benar)
              </label>
              {options.map((opt, idx) => {
                const checked = correctPgk.includes(opt.id);
                return (
                  <div key={opt.id} className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setCorrectPgk((prev) =>
                          prev.includes(opt.id)
                            ? prev.filter((id) => id !== opt.id)
                            : [...prev, opt.id]
                        )
                      }
                      className="w-4 h-4 accent-emerald-700 cursor-pointer"
                    />
                    <span className="text-xs font-bold text-slate-700 w-5">{opt.id}.</span>
                    <input
                      type="text"
                      value={opt.text}
                      onChange={(e) => updateOptionText(idx, e.target.value)}
                      className="flex-1 px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                      required
                    />
                  </div>
                );
              })}
            </div>
          )}

          {question.type === 'pgk_kategori' && statements.length > 0 && (
            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-slate-700">
                Pernyataan &amp; Kunci Benar/Salah
              </label>
              {statements.map((stmt, idx) => (
                <div
                  key={stmt.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">Pernyataan {idx + 1}</span>
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1 text-xs cursor-pointer">
                        <input
                          type="radio"
                          name={`statement-${stmt.id}`}
                          checked={stmt.correctAnswer === true}
                          onChange={() => updateStatementCorrect(idx, true)}
                        />
                        <span className="text-emerald-700 font-bold">Benar</span>
                      </label>
                      <label className="flex items-center gap-1 text-xs cursor-pointer">
                        <input
                          type="radio"
                          name={`statement-${stmt.id}`}
                          checked={stmt.correctAnswer === false}
                          onChange={() => updateStatementCorrect(idx, false)}
                        />
                        <span className="text-rose-700 font-bold">Salah</span>
                      </label>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={stmt.text}
                    onChange={(e) => updateStatementText(idx, e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                    required
                  />
                </div>
              ))}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Pembahasan Soal
            </label>
            <textarea
              rows={3}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm leading-relaxed focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              required
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs sm:text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>Simpan Perubahan</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

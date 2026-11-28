import { useState } from 'react';
import { Check, Code2, Copy, FileSpreadsheet, Layers, X } from 'lucide-react';
import { GAS_SCRIPT_CODE } from '../constants';

interface GasGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GasGuideModal({ isOpen, onClose }: GasGuideModalProps) {
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<'arsitektur' | 'panduan'>('arsitektur');

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(GAS_SCRIPT_CODE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-xl border border-slate-200 max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Integrasi 1 Spreadsheet untuk Banyak Mapel
              </h3>
              <p className="text-xs text-slate-500">
                Arsitektur Google Apps Script untuk merekap nilai lintas mata pelajaran
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex border-b border-slate-200 pt-3 gap-5 text-xs font-bold shrink-0">
          <button
            type="button"
            onClick={() => setTab('arsitektur')}
            className={`pb-2.5 border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              tab === 'arsitektur'
                ? 'border-emerald-700 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Layers className="w-4 h-4" aria-hidden="true" />
            <span>Arsitektur Multi-Mapel</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('panduan')}
            className={`pb-2.5 border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              tab === 'panduan'
                ? 'border-emerald-700 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Code2 className="w-4 h-4" aria-hidden="true" />
            <span>Panduan Pasang &amp; Skrip Lengkap</span>
          </button>
        </div>

        <div className="overflow-y-auto py-4 space-y-4 text-xs sm:text-sm text-slate-700 pr-1 flex-1">
          {tab === 'arsitektur' ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-1.5">
                <h4 className="font-bold text-sm">
                  1 File Google Spreadsheet untuk Semua Mata Pelajaran
                </h4>
                <p className="text-xs leading-relaxed text-emerald-900">
                  Satu URL Web App Google Apps Script dapat menerima kiriman nilai dari berbagai
                  aplikasi ujian (PAI &amp; BP, Matematika, IPAS, Bahasa Indonesia, Pendidikan
                  Pancasila) dan otomatis membuat tab sheet terpisah per mata pelajaran.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <span className="font-bold text-slate-900 block">1. Aplikasi Web Ujian</span>
                  <p className="text-slate-600 leading-relaxed">
                    Setiap aplikasi mengirim field{' '}
                    <code className="font-mono text-emerald-700">mataPelajaran</code> beserta nilai
                    dan identitas siswa.
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <span className="font-bold text-slate-900 block">2. Google Apps Script</span>
                  <p className="text-slate-600 leading-relaxed">
                    Fungsi <code className="font-mono text-emerald-700">doPost</code> dan{' '}
                    <code className="font-mono text-emerald-700">doGet</code> memproses routing tab
                    sheet secara otomatis tanpa tumpang tindih.
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <span className="font-bold text-slate-900 block">3. Tab Sheet Terorganisir</span>
                  <p className="text-slate-600 leading-relaxed">
                    Guru dapat memfilter rekap nilai lintas mata pelajaran langsung dari Panel Guru
                    di aplikasi ini.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-700 leading-relaxed">
                <li>
                  Buka Google Spreadsheet baru, lalu klik menu{' '}
                  <strong>Ekstensi → Apps Script</strong>.
                </li>
                <li>Hapus kode bawaan dan tempel skrip lengkap di bawah ini, lalu simpan proyek.</li>
                <li>
                  Klik <strong>Terapkan (Deploy) → Deployment baru → Aplikasi Web</strong>.
                </li>
                <li>
                  Atur akses <em>Yang memiliki akses</em> menjadi{' '}
                  <strong>Siapa saja (Anyone)</strong>, lalu salin URL Web App yang dihasilkan ke
                  kolom pengaturan.
                </li>
              </ol>

              <div className="relative">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Skrip</span>
                    </>
                  )}
                </button>
                <pre className="p-4 rounded-xl bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-80 leading-relaxed">
                  {GAS_SCRIPT_CODE}
                </pre>
              </div>
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-200 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs sm:text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl cursor-pointer"
          >
            Tutup Panduan
          </button>
        </div>
      </div>
    </div>
  );
}

import { SCHOOL_CONFIG, STORAGE_KEYS } from '../constants';
import { ExamResult } from '../types';

function broadcastSync(type: string, payload?: Record<string, unknown>) {
  if (typeof window === 'undefined') return;
  try {
    if ('BroadcastChannel' in window) {
      const channel = new BroadcastChannel(STORAGE_KEYS.SYNC_CHANNEL);
      channel.postMessage({ type, ...payload });
      channel.close();
    }
  } catch {
    // ignore BroadcastChannel failures
  }
}

export function getGasUrl(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.GAS_URL);
    if (saved && saved.trim().startsWith('http')) {
      return saved.trim();
    }
  } catch {
    // ignore storage errors
  }
  return SCHOOL_CONFIG.GOOGLE_APPS_SCRIPT_URL;
}

export function setGasUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (trimmed) {
      localStorage.setItem(STORAGE_KEYS.GAS_URL, trimmed);
    } else {
      localStorage.removeItem(STORAGE_KEYS.GAS_URL);
    }
  } catch {
    // ignore storage errors
  }
}

export function getLocalResults(): ExamResult[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.RESULTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalResults(results: ExamResult[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.RESULTS, JSON.stringify(results));
  } catch {
    // ignore storage errors
  }
}

function normalizeRemoteRow(row: Record<string, unknown>, idx: number): ExamResult {
  const nilai = Number(row.Nilai ?? row.nilai ?? row.score ?? 0);
  const status =
    String(row.Status ?? row.status ?? '') ||
    (nilai >= SCHOOL_CONFIG.KKTP ? 'Lulus' : 'Belum Lulus');

  return {
    id: String(row.id ?? `gs-${idx}-${row.Timestamp ?? Date.now()}`),
    timestamp: String(row.Timestamp ?? row.timestamp ?? '-'),
    nama: String(row.Nama ?? row.nama ?? row.studentName ?? 'Tanpa Nama'),
    kelas: String(row.Kelas ?? row.kelas ?? SCHOOL_CONFIG.KELAS),
    noAbsen: String(row['Nomor Absen'] ?? row.noAbsen ?? row.absenNumber ?? '-'),
    tglLahir: String(row['Tanggal Lahir'] ?? row.tglLahir ?? row.birthDate ?? '-'),
    benar: Number(row.Benar ?? row.benar ?? row.correctCount ?? 0),
    salah: Number(row.Salah ?? row.salah ?? row.incorrectCount ?? 0),
    nilai,
    status,
    mataPelajaran: String(
      row['Mata Pelajaran'] ?? row.mataPelajaran ?? row._sheetSource ?? SCHOOL_CONFIG.MATA_PELAJARAN
    ),
    sekolah: String(row.Sekolah ?? row.sekolah ?? SCHOOL_CONFIG.SEKOLAH),
  };
}

export async function submitExamResult(
  result: ExamResult
): Promise<{ remoteSynced: boolean; message?: string }> {
  const updated = [result, ...getLocalResults().filter((r) => r.id !== result.id)];
  saveLocalResults(updated);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sd2_exam_submitted', { detail: result }));
  }
  broadcastSync('NEW_SUBMISSION', { studentName: result.nama });

  const gasUrl = getGasUrl();
  if (!gasUrl) {
    return { remoteSynced: false, message: 'URL Google Apps Script belum dikonfigurasi.' };
  }

  try {
    const payload = {
      timestamp: result.timestamp,
      studentName: result.nama,
      nama: result.nama,
      className: result.kelas,
      kelas: result.kelas,
      absenNumber: result.noAbsen,
      noAbsen: result.noAbsen,
      birthDate: result.tglLahir,
      tglLahir: result.tglLahir,
      correctCount: result.benar,
      benar: result.benar,
      incorrectCount: result.salah,
      salah: result.salah,
      score: result.nilai,
      nilai: result.nilai,
      status: result.status,
      mataPelajaran: result.mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN,
      sekolah: result.sekolah || SCHOOL_CONFIG.SEKOLAH,
    };

    await fetch(gasUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });

    return { remoteSynced: true };
  } catch (err) {
    console.warn('Gagal sinkronisasi hasil ke Google Spreadsheet:', err);
    return { remoteSynced: false, message: 'Tersimpan lokal, gagal menghubungi Google Spreadsheet.' };
  }
}

export async function fetchExamResults(): Promise<{
  results: ExamResult[];
  source: 'remote' | 'local';
}> {
  const local = getLocalResults();
  const gasUrl = getGasUrl();
  if (!gasUrl) {
    return { results: local, source: 'local' };
  }

  try {
    const url = `${gasUrl}${gasUrl.includes('?') ? '&' : '?'}mataPelajaran=ALL&t=${Date.now()}`;
    const res = await fetch(url, { method: 'GET' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();

    if (json && json.success && Array.isArray(json.data)) {
      const remoteNormalized = json.data
        .map((row: Record<string, unknown>, idx: number) => normalizeRemoteRow(row, idx))
        .map((remoteItem: ExamResult) => {
          const matchedLocal = local.find(
            (l) =>
              l.nama.trim().toLowerCase() === remoteItem.nama.trim().toLowerCase() &&
              (l.timestamp === remoteItem.timestamp || l.noAbsen === remoteItem.noAbsen)
          );
          return matchedLocal
            ? {
                ...remoteItem,
                ...matchedLocal,
                nilai: remoteItem.nilai,
                status: remoteItem.status,
              }
            : remoteItem;
        });

      const localOnly = local.filter(
        (l) =>
          !remoteNormalized.some(
            (r: ExamResult) =>
              r.nama.trim().toLowerCase() === l.nama.trim().toLowerCase() &&
              (r.timestamp === l.timestamp || r.noAbsen === l.noAbsen)
          )
      );

      return {
        results: [...localOnly, ...remoteNormalized],
        source: 'remote',
      };
    }
    throw new Error('Format respon tidak valid');
  } catch {
    return { results: local, source: 'local' };
  }
}

export async function deleteExamResult(
  timestamp: string,
  nama: string,
  mataPelajaran?: string
): Promise<void> {
  saveLocalResults(getLocalResults().filter((r) => r.timestamp !== timestamp || r.nama !== nama));
  broadcastSync('DATA_DELETED', { nama });

  const gasUrl = getGasUrl();
  if (!gasUrl) return;
  try {
    await fetch(gasUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'delete',
        timestamp,
        nama,
        studentName: nama,
        mataPelajaran: mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN,
      }),
    });
  } catch {
    // ignore remote delete error
  }
}

export async function clearExamResults(
  mataPelajaran?: string,
  allSheets = false
): Promise<{ message: string }> {
  const local = getLocalResults();
  saveLocalResults(
    allSheets || !mataPelajaran
      ? []
      : local.filter(
          (r) =>
            (r.mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN).toUpperCase() !==
            mataPelajaran.toUpperCase()
        )
  );
  broadcastSync('DATA_CLEARED');

  const gasUrl = getGasUrl();
  if (!gasUrl) {
    return { message: 'Data lokal berhasil dikosongkan.' };
  }
  try {
    await fetch(gasUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'clearAll',
        mataPelajaran: mataPelajaran || SCHOOL_CONFIG.MATA_PELAJARAN,
        allSheets,
      }),
    });
    return { message: 'Perintah hapus seluruh data telah dikirim ke Google Spreadsheet.' };
  } catch {
    return { message: 'Data lokal dikosongkan, namun sinkronisasi ke Spreadsheet gagal.' };
  }
}

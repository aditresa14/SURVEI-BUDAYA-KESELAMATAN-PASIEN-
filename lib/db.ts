import { getSupabaseClient, setAppSetting, getAppSetting, deleteAppSetting } from './supabase';
export { getSupabaseClient };
import bcrypt from 'bcryptjs';

export interface SurveyData {
  id: string;
  namaRs: string;
  unitKerja: string;
  jumlahResponden: number;
  tanggalInput: string;
  komentar?: string;
  dimensiScores: { [key: string]: any };
}

export interface HospitalAccount {
  id: string;
  username: string;
  kodeRs?: string;
  namaRs: string;
  alamatRs: string;
  password?: string;
  created_at?: string;
  provinsi?: string;
  kotaKab?: string;
  penanggungJawab?: string;
  jabatan?: string;
  noWhatsapp?: string;
  emailRs?: string;
  status: 'Pending' | 'Active' | 'Rejected' | 'Disabled' | 'Archived';
  account_status?: 'Aktif' | 'Nonaktif' | 'Arsip' | 'Pending' | 'Ditolak';
  last_login?: string;
  lastLogin?: string;
  approvalDate?: string;
  approvedBy?: string;
  rejectionReason?: string;
  updated_at?: string;
  kodePos?: string;
  noTelepon?: string;
  pengesahan_config?: PengesahanConfig;
}

export interface AccountAuditLog {
  id: string;
  hospital_id: string;
  hospital_name: string;
  action: 'approved' | 'rejected' | 'activated' | 'disabled' | 'archived' | 'restored' | 'deleted' | 'updated' | 'password_reset';
  action_label: string;
  performed_by: string;
  timestamp: string;
  reason?: string;
}

export interface EmailNotification {
  id: string;
  to_email: string;
  subject: string;
  body: string;
  type: 'admin_notification' | 'approval' | 'rejection' | 'password_reset' | 'notification';
  created_at?: string;
}

export interface SurveySubmission {
  id: string;
  created_at: string;
  rs_id: string;
  nama_rs: string;
  posisi_staf: string;
  unit_kerja: string;
  bagian_a: Record<string, string>;
  bagian_b: Record<string, string>;
  bagian_c: Record<string, string>;
  bagian_d: Record<string, string>;
  bagian_e: string; // Peringkat keselamatan (1-5)
  bagian_f: Record<string, string>;
  bagian_g: Record<string, string>;
  bagian_h: string; // Komentar
  skor_a: number; // Percent positive
  skor_b: number;
  skor_c: number;
  skor_d: number;
  skor_f: number;
  skor_keseluruhan: number;
}

// Helpers for data mapping
export const isSurveyResponse = (s: any): boolean => {
  if (!s || !s.id) return false;
  const idStr = String(s.id);
  if (
    idStr.startsWith('LINK_CONFIG_') || 
    idStr.startsWith('PENGESAHAN_') || 
    idStr.startsWith('MASTER_') || 
    idStr.startsWith('_MASTER_') ||
    idStr.startsWith('PWDRESET_') ||
    idStr.startsWith('APP_SETTING_') ||
    idStr.startsWith('CONFIG_')
  ) {
    return false;
  }
  const unit = s.unitKerja || s.unit_kerja || '';
  if (
    unit === 'PENGESAHAN_CONFIG' || 
    unit === 'PASSWORD_RESET' ||
    unit === 'BENCHMARK_AUDIT_LOGS' || 
    unit === 'BENCHMARK_REQUESTS' ||
    unit === 'APP_SETTING'
  ) {
    return false;
  }
  const nama = s.namaRs || s.nama_rs || '';
  if (
    nama === '_LINK_CONFIG_' || 
    nama === '_PENGESAHAN_CONFIG_' || 
    nama === '_MASTER_CONFIG_' ||
    nama === 'SYSTEM_BENCHMARK' ||
    nama === 'SYSTEM_BENCHMARK_INTERAKSI'
  ) {
    return false;
  }
  if ((idStr.startsWith('LINK_CONFIG_') || nama === '_LINK_CONFIG_') &&
      s.dimensiScores && typeof s.dimensiScores === 'object' && 'token' in (s.dimensiScores as any)) {
    return false;
  }
  // Exclude password reset or non-survey token payloads that lack survey answers
  if (s.dimensiScores && typeof s.dimensiScores === 'object') {
    const ds = s.dimensiScores as any;
    if (('accountId' in ds || 'token' in ds || 'email' in ds) && !ds._rawAnswers && !ds.d1) {
      return false;
    }
  }
  return true;
};

export const mapToSurveyData = (item: any): SurveyData => {
  const dimensiScores = typeof item.dimensi_scores === 'string' 
    ? JSON.parse(item.dimensi_scores) 
    : (item.dimensi_scores || item.dimensiScores || {});
  
  const raw = dimensiScores?._rawAnswers;
  const commentText = item.komentar || item.bagian_h || item.bagianH || raw?.komentar || dimensiScores?.komentar || '';

  return {
    id: item.id,
    namaRs: item.nama_rs || item.namaRs || '',
    unitKerja: item.unit_kerja || item.unitKerja || '',
    jumlahResponden: item.jumlah_responden !== undefined ? item.jumlah_responden : (item.jumlahResponden !== undefined ? item.jumlahResponden : 0),
    tanggalInput: item.tanggal_input || item.tanggalInput || '',
    komentar: commentText,
    dimensiScores
  };
};

export const mapToHospitalAccount = (item: any): HospitalAccount => {
  let alamat = item.alamat_rs || item.alamatRs || '';
  let kodePos = item.kode_pos || '';
  let noTelepon = item.no_telepon || '';

  if (alamat && alamat.includes('||KP:')) {
    const parts = alamat.split('||KP:');
    alamat = parts[0].trim();
    if (parts[1]) {
      const kpAndTel = parts[1].split('||TEL:');
      kodePos = kpAndTel[0].trim();
      if (kpAndTel[1]) {
        noTelepon = kpAndTel[1].trim();
      }
    }
  }

  const rawStatus = item.status || 'Active';
  const lastLoginVal = item.last_login || item.lastLogin || null;

  let computedAccountStatus: 'Aktif' | 'Nonaktif' | 'Arsip' | 'Pending' | 'Ditolak' = 'Aktif';
  if (rawStatus === 'Disabled') computedAccountStatus = 'Nonaktif';
  else if (rawStatus === 'Archived') computedAccountStatus = 'Arsip';
  else if (rawStatus === 'Pending') computedAccountStatus = 'Pending';
  else if (rawStatus === 'Rejected') computedAccountStatus = 'Ditolak';

  return {
    id: item.id,
    username: item.username || '',
    kodeRs: item.kode_rs || item.kodeRs || '',
    namaRs: item.nama_rs || item.namaRs || '',
    alamatRs: alamat,
    password: item.password || '',
    created_at: item.created_at,
    provinsi: item.provinsi || '',
    kotaKab: item.kota_kab || '',
    penanggungJawab: item.penanggung_jawab || '',
    jabatan: item.jabatan || '',
    noWhatsapp: item.no_whatsapp || '',
    emailRs: (item.email_rs || item.emailRs || item.email || item.email_kontak || '').trim(),
    status: (rawStatus as any),
    account_status: item.account_status || computedAccountStatus,
    last_login: lastLoginVal,
    lastLogin: lastLoginVal,
    approvalDate: item.approval_date,
    approvedBy: item.approved_by,
    rejectionReason: item.rejection_reason,
    updated_at: item.updated_at,
    kodePos: kodePos || item.kode_pos || '',
    noTelepon: noTelepon || item.no_telepon || '',
    pengesahan_config: typeof item.pengesahan_config === 'string'
      ? (() => { try { return JSON.parse(item.pengesahan_config); } catch { return undefined; } })()
      : (item.pengesahan_config || item.pengesahanConfig || undefined)
  };
};

// Check if an item is negative
export function isNegativeItem(groupId: string, itemId: string): boolean {
  if (groupId === 'bagian_a' && ['a3', 'a5', 'a6', 'a7', 'a9', 'a11', 'a13', 'a14'].includes(itemId)) return true;
  if (groupId === 'bagian_b' && itemId === 'b2') return true;
  if (groupId === 'bagian_c' && itemId === 'c7') return true;
  if (groupId === 'bagian_f' && ['f3', 'f4', 'f5'].includes(itemId)) return true;
  return false;
}

export function normalizeHospitalKey(name?: string): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .replace(/[.,\-_/\\()]/g, ' ')
    .replace(/\b(uobk|rsud|rsup|rsia|rsu|rs|rumah\s*sakit|hospital)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Calculate percent positive score for a single group of answers
export function calculateGroupPositiveScore(groupId: string, answers: Record<string, string>): number {
  let positiveCount = 0;
  let validCount = 0;

  Object.entries(answers).forEach(([key, val]) => {
    if (!key.startsWith(groupId.split('_')[1])) return; 
    if (val === '9') return; 

    validCount++;
    const isNeg = isNegativeItem(groupId, key);
    if (isNeg) {
      if (val === '1' || val === '2') {
        positiveCount++;
      }
    } else {
      if (val === '4' || val === '5') {
        positiveCount++;
      }
    }
  });

  return validCount > 0 ? Math.round((positiveCount / validCount) * 100) : 0;
}

// Calculate the overall percent positive score
export function calculateOverallScore(submission: Partial<SurveySubmission>): number {
  const scores = [
    calculateGroupPositiveScore('bagian_a', submission.bagian_a || {}),
    calculateGroupPositiveScore('bagian_b', submission.bagian_b || {}),
    calculateGroupPositiveScore('bagian_c', submission.bagian_c || {}),
    calculateGroupPositiveScore('bagian_d', submission.bagian_d || {}),
    calculateGroupPositiveScore('bagian_f', submission.bagian_f || {})
  ];

  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

// Comprehensive multi-attribute hospital matcher (handles spaces, hyphens, case insensitivity, IDs, and usernames)
export function isHospitalMatch(
  survey: any,
  targetUsername?: string,
  targetId?: string,
  targetName?: string,
  targetKode?: string
): boolean {
  if (!survey) return false;

  const normalize = (str?: any) => 
    (str === undefined || str === null ? '' : String(str)).toLowerCase().replace(/[^a-z0-9]/g, '').trim();

  const normTargetUsername = normalize(targetUsername);
  const normTargetId = normalize(targetId);
  const normTargetName = normalize(targetName);
  const normTargetKode = normalize(targetKode);

  const ds = survey.dimensiScores || survey.dimensi_scores || {};
  const sUser = normalize(ds.username || ds.userName);
  const sHospId = normalize(ds.hospital_id || ds.hospitalId || survey.hospital_id);
  const sUserId = normalize(ds.user_id || ds.userId || survey.user_id);
  const sCreatedBy = normalize(ds.created_by || ds.createdBy || survey.created_by);
  const sHospName = normalize(ds.hospital_name || ds.hospitalName || ds.rsName || ds.namaRs);
  const sName = normalize(survey.namaRs || survey.nama_rs);
  const sUnit = normalize(survey.unitKerja || survey.unit_kerja);
  const sId = normalize(survey.id);

  // 1. Direct ID match
  if (normTargetId && (sHospId === normTargetId || sUserId === normTargetId || sId === normTargetId || sUser === normTargetId)) {
    return true;
  }

  // 2. Direct Username match
  if (normTargetUsername && (
    sUser === normTargetUsername || 
    sUserId === normTargetUsername || 
    sCreatedBy === normTargetUsername || 
    sName === normTargetUsername || 
    sUnit === normTargetUsername
  )) {
    return true;
  }

  // 3. Direct Kode RS match
  if (normTargetKode && (sUser === normTargetKode || sHospId === normTargetKode || sName === normTargetKode)) {
    return true;
  }

  // Smart conflict guard: if BOTH the survey and target have explicit canonical account IDs
  // (e.g. "rs-<timestamp>" or UUID) and they belong to different registered hospitals, do NOT
  // allow fuzzy/substring name matching to bleed across similarly-named hospitals (e.g. "RS Sehat" vs "RS Sehat Abadi").
  // Legacy surveys without a canonical hospital_id remain 100% unaffected and still match by name below.
  const isCanonicalAccountId = (val: string): boolean =>
    Boolean(val) && ((val.startsWith('rs') && /\d{8,}/.test(val)) || /^[0-9a-f]{32}$/.test(val));
  if (
    isCanonicalAccountId(sHospId) &&
    isCanonicalAccountId(normTargetId) &&
    sHospId !== normTargetId
  ) {
    return false;
  }

  // 4. Normalized Hospital Name match (handles "RSUD AL MULK", "RSUD AL-MULK", "RSUD AL-MULK PALEMBANG")
  if (normTargetName) {
    if (sName === normTargetName || sHospName === normTargetName || sUser === normTargetName) {
      return true;
    }
    // Substring match for hospitals with slightly different naming conventions (minimum 4 characters)
    if (normTargetName.length >= 4 && sName.length >= 4) {
      if (sName.includes(normTargetName) || normTargetName.includes(sName)) {
        return true;
      }
    }
    if (normTargetName.length >= 4 && sHospName.length >= 4) {
      if (sHospName.includes(normTargetName) || normTargetName.includes(sHospName)) {
        return true;
      }
    }

    // Smart core hospital comparison stripping common Indonesian hospital prefixes (e.g. 'rsud', 'rsia', 'rs')
    const stripPrefix = (name: string) => name.replace(/^(uobk|blud|uptd|upt|rumahsakitumumdaerah|rumahsakitumum|rumahsakit|rsud|rsup|rsia|rsu|rs)+/, '');
    const coreTarget = stripPrefix(normTargetName);
    const coreName = stripPrefix(sName);
    const coreHospName = stripPrefix(sHospName);

    if (coreTarget.length >= 3) {
      if (coreName.length >= 3 && (coreName.includes(coreTarget) || coreTarget.includes(coreName))) {
        return true;
      }
      if (coreHospName.length >= 3 && (coreHospName.includes(coreTarget) || coreTarget.includes(coreHospName))) {
        return true;
      }
    }
  }

  // 5. Cross-match username with survey hospital name
  if (normTargetUsername && normTargetUsername.length >= 3) {
    if (sName.includes(normTargetUsername) || normTargetUsername.includes(sName)) {
      return true;
    }
    const stripPrefix = (name: string) => name.replace(/^(uobk|blud|uptd|upt|rumahsakitumumdaerah|rumahsakitumum|rumahsakit|rsud|rsup|rsia|rsu|rs)+/, '');
    const coreUsername = stripPrefix(normTargetUsername);
    const coreName = stripPrefix(sName);
    const coreHospName = stripPrefix(sHospName);
    if (coreUsername.length >= 3) {
      if (coreName.length >= 3 && (coreName.includes(coreUsername) || coreUsername.includes(coreName))) {
        return true;
      }
      if (coreHospName.length >= 3 && (coreHospName.includes(coreUsername) || coreUsername.includes(coreHospName))) {
        return true;
      }
    }
  }

  return false;
}

// In-memory cache & Promise deduplication for surveys
const surveysCache = new Map<string, { data: SurveyData[]; expiry: number }>();
const inFlightSurveys = new Map<string, Promise<SurveyData[]>>();
const SURVEYS_CACHE_TTL = 30 * 1000; // 30 seconds cache to balance snappy UI & fresh data

// Persistent browser IndexedDB snapshot for instant 0ms initial load (Stale-While-Revalidate)
let staleSurveysFallback: SurveyData[] | null = null;
let staleAccountsFallback: HospitalAccount[] | null = null;

const IDB_NAME = 'ahrq_fast_cache_v1';
const IDB_STORE = 'snapshots';

function openFastCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readIdbSnapshot<T>(key: string): Promise<T | null> {
  const db = await openFastCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeIdbSnapshot<T>(key: string, value: T): Promise<void> {
  const db = await openFastCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(value, key);
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

// Hydrate stale fallback from IndexedDB immediately when module loads in browser
if (typeof window !== 'undefined') {
  readIdbSnapshot<SurveyData[]>('surveys_all').then((data) => {
    if (data && Array.isArray(data) && data.length > 0 && !staleSurveysFallback) {
      staleSurveysFallback = data;
    }
  });
  readIdbSnapshot<HospitalAccount[]>('hospital_accounts').then((data) => {
    if (data && Array.isArray(data) && data.length > 0 && !staleAccountsFallback) {
      staleAccountsFallback = data;
    }
  });
}

// Synchronous cache reader for instant 0ms first-render in useSWR (fallbackData)
export function getCachedSurveysSync(hospitalId?: string): SurveyData[] | undefined {
  const isSpecificHospital = Boolean(hospitalId && hospitalId !== 'admin' && hospitalId !== '__all__');
  const cacheKey = (hospitalId || '__all__').toLowerCase().trim();

  const direct = surveysCache.get(cacheKey);
  if (direct && direct.data.length > 0) return direct.data;

  const allSource = surveysCache.get('__all__')?.data || staleSurveysFallback;
  if (!allSource || allSource.length === 0) return undefined;

  if (!isSpecificHospital) return allSource;

  const accounts = cachedHospitalAccounts?.data || staleAccountsFallback || [];
  const acc = accounts.find((a: any) =>
    a.id === hospitalId ||
    a.username?.toLowerCase() === hospitalId?.toLowerCase() ||
    (a.namaRs && a.namaRs.toLowerCase() === hospitalId?.toLowerCase())
  );
  const uuid = acc?.id || hospitalId;
  const username = acc?.username || hospitalId;
  const hospitalNameResolved = acc?.namaRs || hospitalId;
  return allSource.filter((s: any) => isHospitalMatch(s, username, uuid, hospitalNameResolved, acc?.kodeRs));
}

export function getCachedAccountsSync(): HospitalAccount[] | undefined {
  if (cachedHospitalAccounts?.data && cachedHospitalAccounts.data.length > 0) {
    return cachedHospitalAccounts.data;
  }
  return staleAccountsFallback || undefined;
}

export function invalidateSurveysCache(hospitalId?: string) {
  if (hospitalId) {
    surveysCache.delete(hospitalId.toLowerCase());
    surveysCache.delete('admin');
    surveysCache.delete('__all__');
    inFlightSurveys.delete('__all__');
    inFlightSurveys.delete(hospitalId.toLowerCase());
  } else {
    surveysCache.clear();
    inFlightSurveys.clear();
  }
}

// In-memory cache & Promise deduplication for hospital accounts
let cachedHospitalAccounts: { data: HospitalAccount[]; expiry: number } | null = null;
let inFlightHospitalAccounts: Promise<HospitalAccount[]> | null = null;
const ACCOUNTS_CACHE_TTL = 10 * 1000; // 10 seconds cache for fresh account list

export function invalidateHospitalAccountsCache() {
  cachedHospitalAccounts = null;
  inFlightHospitalAccounts = null;
}

// 1. Fetch all surveys (strictly from Supabase, optimized with single-wave parallel pagination and instant cache)
export async function getSurveys(
  hospitalId?: string,
  accountHint?: { id?: string; username?: string; namaRs?: string; kodeRs?: string } | null
): Promise<SurveyData[]> {
  const isSpecificHospital = Boolean(hospitalId && hospitalId !== 'admin' && hospitalId !== '__all__');
  const cacheKey = (hospitalId || '__all__').toLowerCase().trim();

  const filterForHospital = async (allSurveys: SurveyData[]): Promise<SurveyData[]> => {
    const accounts = await getHospitalAccounts().catch(() => []);
    const targetLower = (hospitalId || '').toLowerCase().trim();
    const acc = accounts?.find((a: any) =>
      a.id === hospitalId ||
      a.id?.toLowerCase() === targetLower ||
      a.username?.toLowerCase() === targetLower ||
      (a.namaRs && a.namaRs.toLowerCase().trim() === targetLower) ||
      (accountHint?.id && a.id === accountHint.id) ||
      (accountHint?.username && a.username?.toLowerCase() === accountHint.username.toLowerCase()) ||
      (accountHint?.namaRs && a.namaRs?.toLowerCase().trim() === accountHint.namaRs.toLowerCase().trim())
    );
    const uuid = acc?.id || accountHint?.id || hospitalId;
    const username = acc?.username || accountHint?.username || hospitalId;
    const hospitalNameResolved = acc?.namaRs || accountHint?.namaRs || hospitalId;
    const kodeRsResolved = acc?.kodeRs || accountHint?.kodeRs;
    const filtered = allSurveys.filter((s: any) =>
      isHospitalMatch(s, username, uuid, hospitalNameResolved, kodeRsResolved)
    );
    if (filtered.length > 0) {
      surveysCache.set(cacheKey, { data: filtered, expiry: Date.now() + SURVEYS_CACHE_TTL });
    }
    return filtered;
  };

  // 1. Check in-memory cache (skip empty cached entries for specific hospitals so retries always work)
  const cached = surveysCache.get(cacheKey);
  if (cached && cached.expiry > Date.now() && (!isSpecificHospital || cached.data.length > 0)) {
    return cached.data;
  }

  // 2. Check if __all__ is already cached - if so, RS queries can filter directly from it in 0ms!
  const allCached = surveysCache.get('__all__');
  if (allCached && allCached.expiry > Date.now() && allCached.data.length > 0) {
    if (!isSpecificHospital) {
      return allCached.data;
    }
    return filterForHospital(allCached.data);
  }

  // 3. Promise deduplication on '__all__': fetch all pages in a SINGLE PARALLEL WAVE (~1.2s instead of ~3.2s)!
  let pendingAll = inFlightSurveys.get('__all__');
  if (!pendingAll) {
    pendingAll = (async (): Promise<SurveyData[]> => {
      const supabase = getSupabaseClient();
      if (!supabase) return staleSurveysFallback || [];

      try {
        const limit = 1000;
        const INITIAL_WAVE_PAGES = 5; // Covers up to 5,000 rows in 1 single network round-trip!

        const buildPageQuery = (pageIndex: number, withCount = false) =>
          supabase
            .from('ahrq_surveys')
            .select(
              'id, nama_rs, unit_kerja, jumlah_responden, tanggal_input, dimensi_scores, created_at',
              withCount ? { count: 'exact' } : undefined
            )
            .order('created_at', { ascending: false, nullsFirst: false })
            .order('id', { ascending: false })
            .range(pageIndex * limit, (pageIndex + 1) * limit - 1);

        // Fire pages 0..4 simultaneously in a single wave!
        const initialPromises = [];
        for (let p = 0; p < INITIAL_WAVE_PAGES; p++) {
          initialPromises.push(buildPageQuery(p, p === 0));
        }

        const initialResults = await Promise.all(initialPromises);
        const firstRes = initialResults[0];

        if (firstRes.error && !firstRes.data) {
          console.warn("Supabase ahrq_surveys query failed:", firstRes.error.message || firstRes.error);
          return staleSurveysFallback || [];
        }

        const reportedCount = typeof firstRes.count === 'number' && firstRes.count > 0 ? firstRes.count : 0;
        const expectedPagesFromCount = reportedCount > 0 ? Math.ceil(reportedCount / limit) : 0;

        // Collect ALL non-empty pages from the initial wave (even if PostgREST/CORS returned count = null!)
        let allData: any[] = [];
        let lastInitialPageLen = 0;

        for (let p = 0; p < INITIAL_WAVE_PAGES; p++) {
          let res = initialResults[p];
          if ((res.error || !res.data) && (expectedPagesFromCount === 0 || p < expectedPagesFromCount)) {
            console.warn(`Retry fetching ahrq_surveys page ${p} due to:`, res.error?.message);
            res = await buildPageQuery(p, false);
          }
          if (res.data && res.data.length > 0) {
            allData = allData.concat(res.data);
            if (p === INITIAL_WAVE_PAGES - 1) {
              lastInitialPageLen = res.data.length;
            }
          }
        }

        // If database grows beyond 5,000 rows (either reported by count OR page 4 was full), fetch remaining waves!
        if (expectedPagesFromCount > INITIAL_WAVE_PAGES) {
          const extraPromises = [];
          for (let p = INITIAL_WAVE_PAGES; p < expectedPagesFromCount; p++) {
            extraPromises.push(buildPageQuery(p, false));
          }
          const extraResults = await Promise.all(extraPromises);
          for (let i = 0; i < extraResults.length; i++) {
            const p = INITIAL_WAVE_PAGES + i;
            let res = extraResults[i];
            if (res.error || !res.data) {
              res = await buildPageQuery(p, false);
            }
            if (res.data && res.data.length > 0) {
              allData = allData.concat(res.data);
            }
          }
        } else if (expectedPagesFromCount === 0 && lastInitialPageLen >= limit) {
          // Unknown total count (e.g. CORS stripped Content-Range) and page 4 was full: keep paging sequentially up to 20 pages
          for (let p = INITIAL_WAVE_PAGES; p < 20; p++) {
            const res = await buildPageQuery(p, false);
            if (!res.data || res.data.length === 0) break;
            allData = allData.concat(res.data);
            if (res.data.length < limit) break;
          }
        }

        // Deduplicate rows deterministically by ID to guarantee 0 dropped records & 0 ghost duplicates
        const uniqueMap = new Map<string, any>();
        for (const row of allData) {
          if (row && row.id && !uniqueMap.has(row.id)) {
            uniqueMap.set(row.id, row);
          }
        }

        const allSurveys = Array.from(uniqueMap.values()).map(mapToSurveyData);
        staleSurveysFallback = allSurveys;
        surveysCache.set('__all__', { data: allSurveys, expiry: Date.now() + SURVEYS_CACHE_TTL });
        writeIdbSnapshot('surveys_all', allSurveys);
        return allSurveys;
      } catch (e: any) {
        console.error("Supabase ahrq_surveys exception:", e);
        return staleSurveysFallback || [];
      }
    })();
    inFlightSurveys.set('__all__', pendingAll);
  }

  try {
    const allSurveys = await pendingAll;
    if (!isSpecificHospital) {
      return allSurveys;
    }
    return filterForHospital(allSurveys);
  } finally {
    inFlightSurveys.delete('__all__');
  }
}

export function convertIndoDateToISO(indoDate: string): string {
  if (!indoDate) return new Date().toISOString().split('T')[0];
  if (indoDate.includes('-')) return indoDate; // already YYYY-MM-DD
  
  const monthsIndo: Record<string, string> = {
    'januari': '01', 'februari': '02', 'maret': '03', 'april': '04', 'mei': '05', 'juni': '06',
    'juli': '07', 'agustus': '08', 'september': '09', 'oktober': '10', 'november': '11', 'desember': '12'
  };
  
  const parts = indoDate.trim().toLowerCase().split(/\s+/);
  if (parts.length >= 3) {
    const day = parts[0].padStart(2, '0');
    const monthName = parts[1];
    const year = parts[2];
    const month = monthsIndo[monthName] || '01';
    return `${year}-${month}-${day}`;
  }
  return indoDate;
}

// 2. Save a survey to Supabase directly (no localStorage)
export async function saveSurvey(
  survey: SurveyData,
  hospitalId?: string,
  userId?: string,
  createdBy?: string,
  hospitalName?: string
): Promise<SurveyData> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const dbRow: any = {
        id: survey.id,
        nama_rs: survey.namaRs,
        unit_kerja: survey.unitKerja,
        jumlah_responden: survey.jumlahResponden,
        tanggal_input: convertIndoDateToISO(survey.tanggalInput),
        dimensi_scores: {
          ...survey.dimensiScores,
          hospital_id: hospitalId || survey.dimensiScores?.hospital_id,
          user_id: userId || survey.dimensiScores?.user_id || survey.dimensiScores?.username,
          created_by: createdBy || survey.dimensiScores?.created_by || survey.dimensiScores?.username,
          hospital_name: hospitalName || survey.dimensiScores?.hospital_name || survey.namaRs
        },
        hospital_id: hospitalId || survey.dimensiScores?.hospital_id,
        user_id: userId || survey.dimensiScores?.user_id || survey.dimensiScores?.username,
        created_by: createdBy || survey.dimensiScores?.created_by || survey.dimensiScores?.username,
        hospital_name: hospitalName || survey.dimensiScores?.hospital_name || survey.namaRs
      };

      let attempts = 0;
      const maxAttempts = 3;
      const insertRow = { ...dbRow };

      while (attempts < maxAttempts) {
        attempts++;
        try {
          const { data, error } = await supabase
            .from('ahrq_surveys')
            .insert([insertRow])
            .select();

          if (!error && data && data.length > 0) {
            invalidateSurveysCache();
            triggerGdriveRealtimeSync();
            return mapToSurveyData(data[0]);
          }
          if (error) {
            throw error;
          }
        } catch (error: any) {
          const isColError = error.code === '42703' || 
                             error.code === 'PGRST204' ||
                             error.message?.includes('column') || 
                             error.message?.includes('does not exist') ||
                             error.message?.includes('schema cache');
          
          if (isColError && attempts < maxAttempts) {
            // Attempt to remove any top-level keys that might cause schema issues if added dynamically later
            delete insertRow.hospital_id;
            delete insertRow.user_id;
            delete insertRow.created_by;
            delete insertRow.hospital_name;
            continue;
          }
          console.warn(`saveSurvey attempt ${attempts} failed:`, error);
          throw new Error(`Gagal menyimpan survei ke database Supabase: ${error.message}`);
        }
      }
    } catch (e: any) {
      console.error("Supabase insert ahrq_surveys exception:", e);
      throw new Error(e.message || "Gagal menyimpan survei ke database Supabase.");
    }
  }

  throw new Error("Koneksi Supabase belum terkonfigurasi.");
}

export async function deleteSurvey(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      // 1. Delete from ahrq_surveys
      const { error } = await supabase
        .from('ahrq_surveys')
        .delete()
        .eq('id', id);

      if (error) {
        throw new Error(`Gagal menghapus survei dari database Supabase: ${error.message}`);
      }

      // Invalidate surveys cache
      invalidateSurveysCache();
      triggerGdriveRealtimeSync();

      // 2. Safely attempt to clean up any related survey_submissions (prevent orphan data)
      try {
        await supabase
          .from('survey_submissions')
          .delete()
          .eq('id', id);
        
        const cleanId = id.replace('srv_', '');
        await supabase
          .from('survey_submissions')
          .delete()
          .eq('id', cleanId);
          
        await supabase
          .from('survey_submissions')
          .delete()
          .eq('id', `sub-${cleanId}`);
      } catch (subErr) {
        console.warn("Latar belakang cleanup survey_submissions diabaikan atau berhasil:", subErr);
      }
    } catch (e: any) {
      console.error("Supabase delete ahrq_surveys exception:", e);
      throw new Error(e.message || "Gagal menghapus survei dari database Supabase.");
    }
  } else {
    throw new Error("Koneksi Supabase belum terkonfigurasi.");
  }
}

// 3. Fetch hospital accounts (strictly from Supabase, optimized with in-memory caching)
export async function getHospitalAccounts(): Promise<HospitalAccount[]> {
  if (cachedHospitalAccounts && cachedHospitalAccounts.expiry > Date.now()) {
    return cachedHospitalAccounts.data;
  }
  if (inFlightHospitalAccounts) {
    return inFlightHospitalAccounts;
  }

  const fetchPromise = (async (): Promise<HospitalAccount[]> => {
    const supabase = getSupabaseClient();
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('hospital_accounts')
          .select('*');

        if (!error && data) {
          const mapped = data.map(mapToHospitalAccount);
          staleAccountsFallback = mapped;
          cachedHospitalAccounts = { data: mapped, expiry: Date.now() + ACCOUNTS_CACHE_TTL };
          writeIdbSnapshot('hospital_accounts', mapped);
          return mapped;
        }
        if (error && error.code !== 'PGRST125' && error.code !== '42P01') {
          console.warn("Supabase hospital_accounts query failed:", error);
        }
      } catch (e) {
        console.error("Supabase hospital_accounts exception:", e);
      }
    }
    return staleAccountsFallback || [];
  })();

  inFlightHospitalAccounts = fetchPromise;
  try {
    return await fetchPromise;
  } finally {
    inFlightHospitalAccounts = null;
  }
}

// 4. Create hospital account in Supabase (no localStorage)
export async function sendSystemEmail(to: string, subject: string, body: string, type: 'admin_notification' | 'approval' | 'rejection' | 'password_reset' | 'notification'): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const emailRow = {
        id: `email-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        to_email: to,
        subject,
        body,
        type,
        created_at: new Date().toISOString()
      };
      await supabase.from('email_notifications').insert([emailRow]);
      
      // Also, attempt to call standard API route
      try {
        const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
        await fetch(`${baseUrl}/api/send-email`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-ahrq-mail-client': 'system'
          },
          body: JSON.stringify({ to, subject, body })
        });
      } catch (e) {
        console.warn("Real-email API request skipped or not configured:", e);
      }
    } catch (e) {
      console.error("Gagal mencatat email notifikasi di database:", e);
    }
  }
}

export async function getEmailNotifications(): Promise<EmailNotification[]> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('email_notifications')
        .select('id, to_email, subject, body, type, created_at')
        .order('created_at', { ascending: false })
        .limit(50);

      if (!error && data) {
        return data as EmailNotification[];
      }
    } catch (e) {
      console.error("Gagal mengambil email logs:", e);
    }
  }
  return [];
}

export async function updateLastLogin(idOrUsername: string): Promise<void> {
  const supabase = getSupabaseClient();
  const now = new Date().toISOString();
  if (supabase) {
    try {
      await supabase
        .from('hospital_accounts')
        .update({ last_login: now, updated_at: now })
        .or(`id.eq.${idOrUsername},username.ilike.${idOrUsername}`);
    } catch (e) {
      console.warn("Gagal memperbarui last_login:", e);
    }
  }
}

const LOCAL_ACCOUNT_AUDIT_LOGS_KEY = 'ahrq_account_audit_logs_v1';

export async function getAccountAuditLogs(): Promise<AccountAuditLog[]> {
  const supabase = getSupabaseClient();
  let logs: AccountAuditLog[] = [];

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('account_audit_logs')
        .select('id, hospital_id, hospital_name, action, action_label, performed_by, timestamp, reason')
        .order('timestamp', { ascending: false })
        .limit(100);

      if (!error && data) {
        logs = data as AccountAuditLog[];
      } else if (error && (error.code === '42P01' || error.message?.includes('does not exist'))) {
        const { data: configRow } = await supabase
          .from('ahrq_surveys')
          .select('dimensi_scores')
          .eq('id', 'MASTER_ACCOUNT_AUDIT_LOGS')
          .single();
        if (configRow && configRow.dimensi_scores && Array.isArray((configRow.dimensi_scores as any).logs)) {
          logs = (configRow.dimensi_scores as any).logs;
        }
      }
    } catch (e) {
      console.warn("Failed to fetch account audit logs from Supabase:", e);
    }
  }

  if (logs.length === 0 && typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(LOCAL_ACCOUNT_AUDIT_LOGS_KEY);
      if (stored) {
        logs = JSON.parse(stored);
      }
    } catch (err) {
      console.warn("Failed reading account_audit_logs from localStorage:", err);
    }
  }

  return logs;
}

export async function addAccountAuditLog(logData: Omit<AccountAuditLog, 'id' | 'timestamp'>): Promise<AccountAuditLog> {
  const newLog: AccountAuditLog = {
    ...logData,
    id: `acc-log-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString()
  };

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { error } = await supabase
        .from('account_audit_logs')
        .insert([newLog]);

      if (error && (error.code === '42P01' || error.message?.includes('does not exist'))) {
        const currentLogs = await getAccountAuditLogs();
        const updated = [newLog, ...currentLogs];
        await supabase.from('ahrq_surveys').upsert({
          id: 'MASTER_ACCOUNT_AUDIT_LOGS',
          nama_rs: '_MASTER_CONFIG_',
          unit_kerja: 'ACCOUNT_AUDIT_LOGS',
          jumlah_responden: updated.length,
          tanggal_input: new Date().toISOString(),
          dimensi_scores: { logs: updated }
        });
      }
    } catch (e) {
      console.warn("Error inserting account_audit_log to Supabase:", e);
    }
  }

  if (typeof window !== 'undefined') {
    try {
      const currentLogs = await getAccountAuditLogs();
      const updated = [newLog, ...currentLogs];
      localStorage.setItem(LOCAL_ACCOUNT_AUDIT_LOGS_KEY, JSON.stringify(updated));
    } catch (err) {
      console.warn("Error saving account_audit_log to localStorage:", err);
    }
  }

  return newLog;
}

export async function updateHospitalAccountStatus(
  id: string, 
  status: 'Active' | 'Rejected' | 'Disabled' | 'Archived' | 'Pending', 
  approvedBy: string, 
  rejectionReason?: string
): Promise<HospitalAccount> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Koneksi Supabase belum terkonfigurasi.");

  try {
    // 1. Fetch account first to get details for the notification email
    const { data: accounts, error: fetchErr } = await supabase
      .from('hospital_accounts')
      .select('*')
      .eq('id', id);

    if (fetchErr || !accounts || accounts.length === 0) {
      throw new Error("Akun Rumah Sakit tidak ditemukan.");
    }

    const originalAccount = mapToHospitalAccount(accounts[0]);

    const updateData: any = {
      status,
      approved_by: approvedBy,
      approval_date: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    if (status === 'Rejected' && rejectionReason) {
      updateData.rejection_reason = rejectionReason;
    }

    const { data, error } = await supabase
      .from('hospital_accounts')
      .update(updateData)
      .eq('id', id)
      .select();

    if (error) {
      throw new Error(`Gagal memperbarui status akun di Supabase: ${error.message}`);
    }

    const updatedAccount = data && data.length > 0 
      ? mapToHospitalAccount(data[0])
      : { ...originalAccount, ...updateData };

    invalidateHospitalAccountsCache();

    // Record audit log for status updates
    let actionType: AccountAuditLog['action'] = 'approved';
    let actionLabel = 'Akun Disetujui';
    if (status === 'Active') {
      actionType = 'approved';
      actionLabel = 'Akun Disetujui';
    } else if (status === 'Rejected') {
      actionType = 'rejected';
      actionLabel = 'Akun Ditolak';
    } else if (status === 'Disabled') {
      actionType = 'disabled';
      actionLabel = 'Akun Dinonaktifkan';
    } else if (status === 'Archived') {
      actionType = 'archived';
      actionLabel = 'Akun Diarsipkan (Soft Delete)';
    }

    await addAccountAuditLog({
      hospital_id: id,
      hospital_name: originalAccount.namaRs,
      action: actionType,
      action_label: actionLabel,
      performed_by: approvedBy,
      reason: rejectionReason || `Status akun diubah menjadi ${status}`
    });

    // 2. Send Email Notification automatically to the hospital
    if (status === 'Active') {
      const hospitalEmailSubject = `✅ Selamat! Akun Budaya Keselamatan Pasien Anda Telah Disetujui`;
      const hospitalEmailBody = `
Yth. Pimpinan / Penanggung Jawab ${originalAccount.namaRs},

Selamat, akun sistem budaya keselamatan pasien (AHRQ SOPS 2.0) Anda telah disetujui oleh Administrator Pusat.

Detail Akun Anda:
- Nama Rumah Sakit: ${originalAccount.namaRs}
- Username: ${originalAccount.username}

Silakan masuk ke Portal Rumah Sakit menggunakan tautan aplikasi dan login dengan username dan password yang telah Anda daftarkan sebelumnya.

Terima kasih atas partisipasi aktif Anda dalam mengukur dan meningkatkan budaya keselamatan pasien.

Salam Hangat,
Sistem Manajemen AHRQ SOPS 2.0
      `;
      await sendSystemEmail(originalAccount.emailRs || 'rs-user@example.com', hospitalEmailSubject, hospitalEmailBody.trim(), 'approval');
    } else if (status === 'Rejected') {
      const hospitalEmailSubject = `❌ Permohonan Akun Budaya Keselamatan Pasien Belum Disetujui`;
      const hospitalEmailBody = `
Yth. Pimpinan / Penanggung Jawab ${originalAccount.namaRs},

Mohon maaf, permohonan pendaftaran akun sistem budaya keselamatan pasien (AHRQ SOPS 2.0) Anda belum dapat disetujui oleh Administrator Pusat.

Alasan Penolakan:
"${rejectionReason || 'Data kurang lengkap atau tidak valid.'}"

Silakan lakukan pendaftaran ulang dengan menyertakan data yang benar dan lengkap, atau hubungi Administrator Utama melalui email yanmedrsudalmulk@gmail.com.

Terima kasih atas pengertian Anda.

Salam Hangat,
Sistem Manajemen AHRQ SOPS 2.0
      `;
      await sendSystemEmail(originalAccount.emailRs || 'rs-user@example.com', hospitalEmailSubject, hospitalEmailBody.trim(), 'rejection');
    }

    return updatedAccount;
  } catch (e: any) {
    console.error("Supabase update status exception:", e);
    throw new Error(e.message || "Gagal memperbarui status akun.");
  }
}

export async function disableHospitalAccount(id: string, performedBy: string, reason?: string): Promise<HospitalAccount> {
  const updated = await updateHospitalAccountStatus(id, 'Disabled', performedBy, reason);
  const emailSubject = `🔒 Pemberitahuan: Akun Rumah Sakit Anda Telah Dinonaktifkan`;
  const emailBody = `
Yth. Pimpinan / Penanggung Jawab ${updated.namaRs},

Akun sistem budaya keselamatan pasien (AHRQ SOPS 2.0) Anda telah dinonaktifkan oleh Administrator Utama (${performedBy}).

Catatan/Alasan: "${reason || 'Penonaktifan oleh Administrator Utama'}"

Seluruh akses login portal rumah sakit Anda telah dihentikan sementara. Silakan hubungi Administrator Utama (yanmedrsudalmulk@gmail.com) untuk informasi lebih lanjut.

Salam Hangat,
Sistem Manajemen AHRQ SOPS 2.0
  `;
  await sendSystemEmail(updated.emailRs || 'rs-user@example.com', emailSubject, emailBody.trim(), 'rejection');
  return updated;
}

export async function activateHospitalAccount(id: string, performedBy: string, reason?: string): Promise<HospitalAccount> {
  const updated = await updateHospitalAccountStatus(id, 'Active', performedBy, reason);
  return updated;
}

export async function archiveHospitalAccount(id: string, performedBy: string, reason?: string): Promise<HospitalAccount> {
  const updated = await updateHospitalAccountStatus(id, 'Archived', performedBy, reason);
  return updated;
}

export async function restoreHospitalAccount(id: string, performedBy: string, reason?: string): Promise<HospitalAccount> {
  const updated = await updateHospitalAccountStatus(id, 'Active', performedBy, reason || 'Akun dipulihkan dari arsip');
  await addAccountAuditLog({
    hospital_id: id,
    hospital_name: updated.namaRs,
    action: 'restored',
    action_label: 'Akun Dipulihkan',
    performed_by: performedBy,
    reason: reason || 'Akun dipulihkan dari arsip oleh administrator'
  });
  return updated;
}

export async function deleteHospitalAccountPermanently(id: string, performedBy: string): Promise<void> {
  const accounts = await getHospitalAccounts();
  const target = accounts.find((a: any) => a.id === id);
  const rsName = target?.namaRs || '';
  const rsUsername = target?.username || '';

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const deleteTasks: Promise<any>[] = [
        Promise.resolve(supabase.from('hospital_accounts').delete().eq('id', id)),
        Promise.resolve(supabase.from('ahrq_surveys').delete().eq('unit_kerja', id)),
        Promise.resolve(supabase.from('survey_submissions').delete().eq('rs_id', id)),
        Promise.resolve(supabase.from('benchmark_requests').delete().or(`requester_id.eq.${id},target_id.eq.${id}`))
      ];
      if (rsName) {
        deleteTasks.push(
          Promise.resolve(supabase.from('hospital_accounts').delete().ilike('nama_rs', rsName)),
          Promise.resolve(supabase.from('ahrq_surveys').delete().ilike('nama_rs', rsName)),
          Promise.resolve(supabase.from('survey_submissions').delete().ilike('nama_rs', rsName)),
          Promise.resolve(supabase.from('benchmark_requests').delete().or(`requester_name.ilike.${rsName},target_name.ilike.${rsName}`))
        );
      }
      if (rsUsername) {
        deleteTasks.push(
          Promise.resolve(supabase.from('ahrq_surveys').delete().ilike('unit_kerja', rsUsername))
        );
      }
      await Promise.allSettled(deleteTasks);

      // Also clean up any fallback benchmark requests stored in MASTER_BENCHMARK_REQUESTS
      try {
        const masterRead = await readMasterBenchmarkRequests(supabase);
        if (masterRead.ok && masterRead.requests.length > 0) {
          const idsToRemove = [id, rsUsername, rsName];
          const remaining = masterRead.requests.filter(
            r =>
              !matchesBenchmarkParty(r.requester_id, r.requester_name, idsToRemove) &&
              !matchesBenchmarkParty(r.target_id, r.target_name, idsToRemove)
          );
          if (remaining.length !== masterRead.requests.length) {
            await writeMasterBenchmarkRequests(supabase, remaining);
          }
        }
      } catch (masterDelErr) {
        console.warn("Cleanup MASTER_BENCHMARK_REQUESTS skipped:", masterDelErr);
      }
    } catch (e) {
      console.error("Error permanently deleting hospital account from Supabase:", e);
    }
  }

  invalidateHospitalAccountsCache();
  invalidateSurveysCache();

  await addAccountAuditLog({
    hospital_id: id,
    hospital_name: rsName || id,
    action: 'deleted',
    action_label: 'Akun Dihapus Permanen',
    performed_by: performedBy,
    reason: 'Penghapusan permanen akun & seluruh relasi data (Hard Delete)'
  });

  if (target?.emailRs) {
    const emailSubject = `🗑️ Akun Rumah Sakit Anda Telah Dihapus Permanen`;
    const emailBody = `
Yth. Pimpinan / Penanggung Jawab ${rsName},

Akun sistem budaya keselamatan pasien (AHRQ SOPS 2.0) Anda beserta seluruh data terkait telah dihapus secara permanen dari database oleh Administrator Utama.

Terima kasih atas partisipasi Anda sebelumnya.

Salam Hangat,
Sistem Manajemen AHRQ SOPS 2.0
    `;
    await sendSystemEmail(target.emailRs, emailSubject, emailBody.trim(), 'rejection');
  }
}

export async function getHospitalAccountByUsername(username: string): Promise<HospitalAccount | null> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('hospital_accounts')
        .select('*')
        .ilike('username', username)
        .single();
      
      if (!error && data) {
        return mapToHospitalAccount(data);
      }
    } catch (e) {
      console.error("Supabase getHospitalAccountByUsername exception:", e);
    }
  }
  return null;
}

export async function updateHospitalProfile(id: string, updates: Partial<HospitalAccount>): Promise<HospitalAccount> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error("Koneksi Supabase belum terkonfigurasi.");
  }
  
  const updateData: any = {
    updated_at: new Date().toISOString()
  };
  
  if (updates.namaRs !== undefined) updateData.nama_rs = updates.namaRs;
  
  // Serialize kode_pos and no_telepon into alamat_rs as metadata fallback
  if (updates.alamatRs !== undefined || updates.kodePos !== undefined || updates.noTelepon !== undefined) {
    const baseAddr = updates.alamatRs !== undefined ? updates.alamatRs : '';
    const kp = updates.kodePos !== undefined ? updates.kodePos : '';
    const tel = updates.noTelepon !== undefined ? updates.noTelepon : '';
    updateData.alamat_rs = `${baseAddr} ||KP:${kp}||TEL:${tel}`;
  }
  
  if (updates.emailRs !== undefined) updateData.email_rs = updates.emailRs;
  if (updates.noWhatsapp !== undefined) updateData.no_whatsapp = updates.noWhatsapp;
  if (updates.provinsi !== undefined) updateData.provinsi = updates.provinsi;
  if (updates.kotaKab !== undefined) updateData.kota_kab = updates.kotaKab;
  if (updates.username !== undefined) updateData.username = updates.username.toLowerCase().trim();
  if (updates.password) {
    updateData.password = await bcrypt.hash(updates.password, 10);
  }
  
  // Attempt to add optional columns which might not be in the database yet
  if (updates.kodePos !== undefined) updateData.kode_pos = updates.kodePos;
  if (updates.noTelepon !== undefined) updateData.no_telepon = updates.noTelepon;

  let attempts = 0;
  const maxAttempts = 10;
  
  while (attempts < maxAttempts) {
    attempts++;
    try {
      const { data, error } = await supabase
        .from('hospital_accounts')
        .update(updateData)
        .eq('id', id)
        .select();
        
      if (!error) {
        if (data && data.length > 0) {
          invalidateHospitalAccountsCache();
          triggerGdriveRealtimeSync();
          return mapToHospitalAccount(data[0]);
        }
        throw new Error("Data tidak ditemukan setelah diperbarui.");
      }
      
      console.warn(`Update attempt ${attempts} failed with error:`, error);
      
      const isColumnError = error.code === '42703' || 
                            error.message?.includes('column') || 
                            error.message?.includes('does not exist') ||
                            error.message?.includes('not found in the schema cache');
                            
      if (isColumnError) {
        // Find the column name from the error message
        const match = error.message.match(/column "([^"]+)"/) || error.message.match(/column ([a-zA-Z0-9_]+) does/);
        let colName = match ? match[1] : null;
        
        if (!colName) {
          if (error.message?.includes('kode_pos')) colName = 'kode_pos';
          else if (error.message?.includes('no_telepon')) colName = 'no_telepon';
          else if (error.message?.includes('updated_at')) colName = 'updated_at';
          else if (error.message?.includes('provinsi')) colName = 'provinsi';
          else if (error.message?.includes('kota_kab')) colName = 'kota_kab';
          else if (error.message?.includes('email_rs')) colName = 'email_rs';
          else if (error.message?.includes('no_whatsapp')) colName = 'no_whatsapp';
        }
        
        if (colName && updateData[colName] !== undefined) {
          console.warn(`Removing missing column "${colName}" from update payload and retrying...`);
          delete updateData[colName];
          continue;
        }
        
        // Fallback removals
        if (updateData.kode_pos !== undefined) {
          delete updateData.kode_pos;
          continue;
        }
        if (updateData.no_telepon !== undefined) {
          delete updateData.no_telepon;
          continue;
        }
        if (updateData.updated_at !== undefined) {
          delete updateData.updated_at;
          continue;
        }
      }
      
      throw new Error(error.message);
    } catch (e: any) {
      if (attempts >= maxAttempts) {
        throw new Error(e.message || "Gagal memperbarui profil setelah beberapa percobaan.");
      }
      throw e;
    }
  }
  
  throw new Error("Gagal memperbarui profil: Melebihi batas percobaan penyesuaian skema.");
}

export async function createHospitalAccount(account: Omit<HospitalAccount, 'id'>): Promise<HospitalAccount> {
  const newAccount: HospitalAccount = {
    ...account,
    id: `rs-${Date.now()}`,
    created_at: new Date().toISOString(),
    status: account.status || 'Pending'
  };

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      // Securely hash password using bcryptjs before inserting
      let hashedPassword = newAccount.password || '';
      if (hashedPassword) {
        hashedPassword = await bcrypt.hash(hashedPassword, 10);
      }

      const dbRow = {
        id: newAccount.id,
        username: newAccount.username.toLowerCase().trim(),
        kode_rs: newAccount.kodeRs || null,
        nama_rs: newAccount.namaRs,
        alamat_rs: newAccount.alamatRs,
        password: hashedPassword,
        provinsi: newAccount.provinsi || null,
        kota_kab: newAccount.kotaKab || null,
        penanggung_jawab: newAccount.penanggungJawab || null,
        jabatan: newAccount.jabatan || null,
        no_whatsapp: newAccount.noWhatsapp || null,
        email_rs: newAccount.emailRs || null,
        status: newAccount.status || 'Pending',
        approval_date: null,
        approved_by: null,
        rejection_reason: null,
        created_at: newAccount.created_at,
        updated_at: new Date().toISOString()
      };

      const { data, error } = await supabase
        .from('hospital_accounts')
        .insert([dbRow])
        .select();

      if (error) {
        if (error.code === '23505' || error.message?.includes('duplicate key') || error.message?.includes('already exists')) {
          throw new Error("Username sudah terdaftar. Silakan pilih username lain.");
        }
        if (error.message?.includes('approval_date') || error.message?.includes('column') || error.message?.includes('schema cache') || error.message?.includes('does not exist')) {
          throw new Error(`Could not find the 'approval_date' column of 'hospital_accounts' in the schema cache. Silakan update skema database Supabase Anda.`);
        }
        throw new Error(`Gagal membuat akun rumah sakit di database Supabase: ${error.message}`);
      }

      const mapped = data && data.length > 0 
        ? mapToHospitalAccount(data[0])
        : mapToHospitalAccount(dbRow);

      invalidateHospitalAccountsCache();

      // Send Email Notification automatically to the Administrator
      const adminEmailSubject = `🔔 Pendaftaran Akun RS Baru Menunggu Persetujuan: ${newAccount.namaRs}`;
      const adminEmailBody = `
Halo Administrator Utama,

Terdapat permohonan pendaftaran akun Rumah Sakit baru yang membutuhkan persetujuan Anda:

- Nama Rumah Sakit: ${newAccount.namaRs}
- Kode Rumah Sakit: ${newAccount.kodeRs || 'Tidak diisi'}
- Alamat Rumah Sakit: ${newAccount.alamatRs}
- Provinsi: ${newAccount.provinsi || '-'}
- Kota/Kabupaten: ${newAccount.kotaKab || '-'}
- Nama Penanggung Jawab: ${newAccount.penanggungJawab || '-'}
- Jabatan: ${newAccount.jabatan || '-'}
- Nomor WhatsApp: ${newAccount.noWhatsapp || '-'}
- Email Rumah Sakit: ${newAccount.emailRs || '-'}
- Username Terdaftar: ${newAccount.username}
- Tanggal Registrasi: ${new Date().toLocaleDateString('id-ID')} ${new Date().toLocaleTimeString('id-ID')}

Silakan masuk ke Dashboard Admin Utama untuk menyetujui atau menolak permohonan ini secara aman.
      `;
      await sendSystemEmail('yanmedrsudalmulk@gmail.com', adminEmailSubject, adminEmailBody.trim(), 'admin_notification');

      return mapped;
    } catch (e: any) {
      console.error("Supabase insert hospital_accounts exception:", e);
      if (e.message?.includes('approval_date') || e.message?.includes('column') || e.message?.includes('schema cache') || e.message?.includes('does not exist')) {
        throw new Error(`Could not find the 'approval_date' column of 'hospital_accounts' in the schema cache. Silakan update skema database Supabase Anda.`);
      }
      throw new Error(e.message || "Gagal membuat akun rumah sakit di database Supabase.");
    }
  }

  throw new Error("Koneksi Supabase belum terkonfigurasi.");
}

// Keep existing SurveySubmission helpers for backward compatibility with deleted/unused components
export async function getSubmissions(hospitalId?: string): Promise<SurveySubmission[]> {
  const supabase = getSupabaseClient();
  const submissionColumns = 'id, rs_id, created_at, bagian_a, bagian_b, bagian_c, bagian_d, bagian_e, bagian_f, bagian_g, bagian_h, skor_a, skor_b, skor_c, skor_d, skor_f, skor_keseluruhan, hospital_id, user_id, created_by, hospital_name';
  if (supabase) {
    try {
      if (hospitalId && hospitalId !== 'admin') {
        try {
          const { data, error } = await supabase
            .from('survey_submissions')
            .select(submissionColumns)
            .or(`hospital_id.eq.${hospitalId},user_id.eq.${hospitalId},created_by.eq.${hospitalId},rs_id.eq.${hospitalId}`)
            .order('created_at', { ascending: false })
            .limit(200);

          if (!error && data) {
            return data as SurveySubmission[];
          }
          if (error) {
            const isColError = error.code === '42703' || 
                               error.message?.includes('column') || 
                               error.message?.includes('does not exist') ||
                               error.message?.includes('schema cache');
            if (isColError) {
              throw error;
            }
            console.error("Gagal mengambil submissions dari Supabase:", error);
          }
        } catch (innerErr) {
          // Fallback to only rs_id (always exists)
          const { data, error } = await supabase
            .from('survey_submissions')
            .select(submissionColumns)
            .eq('rs_id', hospitalId)
            .order('created_at', { ascending: false })
            .limit(200);

          if (!error && data) {
            return data as SurveySubmission[];
          }
          console.error("Fallback getSubmissions query failed:", error);
        }
      } else {
        const { data, error } = await supabase
          .from('survey_submissions')
          .select(submissionColumns)
          .order('created_at', { ascending: false })
          .limit(200);

        if (!error && data) {
          return data as SurveySubmission[];
        }
      }
    } catch (e) {
      console.error(e);
    }
  }
  return [];
}

export async function saveSubmission(submission: Omit<SurveySubmission, 'id' | 'created_at' | 'skor_a' | 'skor_b' | 'skor_c' | 'skor_d' | 'skor_f' | 'skor_keseluruhan'>): Promise<SurveySubmission> {
  const score_a = calculateGroupPositiveScore('bagian_a', submission.bagian_a);
  const score_b = calculateGroupPositiveScore('bagian_b', submission.bagian_b);
  const score_c = calculateGroupPositiveScore('bagian_c', submission.bagian_c);
  const score_d = calculateGroupPositiveScore('bagian_d', submission.bagian_d);
  const score_f = calculateGroupPositiveScore('bagian_f', submission.bagian_f);
  
  const tempSub: Partial<SurveySubmission> = {
    bagian_a: submission.bagian_a,
    bagian_b: submission.bagian_b,
    bagian_c: submission.bagian_c,
    bagian_d: submission.bagian_d,
    bagian_f: submission.bagian_f
  };
  const score_keseluruhan = calculateOverallScore(tempSub);

  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Koneksi Supabase belum terkonfigurasi.");

  let hospital_id = submission.rs_id;
  let user_id = submission.rs_id;
  let created_by = submission.rs_id;
  let hospital_name = submission.nama_rs;

  try {
    const { data: hospital } = await supabase
      .from('hospital_accounts')
      .select('id, username, nama_rs')
      .ilike('username', submission.rs_id)
      .limit(1);
      
    if (hospital && hospital.length > 0) {
      hospital_id = hospital[0].id;
      user_id = hospital[0].id;
      created_by = hospital[0].username;
      hospital_name = hospital[0].nama_rs;
    }
  } catch (lookupErr) {
    console.warn("Gagal melakukan lookup hospital_accounts untuk multi-tenant submission:", lookupErr);
  }

  const newSubmission: any = {
    ...submission,
    id: `sub-${Date.now()}`,
    created_at: new Date().toISOString(),
    skor_a: score_a,
    skor_b: score_b,
    skor_c: score_c,
    skor_d: score_d,
    skor_f: score_f,
    skor_keseluruhan: score_keseluruhan,
    hospital_id,
    user_id,
    created_by,
    hospital_name
  };

  try {
    let attempts = 0;
    const maxAttempts = 3;
    const insertRow = { ...newSubmission };

    while (attempts < maxAttempts) {
      attempts++;
      try {
        const { data, error } = await supabase
          .from('survey_submissions')
          .insert([insertRow])
          .select();
        if (!error && data && data.length > 0) {
          triggerGdriveRealtimeSync();
          return data[0] as SurveySubmission;
        }
        if (error) {
          throw error;
        }
      } catch (error: any) {
        const isColError = error.code === '42703' || 
                           error.code === 'PGRST204' ||
                           error.message?.includes('column') || 
                           error.message?.includes('does not exist') ||
                           error.message?.includes('schema cache');
        if (isColError && attempts < maxAttempts) {
          delete insertRow.hospital_id;
          delete insertRow.user_id;
          delete insertRow.created_by;
          delete insertRow.hospital_name;
          continue;
        }
        console.warn(`saveSubmission attempt ${attempts} failed:`, error);
        throw new Error(`Gagal menyimpan pengisian survei ke Supabase: ${error.message}`);
      }
    }
  } catch (e: any) {
    console.error(e);
    throw new Error(e.message || "Gagal menyimpan pengisian survei.");
  }

  throw new Error("Gagal menyimpan pengisian survei setelah beberapa percobaan.");
}

export async function syncAllLocalDataToSupabase(): Promise<{
  success: boolean;
  surveysSynced: number;
  accountsSynced: number;
  wallpaperSynced: boolean;
  message: string;
}> {
  return {
    success: true,
    surveysSynced: 0,
    accountsSynced: 0,
    wallpaperSynced: true,
    message: "Aplikasi sekarang menggunakan penyimpanan Cloud Supabase secara langsung dan tidak lagi menyimpan data di Local Storage."
  };
}

export async function getMasterBenchmark(): Promise<Record<string, { min: number, max: number }> | null> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('ahrq_surveys')
        .select('dimensi_scores')
        .eq('id', 'MASTER_BENCHMARK')
        .single();
      
      if (!error && data && data.dimensi_scores) {
        return data.dimensi_scores as Record<string, { min: number, max: number }>;
      }
    } catch (e) {
      console.error("Failed to get master benchmark", e);
    }
  }
  return null;
}

export async function saveMasterBenchmark(benchmarkData: Record<string, { min: number, max: number }>): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data: existing } = await supabase.from('ahrq_surveys').select('id').eq('id', 'MASTER_BENCHMARK').single();
      
      if (existing) {
        await supabase.from('ahrq_surveys').update({ dimensi_scores: benchmarkData }).eq('id', 'MASTER_BENCHMARK');
      } else {
        await supabase.from('ahrq_surveys').insert([{
          id: 'MASTER_BENCHMARK',
          nama_rs: 'SYSTEM_BENCHMARK',
          unit_kerja: 'SYSTEM',
          jumlah_responden: 0,
          tanggal_input: new Date().toISOString(),
          dimensi_scores: benchmarkData
        }]);
      }
    } catch (e) {
      console.error("Failed to save master benchmark", e);
    }
  }
}

export interface PosisiStaff {
  id: string;
  kategori: string;
  nama_posisi: string;
  is_active: boolean;
}

export const DEFAULT_STAFF_POSITIONS: PosisiStaff[] = [
  // Manajemen
  { id: 'manajemen-1', kategori: 'Manajemen', nama_posisi: 'Direktur', is_active: true },
  { id: 'manajemen-2', kategori: 'Manajemen', nama_posisi: 'Wakil Direktur', is_active: true },
  { id: 'manajemen-3', kategori: 'Manajemen', nama_posisi: 'Kepala Bidang', is_active: true },
  { id: 'manajemen-4', kategori: 'Manajemen', nama_posisi: 'Kepala Bagian', is_active: true },
  { id: 'manajemen-5', kategori: 'Manajemen', nama_posisi: 'Kepala Instalasi', is_active: true },
  { id: 'manajemen-6', kategori: 'Manajemen', nama_posisi: 'Kepala Ruangan', is_active: true },
  { id: 'manajemen-7', kategori: 'Manajemen', nama_posisi: 'Kepala Seksi', is_active: true },
  { id: 'manajemen-8', kategori: 'Manajemen', nama_posisi: 'Kepala Sub Bagian', is_active: true },
  { id: 'manajemen-9', kategori: 'Manajemen', nama_posisi: 'Supervisor', is_active: true },
  { id: 'manajemen-10', kategori: 'Manajemen', nama_posisi: 'Manajer', is_active: true },
  { id: 'manajemen-11', kategori: 'Manajemen', nama_posisi: 'Koordinator', is_active: true },
  { id: 'manajemen-12', kategori: 'Manajemen', nama_posisi: 'Ketua Tim', is_active: true },
  
  // Tenaga Medis
  { id: 'medis-1', kategori: 'Tenaga Medis', nama_posisi: 'Dokter Spesialis', is_active: true },
  { id: 'medis-2', kategori: 'Tenaga Medis', nama_posisi: 'Dokter Umum', is_active: true },
  { id: 'medis-3', kategori: 'Tenaga Medis', nama_posisi: 'Dokter Gigi', is_active: true },
  { id: 'medis-4', kategori: 'Tenaga Medis', nama_posisi: 'Dokter Internship', is_active: true },
  { id: 'medis-5', kategori: 'Tenaga Medis', nama_posisi: 'Residen', is_active: true },
  
  // Tenaga Keperawatan
  { id: 'perawat-1', kategori: 'Tenaga Keperawatan', nama_posisi: 'Perawat', is_active: true },
  { id: 'perawat-2', kategori: 'Tenaga Keperawatan', nama_posisi: 'Bidan', is_active: true },
  { id: 'perawat-3', kategori: 'Tenaga Keperawatan', nama_posisi: 'Penata Anestesi', is_active: true },
  
  // Tenaga Kefarmasian
  { id: 'farmasi-1', kategori: 'Tenaga Kefarmasian', nama_posisi: 'Apoteker', is_active: true },
  { id: 'farmasi-2', kategori: 'Tenaga Kefarmasian', nama_posisi: 'Asisten Apoteker / Tenaga Teknis Kefarmasian', is_active: true },
  
  // Tenaga Penunjang Medis
  { id: 'penunjang-medis-1', kategori: 'Tenaga Penunjang Medis', nama_posisi: 'Radiografer', is_active: true },
  { id: 'penunjang-medis-2', kategori: 'Tenaga Penunjang Medis', nama_posisi: 'Analis Kesehatan / ATLM', is_active: true },
  { id: 'penunjang-medis-3', kategori: 'Tenaga Penunjang Medis', nama_posisi: 'Perekam Medis', is_active: true },
  { id: 'penunjang-medis-4', kategori: 'Tenaga Penunjang Medis', nama_posisi: 'Nutrisionis / Ahli Gizi', is_active: true },
  { id: 'penunjang-medis-5', kategori: 'Tenaga Penunjang Medis', nama_posisi: 'Fisioterapis', is_active: true },
  { id: 'penunjang-medis-6', kategori: 'Tenaga Penunjang Medis', nama_posisi: 'Okupasi Terapis', is_active: true },
  { id: 'penunjang-medis-7', kategori: 'Tenaga Penunjang Medis', nama_posisi: 'Terapis Wicara', is_active: true },
  { id: 'penunjang-medis-8', kategori: 'Tenaga Penunjang Medis', nama_posisi: 'Psikolog Klinis', is_active: true },
  { id: 'penunjang-medis-9', kategori: 'Tenaga Penunjang Medis', nama_posisi: 'Sanitarian', is_active: true },
  { id: 'penunjang-medis-10', kategori: 'Tenaga Penunjang Medis', nama_posisi: 'Elektromedis', is_active: true },
  { id: 'penunjang-medis-11', kategori: 'Tenaga Penunjang Medis', nama_posisi: 'Refraksionis Optisien', is_active: true },

  // Penunjang Rumah Sakit
  { id: 'penunjang-rs-1', kategori: 'Penunjang Rumah Sakit', nama_posisi: 'Teknisi IPSRS', is_active: true },
  { id: 'penunjang-rs-2', kategori: 'Penunjang Rumah Sakit', nama_posisi: 'Staf CSSD', is_active: true },
  { id: 'penunjang-rs-3', kategori: 'Penunjang Rumah Sakit', nama_posisi: 'Casemix', is_active: true },
  { id: 'penunjang-rs-4', kategori: 'Penunjang Rumah Sakit', nama_posisi: 'Ahli K3RS', is_active: true },
  { id: 'penunjang-rs-5', kategori: 'Penunjang Rumah Sakit', nama_posisi: 'Staf IT', is_active: true },
  { id: 'penunjang-rs-6', kategori: 'Penunjang Rumah Sakit', nama_posisi: 'Humas', is_active: true },
  { id: 'penunjang-rs-7', kategori: 'Penunjang Rumah Sakit', nama_posisi: 'Driver / Sopir Ambulans', is_active: true },
  { id: 'penunjang-rs-8', kategori: 'Penunjang Rumah Sakit', nama_posisi: 'Cleaning Service', is_active: true },
  { id: 'penunjang-rs-9', kategori: 'Penunjang Rumah Sakit', nama_posisi: 'Pramusaji', is_active: true },
  { id: 'penunjang-rs-10', kategori: 'Penunjang Rumah Sakit', nama_posisi: 'Laundry', is_active: true },
  { id: 'penunjang-rs-11', kategori: 'Penunjang Rumah Sakit', nama_posisi: 'Security', is_active: true },

  // Administrasi
  { id: 'admin-1', kategori: 'Administrasi', nama_posisi: 'Staf Administrasi Pendaftaran', is_active: true },
  { id: 'admin-2', kategori: 'Administrasi', nama_posisi: 'Kasir', is_active: true },
  { id: 'admin-3', kategori: 'Administrasi', nama_posisi: 'Staf Administrasi Pengadaan', is_active: true },
  { id: 'admin-4', kategori: 'Administrasi', nama_posisi: 'Staf Administrasi Umum', is_active: true },
  { id: 'admin-5', kategori: 'Administrasi', nama_posisi: 'Staf Kepegawaian', is_active: true },
  { id: 'admin-6', kategori: 'Administrasi', nama_posisi: 'Staf Administrasi Aset', is_active: true },
  { id: 'admin-7', kategori: 'Administrasi', nama_posisi: 'Staf Keuangan', is_active: true },
  { id: 'admin-8', kategori: 'Administrasi', nama_posisi: 'Staf Rekam Medis', is_active: true },

  // Lainnya
  { id: 'lainnya-1', kategori: 'Lainnya', nama_posisi: 'Lainnya', is_active: true }
];

export interface BenchmarkInteraksi {
  id: string;
  dimensi: string;
  dengan_pasien: number;
  tanpa_pasien: number;
}

export async function getBenchmarkInteraksi(): Promise<BenchmarkInteraksi[]> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data } = await supabase.from('ahrq_surveys').select('dimensi_scores').eq('id', 'MASTER_BENCHMARK_INTERAKSI').single();
      if (data && data.dimensi_scores && (data.dimensi_scores as any).benchmarks) {
        return (data.dimensi_scores as any).benchmarks;
      }
    } catch (e) {
      console.warn("Failed to get benchmark interaksi from supabase", e);
    }
  }
  return [];
}

export async function saveBenchmarkInteraksi(benchmarks: BenchmarkInteraksi[]): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data: existing } = await supabase.from('ahrq_surveys').select('id').eq('id', 'MASTER_BENCHMARK_INTERAKSI').single();
      if (existing) {
        await supabase.from('ahrq_surveys').update({ dimensi_scores: { benchmarks } }).eq('id', 'MASTER_BENCHMARK_INTERAKSI');
      } else {
        await supabase.from('ahrq_surveys').insert([{
          id: 'MASTER_BENCHMARK_INTERAKSI',
          nama_rs: 'SYSTEM_BENCHMARK_INTERAKSI',
          unit_kerja: 'SYSTEM',
          jumlah_responden: 0,
          tanggal_input: new Date().toISOString(),
          dimensi_scores: { benchmarks }
        }]);
      }
    } catch (e) {
      console.error("Failed to save benchmark interaksi to supabase", e);
    }
  }
}

export interface MasterPosisiConfig {
  positions: PosisiStaff[];
  customCategories?: string[];
}

export const LOCAL_MASTER_POSISI_KEY_PREFIX = 'ahrq_master_posisi_';

export function getMasterPosisiConfigSync(rsName?: string, hospitalKey?: string): MasterPosisiConfig {
  const rawKey = (hospitalKey || '').trim();
  const cleanKey = rawKey.toLowerCase();
  const validKey = cleanKey && !['all', 'default', 'admin', 'global'].includes(cleanKey) ? cleanKey : '';
  const cleanRs = (rsName || '').toLowerCase().trim();
  const normRs = normalizeHospitalKey(rsName);
  if (typeof window !== 'undefined') {
    const candidates = Array.from(new Set([validKey, rawKey, cleanRs, normRs, rsName || ''].filter(Boolean)));
    for (const cand of candidates) {
      try {
        const stored = localStorage.getItem(`${LOCAL_MASTER_POSISI_KEY_PREFIX}${cand}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && Array.isArray(parsed.positions)) {
            return {
              positions: parsed.positions,
              customCategories: Array.isArray(parsed.customCategories) ? parsed.customCategories : []
            };
          }
        }
      } catch {}
    }
  }
  return { positions: DEFAULT_STAFF_POSITIONS, customCategories: [] };
}

export async function getMasterPosisiConfig(rsName: string, hospitalKey?: string): Promise<MasterPosisiConfig> {
  const localSync = getMasterPosisiConfigSync(rsName, hospitalKey);
  const rawKey = (hospitalKey || '').trim();
  const cleanKey = rawKey.toLowerCase();
  const validKey = cleanKey && !['all', 'default', 'admin', 'global'].includes(cleanKey) ? cleanKey : '';
  const cleanRs = (rsName || '').toLowerCase().trim();
  const normRs = normalizeHospitalKey(rsName);
  const supabase = getSupabaseClient();
  if (!supabase || (!rsName && !validKey)) {
    return localSync;
  }

  try {
    const fetchPromise = (async (): Promise<MasterPosisiConfig | null> => {
      try {
        const candidateIds: string[] = [];
        if (validKey) candidateIds.push(`MASTER_POSISI_ID_${validKey}`);
        if (rsName) candidateIds.push(`MASTER_POSISI_${rsName}`);

        const { data: rows, error } = await supabase
          .from('ahrq_surveys')
          .select('id, dimensi_scores')
          .in('id', candidateIds);

        if (!error && rows && rows.length > 0) {
          const preferred =
            (validKey ? rows.find((r: any) => r.id === `MASTER_POSISI_ID_${validKey}`) : null) ||
            rows[0];
          if (preferred && preferred.dimensi_scores) {
            const scores = preferred.dimensi_scores as any;
            const positions = Array.isArray(scores.positions) ? (scores.positions as PosisiStaff[]) : DEFAULT_STAFF_POSITIONS;
            const customCategories = Array.isArray(scores.customCategories) ? (scores.customCategories as string[]) : [];
            return { positions, customCategories };
          }
        }
      } catch (e) {
        console.warn("Failed to get master posisi config from Supabase", e);
      }
      return null;
    })();

    const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500));
    const result = await Promise.race([fetchPromise, timeoutPromise]);
    if (result && typeof window !== 'undefined') {
      try {
        if (validKey) localStorage.setItem(`${LOCAL_MASTER_POSISI_KEY_PREFIX}${validKey}`, JSON.stringify(result));
        if (cleanRs) localStorage.setItem(`${LOCAL_MASTER_POSISI_KEY_PREFIX}${cleanRs}`, JSON.stringify(result));
        if (normRs) localStorage.setItem(`${LOCAL_MASTER_POSISI_KEY_PREFIX}${normRs}`, JSON.stringify(result));
      } catch {}
      return result;
    }
  } catch (err) {
    console.warn("Race master posisi error:", err);
  }

  return localSync;
}

export async function getMasterPosisi(rsName: string, hospitalKey?: string): Promise<PosisiStaff[]> {
  const config = await getMasterPosisiConfig(rsName, hospitalKey);
  return config.positions;
}

export async function saveMasterPosisi(rsName: string, positions: PosisiStaff[], customCategories?: string[], hospitalKey?: string): Promise<void> {
  const rawKey = (hospitalKey || '').trim();
  const cleanKey = rawKey.toLowerCase();
  const validKey = cleanKey && !['all', 'default', 'admin', 'global'].includes(cleanKey) ? cleanKey : '';
  const cleanRs = (rsName || '').toLowerCase().trim();
  const normRs = normalizeHospitalKey(rsName);
  const payload = {
    positions,
    customCategories: customCategories || []
  };

  if (typeof window !== 'undefined') {
    try {
      if (validKey) localStorage.setItem(`${LOCAL_MASTER_POSISI_KEY_PREFIX}${validKey}`, JSON.stringify(payload));
      if (cleanRs) localStorage.setItem(`${LOCAL_MASTER_POSISI_KEY_PREFIX}${cleanRs}`, JSON.stringify(payload));
      if (normRs) localStorage.setItem(`${LOCAL_MASTER_POSISI_KEY_PREFIX}${normRs}`, JSON.stringify(payload));
    } catch {}
  }

  const supabase = getSupabaseClient();
  if (supabase && (rsName || validKey)) {
    try {
      const saveTask = (async () => {
        try {
          const targetIds: string[] = [];
          if (validKey) targetIds.push(`MASTER_POSISI_ID_${validKey}`);
          if (rsName) targetIds.push(`MASTER_POSISI_${rsName}`);

          const { data: existingRows } = await supabase
            .from('ahrq_surveys')
            .select('id, dimensi_scores')
            .in('id', targetIds);

          const existingFirst = existingRows && existingRows.length > 0 ? existingRows[0] : null;
          let finalCats = customCategories;
          if (!finalCats && existingFirst && existingFirst.dimensi_scores && Array.isArray((existingFirst.dimensi_scores as any).customCategories)) {
            finalCats = (existingFirst.dimensi_scores as any).customCategories;
          }

          const finalPayload = {
            positions,
            customCategories: finalCats || []
          };

          const nowIso = new Date().toISOString();
          for (const rowId of targetIds) {
            await supabase.from('ahrq_surveys').upsert({
              id: rowId,
              nama_rs: '_MASTER_CONFIG_',
              unit_kerja: rsName || validKey,
              jumlah_responden: 0,
              tanggal_input: nowIso,
              dimensi_scores: finalPayload
            });
          }
        } catch (e) {
          console.warn("Failed to save master posisi to Supabase", e);
        }
      })();

      const timeoutPromise = new Promise<void>((r) => setTimeout(r, 2500));
      await Promise.race([saveTask, timeoutPromise]);
    } catch {}
  }
}

export async function updateSurveyPosisiName(rsName: string, oldName: string, newName: string, hospitalKey?: string): Promise<void> {
  if (!oldName || !newName || oldName === newName) return;
  const supabase = getSupabaseClient();
  if (!supabase) return;

  try {
    invalidateSurveysCache();
    const surveys = await getSurveys(hospitalKey || rsName);
    const matching = surveys.filter(s => {
      if (!isSurveyResponse(s)) return false;
      if (!isHospitalMatch(s, hospitalKey, hospitalKey, rsName)) return false;
      const raw = (s.dimensiScores as any)?._rawAnswers;
      const posInRaw = raw?.posisiStaf || raw?.posisi;
      const posInScores = (s.dimensiScores as any)?.posisiStaf || (s.dimensiScores as any)?.posisi;
      return posInRaw === oldName || posInScores === oldName;
    });

    const BATCH_SIZE = 20;
    for (let i = 0; i < matching.length; i += BATCH_SIZE) {
      const batch = matching.slice(i, i + BATCH_SIZE);
      await Promise.all(
        batch.map(async (s) => {
          const updatedScores: any = { ...(s.dimensiScores || {}) };
          if (updatedScores._rawAnswers && typeof updatedScores._rawAnswers === 'object') {
            updatedScores._rawAnswers = {
              ...updatedScores._rawAnswers,
              ...(updatedScores._rawAnswers.posisiStaf === oldName ? { posisiStaf: newName } : {}),
              ...(updatedScores._rawAnswers.posisi === oldName ? { posisi: newName } : {}),
            };
          }
          if (updatedScores.posisiStaf === oldName) updatedScores.posisiStaf = newName;
          if (updatedScores.posisi === oldName) updatedScores.posisi = newName;

          await supabase
            .from('ahrq_surveys')
            .update({ dimensi_scores: updatedScores })
            .eq('id', s.id);
        })
      );
    }

    invalidateSurveysCache();
    triggerGdriveRealtimeSync();
  } catch (e) {
    console.error("Failed to update survey posisi names", e);
  }
}

export async function updateSurveyUnitName(rsName: string, oldName: string, newName: string, hospitalKey?: string): Promise<void> {
  if (!oldName || !newName || oldName === newName) return;
  const supabase = getSupabaseClient();
  if (!supabase) return;

  try {
    invalidateSurveysCache();
    const surveys = await getSurveys(hospitalKey || rsName);
    const matching = surveys.filter(s => {
      if (!isSurveyResponse(s)) return false;
      if (!isHospitalMatch(s, hospitalKey, hospitalKey, rsName)) return false;
      const raw = (s.dimensiScores as any)?._rawAnswers;
      return s.unitKerja === oldName || raw?.unitKerja === oldName || raw?.unit === oldName;
    });

    if (matching.length > 0) {
      const BATCH_SIZE = 20;
      for (let i = 0; i < matching.length; i += BATCH_SIZE) {
        const batch = matching.slice(i, i + BATCH_SIZE);
        await Promise.all(
          batch.map(async (s) => {
            const updatedScores: any = { ...(s.dimensiScores || {}) };
            if (updatedScores._rawAnswers && typeof updatedScores._rawAnswers === 'object') {
              updatedScores._rawAnswers = {
                ...updatedScores._rawAnswers,
                ...(updatedScores._rawAnswers.unitKerja === oldName || s.unitKerja === oldName ? { unitKerja: newName } : {}),
                ...(updatedScores._rawAnswers.unit === oldName ? { unit: newName } : {}),
              };
            }
            await supabase
              .from('ahrq_surveys')
              .update({
                unit_kerja: newName,
                dimensi_scores: updatedScores
              })
              .eq('id', s.id);
          })
        );
      }
    } else if (rsName) {
      await supabase
        .from('ahrq_surveys')
        .update({ unit_kerja: newName })
        .eq('nama_rs', rsName)
        .eq('unit_kerja', oldName);
    }

    invalidateSurveysCache();
    triggerGdriveRealtimeSync();
  } catch (e) {
    console.error("Failed to update survey unit names", e);
  }
}

export interface UnitKerja {
  id: string;
  kategori: string;
  nama_unit: string;
  is_active: boolean;
  order: number;
}

export const DEFAULT_UNIT_KERJA: UnitKerja[] = [
  // Manajemen & Direksi
  { id: 'unit-manajemen-1', kategori: 'Manajemen & Direksi', nama_unit: 'Direksi', is_active: true, order: 1 },
  { id: 'unit-manajemen-2', kategori: 'Manajemen & Direksi', nama_unit: 'Sekretariat Direksi', is_active: true, order: 2 },
  { id: 'unit-manajemen-3', kategori: 'Manajemen & Direksi', nama_unit: 'Manajemen Rumah Sakit', is_active: true, order: 3 },
  { id: 'unit-manajemen-4', kategori: 'Manajemen & Direksi', nama_unit: 'SPI (Satuan Pengawas Internal)', is_active: true, order: 4 },
  { id: 'unit-manajemen-5', kategori: 'Manajemen & Direksi', nama_unit: 'Humas & Pemasaran', is_active: true, order: 5 },
  { id: 'unit-manajemen-6', kategori: 'Manajemen & Direksi', nama_unit: 'PMKP', is_active: true, order: 6 },
  { id: 'unit-manajemen-7', kategori: 'Manajemen & Direksi', nama_unit: 'PPI', is_active: true, order: 7 },
  { id: 'unit-manajemen-8', kategori: 'Manajemen & Direksi', nama_unit: 'K3RS', is_active: true, order: 8 },
  { id: 'unit-manajemen-9', kategori: 'Manajemen & Direksi', nama_unit: 'Casemix', is_active: true, order: 9 },
  { id: 'unit-manajemen-10', kategori: 'Manajemen & Direksi', nama_unit: 'Rekam Medis', is_active: true, order: 10 },
  { id: 'unit-manajemen-11', kategori: 'Manajemen & Direksi', nama_unit: 'SIMRS / IT', is_active: true, order: 11 },

  // Rawat Jalan
  { id: 'unit-rj-1', kategori: 'Rawat Jalan', nama_unit: 'Poli Penyakit Dalam', is_active: true, order: 12 },
  { id: 'unit-rj-2', kategori: 'Rawat Jalan', nama_unit: 'Poli Bedah', is_active: true, order: 13 },
  { id: 'unit-rj-3', kategori: 'Rawat Jalan', nama_unit: 'Poli Anak', is_active: true, order: 14 },
  { id: 'unit-rj-4', kategori: 'Rawat Jalan', nama_unit: 'Poli Kebidanan & Kandungan', is_active: true, order: 15 },
  { id: 'unit-rj-5', kategori: 'Rawat Jalan', nama_unit: 'Poli Saraf', is_active: true, order: 16 },
  { id: 'unit-rj-6', kategori: 'Rawat Jalan', nama_unit: 'Poli Jantung', is_active: true, order: 17 },
  { id: 'unit-rj-7', kategori: 'Rawat Jalan', nama_unit: 'Poli Mata', is_active: true, order: 18 },
  { id: 'unit-rj-8', kategori: 'Rawat Jalan', nama_unit: 'Poli THT', is_active: true, order: 19 },
  { id: 'unit-rj-9', kategori: 'Rawat Jalan', nama_unit: 'Poli Kulit & Kelamin', is_active: true, order: 20 },
  { id: 'unit-rj-10', kategori: 'Rawat Jalan', nama_unit: 'Poli Gigi & Mulut', is_active: true, order: 21 },
  { id: 'unit-rj-11', kategori: 'Rawat Jalan', nama_unit: 'Poli Rehabilitasi Medik', is_active: true, order: 22 },
  { id: 'unit-rj-12', kategori: 'Rawat Jalan', nama_unit: 'Poli Psikiatri', is_active: true, order: 23 },
  { id: 'unit-rj-13', kategori: 'Rawat Jalan', nama_unit: 'Poli Orthopedi', is_active: true, order: 24 },
  { id: 'unit-rj-14', kategori: 'Rawat Jalan', nama_unit: 'Poli Urologi', is_active: true, order: 25 },
  { id: 'unit-rj-15', kategori: 'Rawat Jalan', nama_unit: 'Poli Paru', is_active: true, order: 26 },
  { id: 'unit-rj-16', kategori: 'Rawat Jalan', nama_unit: 'Poli Gizi', is_active: true, order: 27 },
  { id: 'unit-rj-17', kategori: 'Rawat Jalan', nama_unit: 'Poli MCU', is_active: true, order: 28 },
  { id: 'unit-rj-18', kategori: 'Rawat Jalan', nama_unit: 'Poli Lainnya', is_active: true, order: 29 },

  // Instalasi Gawat Darurat
  { id: 'unit-igd-1', kategori: 'Instalasi Gawat Darurat', nama_unit: 'IGD', is_active: true, order: 30 },

  // Rawat Inap
  { id: 'unit-ri-1', kategori: 'Rawat Inap', nama_unit: 'Ruang Rawat Inap Kelas III', is_active: true, order: 31 },
  { id: 'unit-ri-2', kategori: 'Rawat Inap', nama_unit: 'Ruang Rawat Inap Kelas II', is_active: true, order: 32 },
  { id: 'unit-ri-3', kategori: 'Rawat Inap', nama_unit: 'Ruang Rawat Inap Kelas I', is_active: true, order: 33 },
  { id: 'unit-ri-4', kategori: 'Rawat Inap', nama_unit: 'Ruang VIP/VVIP', is_active: true, order: 34 },
  { id: 'unit-ri-5', kategori: 'Rawat Inap', nama_unit: 'ICU', is_active: true, order: 35 },
  { id: 'unit-ri-6', kategori: 'Rawat Inap', nama_unit: 'ICCU', is_active: true, order: 36 },
  { id: 'unit-ri-7', kategori: 'Rawat Inap', nama_unit: 'NICU', is_active: true, order: 37 },
  { id: 'unit-ri-8', kategori: 'Rawat Inap', nama_unit: 'PICU', is_active: true, order: 38 },
  { id: 'unit-ri-9', kategori: 'Rawat Inap', nama_unit: 'HCU', is_active: true, order: 39 },
  { id: 'unit-ri-10', kategori: 'Rawat Inap', nama_unit: 'Perinatologi', is_active: true, order: 40 },
  { id: 'unit-ri-11', kategori: 'Rawat Inap', nama_unit: 'Isolasi', is_active: true, order: 41 },

  // Kamar Operasi
  { id: 'unit-ok-1', kategori: 'Kamar Operasi', nama_unit: 'IBS / OK', is_active: true, order: 42 },
  { id: 'unit-ok-2', kategori: 'Kamar Operasi', nama_unit: 'Recovery Room', is_active: true, order: 43 },
  { id: 'unit-ok-3', kategori: 'Kamar Operasi', nama_unit: 'CSSD', is_active: true, order: 44 },
  { id: 'unit-ok-4', kategori: 'Kamar Operasi', nama_unit: 'Anestesi', is_active: true, order: 45 },

  // Penunjang Medis
  { id: 'unit-pm-1', kategori: 'Penunjang Medis', nama_unit: 'Laboratorium', is_active: true, order: 46 },
  { id: 'unit-pm-2', kategori: 'Penunjang Medis', nama_unit: 'Radiologi', is_active: true, order: 47 },
  { id: 'unit-pm-3', kategori: 'Penunjang Medis', nama_unit: 'Farmasi', is_active: true, order: 48 },
  { id: 'unit-pm-4', kategori: 'Penunjang Medis', nama_unit: 'Bank Darah', is_active: true, order: 49 },
  { id: 'unit-pm-5', kategori: 'Penunjang Medis', nama_unit: 'Hemodialisa', is_active: true, order: 50 },
  { id: 'unit-pm-6', kategori: 'Penunjang Medis', nama_unit: 'Endoskopi', is_active: true, order: 51 },
  { id: 'unit-pm-7', kategori: 'Penunjang Medis', nama_unit: 'Fisioterapi', is_active: true, order: 52 },
  { id: 'unit-pm-8', kategori: 'Penunjang Medis', nama_unit: 'Rehabilitasi Medik', is_active: true, order: 53 },
  { id: 'unit-pm-9', kategori: 'Penunjang Medis', nama_unit: 'Patologi Anatomi', is_active: true, order: 54 },
  { id: 'unit-pm-10', kategori: 'Penunjang Medis', nama_unit: 'Patologi Klinik', is_active: true, order: 55 },
  { id: 'unit-pm-11', kategori: 'Penunjang Medis', nama_unit: 'Gizi', is_active: true, order: 56 },

  // Penunjang Non Medis
  { id: 'unit-pnm-1', kategori: 'Penunjang Non Medis', nama_unit: 'IPSRS', is_active: true, order: 57 },
  { id: 'unit-pnm-2', kategori: 'Penunjang Non Medis', nama_unit: 'Laundry', is_active: true, order: 58 },
  { id: 'unit-pnm-3', kategori: 'Penunjang Non Medis', nama_unit: 'Housekeeping / Cleaning Service', is_active: true, order: 59 },
  { id: 'unit-pnm-4', kategori: 'Penunjang Non Medis', nama_unit: 'Keamanan / Security', is_active: true, order: 60 },
  { id: 'unit-pnm-5', kategori: 'Penunjang Non Medis', nama_unit: 'Transportasi / Driver', is_active: true, order: 61 },
  { id: 'unit-pnm-6', kategori: 'Penunjang Non Medis', nama_unit: 'Ambulans', is_active: true, order: 62 },
  { id: 'unit-pnm-7', kategori: 'Penunjang Non Medis', nama_unit: 'Logistik', is_active: true, order: 63 },
  { id: 'unit-pnm-8', kategori: 'Penunjang Non Medis', nama_unit: 'Gudang', is_active: true, order: 64 },
  { id: 'unit-pnm-9', kategori: 'Penunjang Non Medis', nama_unit: 'Pemulasaran Jenazah', is_active: true, order: 65 },

  // Administrasi
  { id: 'unit-adm-1', kategori: 'Administrasi', nama_unit: 'Pendaftaran', is_active: true, order: 66 },
  { id: 'unit-adm-2', kategori: 'Administrasi', nama_unit: 'Kasir', is_active: true, order: 67 },
  { id: 'unit-adm-3', kategori: 'Administrasi', nama_unit: 'Keuangan', is_active: true, order: 68 },
  { id: 'unit-adm-4', kategori: 'Administrasi', nama_unit: 'Akuntansi', is_active: true, order: 69 },
  { id: 'unit-adm-5', kategori: 'Administrasi', nama_unit: 'Pengadaan Barang/Jasa', is_active: true, order: 70 },
  { id: 'unit-adm-6', kategori: 'Administrasi', nama_unit: 'SDM / Kepegawaian', is_active: true, order: 71 },
  { id: 'unit-adm-7', kategori: 'Administrasi', nama_unit: 'Umum', is_active: true, order: 72 },
  { id: 'unit-adm-8', kategori: 'Administrasi', nama_unit: 'Aset', is_active: true, order: 73 },
  { id: 'unit-adm-9', kategori: 'Administrasi', nama_unit: 'Tata Usaha', is_active: true, order: 74 },

  // Lainnya
  { id: 'unit-lainnya-1', kategori: 'Lainnya', nama_unit: 'Lainnya', is_active: true, order: 75 }
];

export interface MasterUnitConfig {
  units: UnitKerja[];
  customCategories?: string[];
}

export const LOCAL_MASTER_UNIT_KEY_PREFIX = 'ahrq_master_unit_';

export function getMasterUnitConfigSync(rsName?: string, hospitalKey?: string): MasterUnitConfig {
  const rawKey = (hospitalKey || '').trim();
  const cleanKey = rawKey.toLowerCase();
  const validKey = cleanKey && !['all', 'default', 'admin', 'global'].includes(cleanKey) ? cleanKey : '';
  const cleanRs = (rsName || '').toLowerCase().trim();
  const normRs = normalizeHospitalKey(rsName);
  if (typeof window !== 'undefined') {
    const candidates = Array.from(new Set([validKey, rawKey, cleanRs, normRs, rsName || ''].filter(Boolean)));
    for (const cand of candidates) {
      try {
        const stored = localStorage.getItem(`${LOCAL_MASTER_UNIT_KEY_PREFIX}${cand}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && Array.isArray(parsed.units)) {
            return {
              units: parsed.units,
              customCategories: Array.isArray(parsed.customCategories) ? parsed.customCategories : []
            };
          }
        }
      } catch {}
    }
  }
  return { units: DEFAULT_UNIT_KERJA, customCategories: [] };
}

export async function getMasterUnitConfig(rsName: string, hospitalKey?: string): Promise<MasterUnitConfig> {
  const localSync = getMasterUnitConfigSync(rsName, hospitalKey);
  const rawKey = (hospitalKey || '').trim();
  const cleanKey = rawKey.toLowerCase();
  const validKey = cleanKey && !['all', 'default', 'admin', 'global'].includes(cleanKey) ? cleanKey : '';
  const cleanRs = (rsName || '').toLowerCase().trim();
  const normRs = normalizeHospitalKey(rsName);
  const supabase = getSupabaseClient();
  if (!supabase || (!rsName && !validKey)) {
    return localSync;
  }

  try {
    const fetchPromise = (async (): Promise<MasterUnitConfig | null> => {
      try {
        const candidateIds: string[] = [];
        if (validKey) candidateIds.push(`MASTER_UNIT_ID_${validKey}`);
        if (rsName) candidateIds.push(`MASTER_UNIT_${rsName}`);

        const { data: rows, error } = await supabase
          .from('ahrq_surveys')
          .select('id, dimensi_scores')
          .in('id', candidateIds);

        if (!error && rows && rows.length > 0) {
          const preferred =
            (validKey ? rows.find((r: any) => r.id === `MASTER_UNIT_ID_${validKey}`) : null) ||
            rows[0];
          if (preferred && preferred.dimensi_scores) {
            const scores = preferred.dimensi_scores as any;
            const units = Array.isArray(scores.units) ? (scores.units as UnitKerja[]) : DEFAULT_UNIT_KERJA;
            const customCategories = Array.isArray(scores.customCategories) ? (scores.customCategories as string[]) : [];
            return { units, customCategories };
          }
        }
      } catch (e) {
        console.warn("Failed to get master unit config from Supabase", e);
      }
      return null;
    })();

    const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500));
    const result = await Promise.race([fetchPromise, timeoutPromise]);
    if (result && typeof window !== 'undefined') {
      try {
        if (validKey) localStorage.setItem(`${LOCAL_MASTER_UNIT_KEY_PREFIX}${validKey}`, JSON.stringify(result));
        if (cleanRs) localStorage.setItem(`${LOCAL_MASTER_UNIT_KEY_PREFIX}${cleanRs}`, JSON.stringify(result));
        if (normRs) localStorage.setItem(`${LOCAL_MASTER_UNIT_KEY_PREFIX}${normRs}`, JSON.stringify(result));
      } catch {}
      return result;
    }
  } catch (err) {
    console.warn("Race master unit error:", err);
  }

  return localSync;
}

export async function getMasterUnit(rsName: string, hospitalKey?: string): Promise<UnitKerja[]> {
  const config = await getMasterUnitConfig(rsName, hospitalKey);
  return config.units;
}

export async function saveMasterUnit(rsName: string, units: UnitKerja[], customCategories?: string[], hospitalKey?: string): Promise<void> {
  const rawKey = (hospitalKey || '').trim();
  const cleanKey = rawKey.toLowerCase();
  const validKey = cleanKey && !['all', 'default', 'admin', 'global'].includes(cleanKey) ? cleanKey : '';
  const cleanRs = (rsName || '').toLowerCase().trim();
  const normRs = normalizeHospitalKey(rsName);
  const payload = {
    units,
    customCategories: customCategories || []
  };

  if (typeof window !== 'undefined') {
    try {
      if (validKey) localStorage.setItem(`${LOCAL_MASTER_UNIT_KEY_PREFIX}${validKey}`, JSON.stringify(payload));
      if (cleanRs) localStorage.setItem(`${LOCAL_MASTER_UNIT_KEY_PREFIX}${cleanRs}`, JSON.stringify(payload));
      if (normRs) localStorage.setItem(`${LOCAL_MASTER_UNIT_KEY_PREFIX}${normRs}`, JSON.stringify(payload));
    } catch {}
  }

  const supabase = getSupabaseClient();
  if (supabase && (rsName || validKey)) {
    try {
      const saveTask = (async () => {
        try {
          const targetIds: string[] = [];
          if (validKey) targetIds.push(`MASTER_UNIT_ID_${validKey}`);
          if (rsName) targetIds.push(`MASTER_UNIT_${rsName}`);

          const { data: existingRows } = await supabase
            .from('ahrq_surveys')
            .select('id, dimensi_scores')
            .in('id', targetIds);

          const existingFirst = existingRows && existingRows.length > 0 ? existingRows[0] : null;
          let finalCats = customCategories;
          if (!finalCats && existingFirst && existingFirst.dimensi_scores && Array.isArray((existingFirst.dimensi_scores as any).customCategories)) {
            finalCats = (existingFirst.dimensi_scores as any).customCategories;
          }

          const finalPayload = {
            units,
            customCategories: finalCats || []
          };

          const nowIso = new Date().toISOString();
          for (const rowId of targetIds) {
            await supabase.from('ahrq_surveys').upsert({
              id: rowId,
              nama_rs: '_MASTER_CONFIG_',
              unit_kerja: rsName || validKey,
              jumlah_responden: 0,
              tanggal_input: nowIso,
              dimensi_scores: finalPayload
            });
          }
        } catch (e) {
          console.warn("Failed to save master unit to Supabase", e);
        }
      })();

      const timeoutPromise = new Promise<void>((r) => setTimeout(r, 2500));
      await Promise.race([saveTask, timeoutPromise]);
    } catch {}
  }
}

export interface BenchmarkRequest {
  id: string;
  requester_id: string;
  requester_name: string;
  requester_email?: string;
  target_id: string;
  target_name: string;
  target_email?: string;
  status: 'pending' | 'approved' | 'rejected' | 'revoked';
  requested_year: string;
  notes?: string;
  created_at: string;
  updated_at?: string;
  decided_at?: string;
  decided_by?: string;
  expires_at?: string;
  data_type?: string;
}

export interface BenchmarkAuditLog {
  id: string;
  requester_id: string;
  requester_name: string;
  target_id: string;
  target_name: string;
  action: 'created' | 'approved' | 'rejected' | 'revoked' | 'reactivated';
  action_label: string;
  timestamp: string;
  performed_by: string;
  notes?: string;
}

// Local memory / storage cache key fallbacks
const LOCAL_BENCHMARK_REQUESTS_KEY = 'ahrq_benchmark_requests_v1';
const LOCAL_BENCHMARK_AUDIT_LOGS_KEY = 'ahrq_benchmark_audit_logs_v1';
const APP_SETTINGS_BENCHMARK_REQUESTS_KEY = 'BENCHMARK_REQUESTS_V2';
const APP_SETTINGS_BENCHMARK_AUDIT_LOGS_KEY = 'BENCHMARK_AUDIT_LOGS_V2';

function buildNormalizedIdSet(primary?: string, extras?: Array<string | undefined | null>): Set<string> {
  const set = new Set<string>();
  const add = (val?: string | null) => {
    if (!val) return;
    const cleaned = String(val).trim().toLowerCase();
    if (cleaned && cleaned !== 'admin') {
      set.add(cleaned);
    }
  };
  add(primary);
  if (Array.isArray(extras)) {
    for (const v of extras) add(v);
  }
  return set;
}

export function matchesBenchmarkParty(
  partyId: string | undefined,
  partyName: string | undefined,
  identifiers: Array<string | undefined | null>
): boolean {
  const idSet = buildNormalizedIdSet(undefined, identifiers);
  if (idSet.size === 0) return false;
  const pid = (partyId || '').trim().toLowerCase();
  const pname = (partyName || '').trim().toLowerCase();
  if (pid && idSet.has(pid)) return true;
  if (pname && idSet.has(pname)) return true;

  // Normalized hospital name fallback (e.g. "RSUD Al-Mulk" <-> "UOBK RSUD AL-MULK")
  const normPartyName = normalizeHospitalKey(partyName);
  if (normPartyName.length >= 4) {
    for (const ident of idSet) {
      const normIdent = normalizeHospitalKey(ident);
      if (normIdent.length >= 4 && normIdent === normPartyName) {
        return true;
      }
    }
  }
  return false;
}

function normalizeBenchmarkStatus(raw?: any): BenchmarkRequest['status'] {
  const s = String(raw || 'pending').trim().toLowerCase();
  if (s === 'approved' || s === 'disetujui') return 'approved';
  if (s === 'rejected' || s === 'ditolak') return 'rejected';
  if (s === 'revoked' || s === 'dicabut') return 'revoked';
  return 'pending';
}

function mapToBenchmarkRequest(row: any): BenchmarkRequest {
  const createdAt = row?.created_at || new Date().toISOString();
  const parsedDate = new Date(createdAt);
  const fallbackYear = Number.isNaN(parsedDate.getTime())
    ? String(new Date().getFullYear())
    : String(parsedDate.getFullYear());

  return {
    id: String(row?.id || ''),
    requester_id: String(row?.requester_id || ''),
    requester_name: String(row?.requester_name || ''),
    requester_email: row?.requester_email || '',
    target_id: String(row?.target_id || ''),
    target_name: String(row?.target_name || ''),
    target_email: row?.target_email || '',
    status: normalizeBenchmarkStatus(row?.status),
    requested_year: String(row?.requested_year || row?.requestedYear || fallbackYear),
    notes: row?.notes ?? row?.reason ?? row?.rejection_reason ?? '',
    created_at: createdAt,
    updated_at: row?.updated_at || createdAt,
    decided_at: row?.decided_at || row?.approved_at || undefined,
    decided_by: row?.decided_by || undefined,
    expires_at: row?.expires_at || '1 Tahun (365 Hari)',
    data_type: row?.data_type || 'Kuesioner Budaya Keselamatan Pasien AHRQ SOPS® v2.0 (10 Dimensi)'
  };
}

function mapToBenchmarkAuditLog(row: any): BenchmarkAuditLog {
  return {
    id: String(row?.id || ''),
    requester_id: String(row?.requester_id || ''),
    requester_name: String(row?.requester_name || ''),
    target_id: String(row?.target_id || ''),
    target_name: String(row?.target_name || ''),
    action: (row?.action || 'created') as BenchmarkAuditLog['action'],
    action_label: String(row?.action_label || ''),
    timestamp: row?.timestamp || row?.created_at || new Date().toISOString(),
    performed_by: String(row?.performed_by || ''),
    notes: row?.notes ?? row?.reason ?? ''
  };
}

function extractMissingColumnFromError(error: any): string | null {
  const msg = String(error?.message || '');
  const pgrstMatch = msg.match(/Could not find the '([^']+)' column/i);
  if (pgrstMatch && pgrstMatch[1]) return pgrstMatch[1];
  const pgMatch = msg.match(/column\s+"([^"]+)"\s+of\s+relation/i);
  if (pgMatch && pgMatch[1]) return pgMatch[1];
  const pgGeneric = msg.match(/column\s+([a-zA-Z0-9_]+)\s+does not exist/i);
  if (pgGeneric && pgGeneric[1]) return pgGeneric[1];
  return null;
}

const CORE_BENCHMARK_REQ_COLS = new Set([
  'id',
  'requester_id',
  'requester_name',
  'target_id',
  'target_name',
  'status'
]);

const CORE_BENCHMARK_LOG_COLS = new Set([
  'id',
  'requester_id',
  'requester_name',
  'target_id',
  'target_name',
  'action',
  'action_label'
]);

// Direct uncached app_settings JSON reader/writer (avoids 5-min cache and avoids ON CONFLICT / tanggal_input constraints)
async function readAppSettingsJsonUncached(supabase: any, key: string): Promise<{ ok: boolean; value: any; error?: any }> {
  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', key)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      return { ok: false, value: null, error };
    }
    let val = data?.value ?? null;
    if (typeof val === 'string') {
      try {
        val = JSON.parse(val);
      } catch {}
    }
    return { ok: true, value: val };
  } catch (e) {
    return { ok: false, value: null, error: e };
  }
}

async function writeAppSettingsJsonDirect(supabase: any, key: string, value: any): Promise<{ ok: boolean; error?: any }> {
  const now = new Date().toISOString();
  try {
    const { data: existing, error: selErr } = await supabase
      .from('app_settings')
      .select('key')
      .eq('key', key)
      .limit(1);

    if (!selErr && Array.isArray(existing) && existing.length > 0) {
      const { error: updErr } = await supabase
        .from('app_settings')
        .update({ value, updated_at: now })
        .eq('key', key);
      if (!updErr) return { ok: true };
    }

    const { error: insErr } = await supabase
      .from('app_settings')
      .insert({ key, value, updated_at: now });
    if (!insErr) return { ok: true };

    const { error: fbErr } = await supabase
      .from('app_settings')
      .update({ value, updated_at: now })
      .eq('key', key);
    return { ok: !fbErr, error: fbErr || insErr };
  } catch (e) {
    return { ok: false, error: e };
  }
}

async function readAppSettingsBenchmarkRequests(
  supabase: any
): Promise<{ ok: boolean; requests: BenchmarkRequest[]; deletedIds: string[]; error?: any }> {
  const res = await readAppSettingsJsonUncached(supabase, APP_SETTINGS_BENCHMARK_REQUESTS_KEY);
  if (!res.ok) return { ok: false, requests: [], deletedIds: [], error: res.error };
  const rawRequests = Array.isArray(res.value?.requests) ? res.value.requests : [];
  const deletedIds = Array.isArray(res.value?.deletedIds) ? res.value.deletedIds.map(String) : [];
  return {
    ok: true,
    requests: rawRequests.filter((r: any) => r && r.id).map(mapToBenchmarkRequest),
    deletedIds
  };
}

async function writeAppSettingsBenchmarkRequests(
  supabase: any,
  requests: BenchmarkRequest[],
  deletedIds: string[] = []
): Promise<{ ok: boolean; error?: any }> {
  const cleanDeleted = Array.from(new Set(deletedIds)).slice(0, 150);
  return writeAppSettingsJsonDirect(supabase, APP_SETTINGS_BENCHMARK_REQUESTS_KEY, {
    requests,
    deletedIds: cleanDeleted,
    updated_at: new Date().toISOString()
  });
}

async function readAppSettingsBenchmarkAuditLogs(
  supabase: any
): Promise<{ ok: boolean; logs: BenchmarkAuditLog[]; error?: any }> {
  const res = await readAppSettingsJsonUncached(supabase, APP_SETTINGS_BENCHMARK_AUDIT_LOGS_KEY);
  if (!res.ok) return { ok: false, logs: [], error: res.error };
  const rawLogs = Array.isArray(res.value?.logs) ? res.value.logs : [];
  return {
    ok: true,
    logs: rawLogs.filter((l: any) => l && l.id).map(mapToBenchmarkAuditLog)
  };
}

async function writeAppSettingsBenchmarkAuditLogs(
  supabase: any,
  logs: BenchmarkAuditLog[]
): Promise<{ ok: boolean; error?: any }> {
  return writeAppSettingsJsonDirect(supabase, APP_SETTINGS_BENCHMARK_AUDIT_LOGS_KEY, {
    logs: logs.slice(0, 200),
    updated_at: new Date().toISOString()
  });
}

async function insertRowWithSchemaAdapt(
  supabase: any,
  table: 'benchmark_requests' | 'benchmark_audit_logs',
  payload: Record<string, any>
): Promise<{ ok: boolean; verifiedReadable: boolean; error?: any }> {
  const coreCols = table === 'benchmark_requests' ? CORE_BENCHMARK_REQ_COLS : CORE_BENCHMARK_LOG_COLS;
  const working: Record<string, any> = { ...payload };
  const stripped = new Set<string>();

  for (let attempt = 0; attempt < 8; attempt++) {
    // Use .select('id') to verify the inserted row is actually readable across sessions (catches SELECT RLS blocks)
    const { data, error } = await supabase.from(table).insert([working]).select('id');
    if (!error) {
      return { ok: true, verifiedReadable: Array.isArray(data) && data.length > 0 };
    }

    const missingCol = extractMissingColumnFromError(error);
    if (!missingCol || coreCols.has(missingCol) || stripped.has(missingCol)) {
      return { ok: false, verifiedReadable: false, error };
    }

    stripped.add(missingCol);
    // Remap common column aliases when table uses legacy schema naming
    if (missingCol === 'notes' && !stripped.has('reason') && !('reason' in working) && working.notes !== undefined) {
      working.reason = working.notes;
    }
    if (missingCol === 'decided_at' && !stripped.has('approved_at') && !('approved_at' in working) && working.decided_at !== undefined) {
      working.approved_at = working.decided_at;
    }
    delete working[missingCol];
  }

  return { ok: false, verifiedReadable: false, error: new Error(`Melebihi batas adaptasi skema untuk tabel ${table}`) };
}

async function updateBenchmarkRequestRowWithSchemaAdapt(
  supabase: any,
  requestId: string,
  payload: Record<string, any>
): Promise<{ ok: boolean; updatedRow: boolean; error?: any }> {
  const working: Record<string, any> = { ...payload };
  const stripped = new Set<string>();

  for (let attempt = 0; attempt < 8; attempt++) {
    const { data, error } = await supabase
      .from('benchmark_requests')
      .update(working)
      .eq('id', requestId)
      .select('id');

    if (!error) {
      return { ok: true, updatedRow: Array.isArray(data) && data.length > 0 };
    }

    const missingCol = extractMissingColumnFromError(error);
    if (!missingCol || missingCol === 'status' || stripped.has(missingCol)) {
      return { ok: false, updatedRow: false, error };
    }

    stripped.add(missingCol);
    if (missingCol === 'notes' && !stripped.has('reason') && !('reason' in working) && working.notes !== undefined) {
      working.reason = working.notes;
    }
    if (missingCol === 'decided_at' && !stripped.has('approved_at') && !('approved_at' in working) && working.decided_at !== undefined) {
      working.approved_at = working.decided_at;
    }
    delete working[missingCol];
  }

  return { ok: false, updatedRow: false, error: new Error('Melebihi batas adaptasi skema update benchmark_requests') };
}

async function readMasterBenchmarkRequests(supabase: any): Promise<{ ok: boolean; requests: BenchmarkRequest[]; error?: any }> {
  const { data: configRow, error } = await supabase
    .from('ahrq_surveys')
    .select('dimensi_scores')
    .eq('id', 'MASTER_BENCHMARK_REQUESTS')
    .maybeSingle();

  if (error) {
    return { ok: false, requests: [], error };
  }
  const rawList = configRow?.dimensi_scores && Array.isArray((configRow.dimensi_scores as any).requests)
    ? (configRow.dimensi_scores as any).requests
    : [];
  return {
    ok: true,
    requests: rawList.filter((r: any) => r && r.id).map(mapToBenchmarkRequest)
  };
}

async function writeMasterBenchmarkRequests(supabase: any, requests: BenchmarkRequest[]): Promise<{ ok: boolean; error?: any }> {
  const nowDate = new Date().toISOString().split('T')[0];
  const { error } = await supabase.from('ahrq_surveys').upsert({
    id: 'MASTER_BENCHMARK_REQUESTS',
    nama_rs: '_MASTER_CONFIG_',
    unit_kerja: 'BENCHMARK_REQUESTS',
    jumlah_responden: requests.length,
    tanggal_input: nowDate,
    dimensi_scores: { requests }
  });
  return { ok: !error, error };
}

async function readMasterBenchmarkAuditLogs(supabase: any): Promise<{ ok: boolean; logs: BenchmarkAuditLog[]; error?: any }> {
  const { data: configRow, error } = await supabase
    .from('ahrq_surveys')
    .select('dimensi_scores')
    .eq('id', 'MASTER_BENCHMARK_AUDIT_LOGS')
    .maybeSingle();

  if (error) {
    return { ok: false, logs: [], error };
  }
  const rawList = configRow?.dimensi_scores && Array.isArray((configRow.dimensi_scores as any).logs)
    ? (configRow.dimensi_scores as any).logs
    : [];
  return {
    ok: true,
    logs: rawList.filter((l: any) => l && l.id).map(mapToBenchmarkAuditLog)
  };
}

async function writeMasterBenchmarkAuditLogs(supabase: any, logs: BenchmarkAuditLog[]): Promise<{ ok: boolean; error?: any }> {
  const nowDate = new Date().toISOString().split('T')[0];
  const { error } = await supabase.from('ahrq_surveys').upsert({
    id: 'MASTER_BENCHMARK_AUDIT_LOGS',
    nama_rs: '_MASTER_CONFIG_',
    unit_kerja: 'BENCHMARK_AUDIT_LOGS',
    jumlah_responden: logs.length,
    tanggal_input: nowDate,
    dimensi_scores: { logs: logs.slice(0, 200) }
  });
  return { ok: !error, error };
}

export async function getRawBenchmarkAuditLogsInternal(_hospitalId?: string): Promise<BenchmarkAuditLog[]> {
  const supabase = getSupabaseClient();
  let supabaseReachable = false;
  const mergedMap = new Map<string, BenchmarkAuditLog>();

  if (supabase) {
    try {
      const [tableRes, appRes, masterRes] = await Promise.all([
        supabase
          .from('benchmark_audit_logs')
          .select('*')
          .order('timestamp', { ascending: false })
          .limit(100),
        readAppSettingsBenchmarkAuditLogs(supabase),
        readMasterBenchmarkAuditLogs(supabase)
      ]);

      if (!tableRes.error && Array.isArray(tableRes.data)) {
        supabaseReachable = true;
        for (const row of tableRes.data) {
          if (!row?.id) continue;
          mergedMap.set(String(row.id), mapToBenchmarkAuditLog(row));
        }
      }

      if (appRes.ok) {
        supabaseReachable = true;
        for (const log of appRes.logs) {
          if (!log.id) continue;
          if (!mergedMap.has(log.id)) {
            mergedMap.set(log.id, log);
          }
        }
      }

      if (masterRes.ok) {
        supabaseReachable = true;
        for (const log of masterRes.logs) {
          if (!log.id) continue;
          if (!mergedMap.has(log.id)) {
            mergedMap.set(log.id, log);
          }
        }
      }
    } catch (e) {
      console.warn("Failed to fetch benchmark audit logs from Supabase:", e);
    }
  }

  if (supabaseReachable) {
    const merged = Array.from(mergedMap.values()).sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(LOCAL_BENCHMARK_AUDIT_LOGS_KEY, JSON.stringify(merged));
      } catch {}
    }
    return merged;
  }

  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(LOCAL_BENCHMARK_AUDIT_LOGS_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed.map(mapToBenchmarkAuditLog);
        }
      }
    } catch (err) {
      console.warn("Failed reading benchmark_audit_logs from localStorage:", err);
    }
  }

  return [];
}

export async function getBenchmarkAuditLogs(
  hospitalId?: string,
  extraIdentifiers?: Array<string | undefined | null>
): Promise<BenchmarkAuditLog[]> {
  // PRIVACY MANDATE: Admin Utama ('admin') or unauthenticated calls MUST NOT access inter-hospital benchmark logs!
  if (!hospitalId || hospitalId === 'admin') {
    return [];
  }

  const identifiers = [hospitalId, ...(extraIdentifiers || [])];
  const logs = await getRawBenchmarkAuditLogsInternal(hospitalId);

  // Strict hospital privacy filter: only logs involving this hospital
  return logs.filter(l =>
    matchesBenchmarkParty(l.requester_id, l.requester_name, identifiers) ||
    matchesBenchmarkParty(l.target_id, l.target_name, identifiers)
  );
}

export async function addBenchmarkAuditLog(logData: Omit<BenchmarkAuditLog, 'id' | 'timestamp'>): Promise<BenchmarkAuditLog> {
  const newLog: BenchmarkAuditLog = {
    ...logData,
    id: `bm-log-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString()
  };

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const tableInsert = await insertRowWithSchemaAdapt(supabase, 'benchmark_audit_logs', newLog);
      const appRead = await readAppSettingsBenchmarkAuditLogs(supabase);
      const baseAppLogs = appRead.ok ? appRead.logs : [];
      const appWrite = await writeAppSettingsBenchmarkAuditLogs(
        supabase,
        [newLog, ...baseAppLogs.filter(l => l.id !== newLog.id)]
      );
      if (!tableInsert.verifiedReadable && !appWrite.ok) {
        const masterRes = await readMasterBenchmarkAuditLogs(supabase);
        const currentLogs = masterRes.ok ? masterRes.logs : [];
        const updated = [newLog, ...currentLogs.filter(l => l.id !== newLog.id)];
        await writeMasterBenchmarkAuditLogs(supabase, updated);
      }
    } catch (e) {
      console.warn("Error inserting benchmark_audit_log to Supabase:", e);
    }
  }

  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(LOCAL_BENCHMARK_AUDIT_LOGS_KEY);
      const currentLogs: BenchmarkAuditLog[] = stored ? JSON.parse(stored) : [];
      const updated = [newLog, ...currentLogs.filter(l => l.id !== newLog.id)].slice(0, 200);
      localStorage.setItem(LOCAL_BENCHMARK_AUDIT_LOGS_KEY, JSON.stringify(updated));
    } catch (err) {
      console.warn("Error saving benchmark_audit_log to localStorage:", err);
    }
  }

  return newLog;
}

export async function getRawBenchmarkRequestsInternal(_hospitalId?: string): Promise<BenchmarkRequest[]> {
  const supabase = getSupabaseClient();
  let supabaseReachable = false;
  const mergedMap = new Map<string, BenchmarkRequest>();
  const deletedSet = new Set<string>();

  if (supabase) {
    try {
      // Read ALL THREE stores in parallel to eliminate split-brain & RLS invisibility completely
      const [tableRes, appRes, masterRes] = await Promise.all([
        supabase
          .from('benchmark_requests')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(200),
        readAppSettingsBenchmarkRequests(supabase),
        readMasterBenchmarkRequests(supabase)
      ]);

      if (appRes.ok) {
        supabaseReachable = true;
        for (const delId of appRes.deletedIds) {
          deletedSet.add(delId);
        }
      }

      const upsertIntoMap = (req: BenchmarkRequest) => {
        if (!req.id || deletedSet.has(req.id)) return;
        const existing = mergedMap.get(req.id);
        if (!existing) {
          mergedMap.set(req.id, req);
          return;
        }
        const existingTs = new Date(existing.updated_at || existing.created_at).getTime() || 0;
        const incomingTs = new Date(req.updated_at || req.created_at).getTime() || 0;
        if (incomingTs > existingTs) {
          mergedMap.set(req.id, req);
        }
      };

      if (!tableRes.error && Array.isArray(tableRes.data)) {
        supabaseReachable = true;
        for (const row of tableRes.data) {
          if (row?.id) upsertIntoMap(mapToBenchmarkRequest(row));
        }
      }

      if (appRes.ok) {
        for (const req of appRes.requests) {
          upsertIntoMap(req);
        }
      }

      if (masterRes.ok) {
        supabaseReachable = true;
        for (const req of masterRes.requests) {
          upsertIntoMap(req);
        }
      }
    } catch (e) {
      console.warn("Failed to fetch benchmark requests from Supabase:", e);
    }
  }

  if (supabaseReachable) {
    const merged = Array.from(mergedMap.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(LOCAL_BENCHMARK_REQUESTS_KEY, JSON.stringify(merged));
      } catch {}
    }
    return merged;
  }

  // Offline fallback only when Supabase is unreachable
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(LOCAL_BENCHMARK_REQUESTS_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed.map(mapToBenchmarkRequest);
        }
      }
    } catch (err) {
      console.warn("Failed reading benchmark_requests from localStorage:", err);
    }
  }

  return [];
}

export async function getBenchmarkRequests(
  hospitalId?: string,
  extraIdentifiers?: Array<string | undefined | null>
): Promise<BenchmarkRequest[]> {
  // PRIVACY MANDATE: Admin Utama ('admin') or unauthenticated calls MUST NOT access inter-hospital benchmark requests!
  if (!hospitalId || hospitalId === 'admin') {
    return [];
  }

  const identifiers = [hospitalId, ...(extraIdentifiers || [])];
  const items = await getRawBenchmarkRequestsInternal(hospitalId);

  // Strict hospital privacy filter: only requests involving this hospital (matches id, username, or namaRs)
  return items.filter(r =>
    matchesBenchmarkParty(r.requester_id, r.requester_name, identifiers) ||
    matchesBenchmarkParty(r.target_id, r.target_name, identifiers)
  );
}

export async function createBenchmarkRequest(
  reqData: Omit<BenchmarkRequest, 'id' | 'created_at' | 'status'>
): Promise<BenchmarkRequest> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error("Koneksi Supabase belum terkonfigurasi. Permintaan benchmark tidak dapat dikirim.");
  }

  // Prevent duplicate active pending request for the same requester -> target pair
  const existingAll = await getRawBenchmarkRequestsInternal();
  const duplicatePending = existingAll.find(r =>
    r.status === 'pending' &&
    matchesBenchmarkParty(r.requester_id, r.requester_name, [reqData.requester_id, reqData.requester_name]) &&
    matchesBenchmarkParty(r.target_id, r.target_name, [reqData.target_id, reqData.target_name])
  );
  if (duplicatePending) {
    // Ensure the existing pending request is mirrored to app_settings so target RS always sees it
    const appRead = await readAppSettingsBenchmarkRequests(supabase);
    const existingApp = appRead.ok ? appRead.requests : [];
    if (!existingApp.some(r => r.id === duplicatePending.id)) {
      await writeAppSettingsBenchmarkRequests(
        supabase,
        [duplicatePending, ...existingApp],
        appRead.deletedIds.filter(id => id !== duplicatePending.id)
      );
    }
    return duplicatePending;
  }

  const now = new Date().toISOString();
  const newReq: BenchmarkRequest = {
    ...reqData,
    id: `bm-req-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    status: 'pending',
    data_type: reqData.data_type || 'Kuesioner Budaya Keselamatan Pasien AHRQ SOPS® v2.0 (10 Dimensi)',
    expires_at: reqData.expires_at || '1 Tahun (365 Hari)',
    created_at: now,
    updated_at: now
  };

  // 1. Try dedicated benchmark_requests table with automatic schema adaptation + read-back verification
  const tableInsert = await insertRowWithSchemaAdapt(supabase, 'benchmark_requests', newReq);

  // 2. ALWAYS mirror into app_settings (proven working cross-session store without RLS/schema issues)
  const appRead = await readAppSettingsBenchmarkRequests(supabase);
  const existingApp = appRead.ok ? appRead.requests : [];
  const nextAppRequests = [newReq, ...existingApp.filter(r => r.id !== newReq.id)];
  const appWrite = await writeAppSettingsBenchmarkRequests(
    supabase,
    nextAppRequests,
    appRead.deletedIds.filter(id => id !== newReq.id)
  );

  // 3. Also persist into ahrq_surveys MASTER_BENCHMARK_REQUESTS if neither dedicated table nor app_settings succeeded
  let masterWrite: { ok: boolean; error?: any } = { ok: false };
  if (!tableInsert.verifiedReadable || !appWrite.ok) {
    const masterRead = await readMasterBenchmarkRequests(supabase);
    const existingMaster = masterRead.ok ? masterRead.requests : [];
    const updatedMaster = [newReq, ...existingMaster.filter(r => r.id !== newReq.id)];
    masterWrite = await writeMasterBenchmarkRequests(supabase, updatedMaster);
  }

  if (!tableInsert.verifiedReadable && !appWrite.ok && !masterWrite.ok) {
    throw new Error(
      `Gagal menyimpan permintaan benchmark ke database Supabase: ${appWrite.error?.message || masterWrite.error?.message || tableInsert.error?.message || 'Kesalahan koneksi'}`
    );
  }

  // Update localStorage cache only AFTER server persistence succeeds
  if (typeof window !== 'undefined') {
    try {
      const updatedCache = [newReq, ...existingAll.filter(r => r.id !== newReq.id)];
      localStorage.setItem(LOCAL_BENCHMARK_REQUESTS_KEY, JSON.stringify(updatedCache));
    } catch (err) {
      console.warn("Error saving benchmark_request to localStorage:", err);
    }
  }

  // Write audit log (non-fatal)
  try {
    await addBenchmarkAuditLog({
      requester_id: newReq.requester_id,
      requester_name: newReq.requester_name,
      target_id: newReq.target_id,
      target_name: newReq.target_name,
      action: 'created',
      action_label: 'Permintaan Benchmark dibuat',
      performed_by: newReq.requester_name,
      notes: newReq.notes || 'Permintaan akses benchmark data baru dikirim'
    });
  } catch (logErr) {
    console.warn("Failed recording benchmark audit log:", logErr);
  }

  // Trigger real email notification via sendSystemEmail (non-fatal)
  if (newReq.target_email) {
    await sendBenchmarkEmailNotification(
      newReq.target_email,
      `Permintaan Benchmark Data dari ${newReq.requester_name}`,
      `Yth. Pimpinan / Penanggung Jawab ${newReq.target_name},\n\nRumah Sakit ${newReq.requester_name} telah mengirimkan permintaan izin benchmark data budaya keselamatan pasien untuk tahun ${newReq.requested_year}.\n\nSilakan masuk ke aplikasi Survei Budaya Keselamatan Pasien menggunakan akun rumah sakit Anda dan buka menu "Persetujuan Benchmark Data" untuk menyetujui atau menolak permintaan ini.`
    );
  }

  return newReq;
}

export async function updateBenchmarkRequestStatus(
  requestId: string,
  status: 'approved' | 'rejected' | 'revoked',
  decidedBy: string,
  notes?: string,
  actionOverride?: 'reactivated'
): Promise<BenchmarkRequest | null> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error("Koneksi Supabase belum terkonfigurasi.");
  }

  const now = new Date().toISOString();
  const currentRequests = await getRawBenchmarkRequestsInternal();
  const targetIndex = currentRequests.findIndex(r => r.id === requestId);
  if (targetIndex === -1) {
    throw new Error("Data permintaan benchmark tidak ditemukan di database.");
  }

  const updatedReq: BenchmarkRequest = {
    ...currentRequests[targetIndex],
    status,
    notes: notes !== undefined ? notes : currentRequests[targetIndex].notes,
    decided_at: now,
    decided_by: decidedBy,
    updated_at: now
  };
  currentRequests[targetIndex] = updatedReq;

  // 1. Update in benchmark_requests table if the row exists there
  const tableUpdate = await updateBenchmarkRequestRowWithSchemaAdapt(supabase, requestId, {
    status,
    notes: updatedReq.notes,
    decided_at: now,
    decided_by: decidedBy,
    updated_at: now
  });

  // 2. ALWAYS update in app_settings mirror store
  const appRead = await readAppSettingsBenchmarkRequests(supabase);
  const baseApp = appRead.ok ? appRead.requests : [];
  const existsInApp = baseApp.some(r => r.id === requestId);
  const nextApp = existsInApp
    ? baseApp.map(r => (r.id === requestId ? updatedReq : r))
    : [updatedReq, ...baseApp];
  const appWrite = await writeAppSettingsBenchmarkRequests(
    supabase,
    nextApp,
    appRead.deletedIds.filter(id => id !== requestId)
  );

  // 3. Also update MASTER_BENCHMARK_REQUESTS if it exists there OR if neither table nor app_settings succeeded
  const masterRead = await readMasterBenchmarkRequests(supabase);
  const existsInMaster = masterRead.ok && masterRead.requests.some(r => r.id === requestId);
  let masterWrite: { ok: boolean; error?: any } = { ok: false };

  if (existsInMaster || (!tableUpdate.updatedRow && !appWrite.ok)) {
    const baseMaster = masterRead.ok ? masterRead.requests : [];
    const nextMaster = existsInMaster
      ? baseMaster.map(r => (r.id === requestId ? updatedReq : r))
      : [updatedReq, ...baseMaster];
    masterWrite = await writeMasterBenchmarkRequests(supabase, nextMaster);
  }

  if (!tableUpdate.updatedRow && !appWrite.ok && !masterWrite.ok) {
    throw new Error(
      `Gagal memperbarui status benchmark di database Supabase: ${appWrite.error?.message || masterWrite.error?.message || tableUpdate.error?.message || 'Kesalahan koneksi'}`
    );
  }

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(LOCAL_BENCHMARK_REQUESTS_KEY, JSON.stringify(currentRequests));
    } catch (err) {
      console.warn("Failed saving updated benchmark_requests to localStorage:", err);
    }
  }

  const effectiveAction: BenchmarkAuditLog['action'] = actionOverride || status;
  const actionLabelMap: Record<string, string> = {
    approved: 'Benchmark disetujui',
    rejected: 'Benchmark ditolak',
    revoked: 'Benchmark dicabut',
    reactivated: 'Benchmark diaktifkan kembali'
  };

  try {
    await addBenchmarkAuditLog({
      requester_id: updatedReq.requester_id,
      requester_name: updatedReq.requester_name,
      target_id: updatedReq.target_id,
      target_name: updatedReq.target_name,
      action: effectiveAction,
      action_label: actionLabelMap[effectiveAction] || `Status diubah menjadi ${status}`,
      performed_by: decidedBy,
      notes: notes || `Keputusan status benchmark: ${status}`
    });
  } catch (logErr) {
    console.warn("Failed recording benchmark status audit log:", logErr);
  }

  if (updatedReq.requester_email) {
    const statusLabel = actionOverride === 'reactivated'
      ? 'Diaktifkan Kembali'
      : status === 'approved'
        ? 'Disetujui'
        : status === 'rejected'
          ? 'Ditolak'
          : 'Dicabut';
    await sendBenchmarkEmailNotification(
      updatedReq.requester_email,
      `Keputusan Permintaan Benchmark Data dari ${updatedReq.target_name}`,
      `Yth. Pimpinan / Penanggung Jawab ${updatedReq.requester_name},\n\nPermintaan benchmark data Anda kepada ${updatedReq.target_name} telah ${statusLabel.toUpperCase()} oleh ${decidedBy}.${notes ? `\nCatatan: ${notes}` : ''}\n\nSilakan masuk ke aplikasi untuk melihat detail perbandingan data budaya keselamatan pasien.`
    );
  }

  return updatedReq;
}

export async function deleteBenchmarkRequest(requestId: string, performedBy?: string): Promise<void> {
  const currentRequests = await getRawBenchmarkRequestsInternal();
  const targetReq = currentRequests.find(r => r.id === requestId);
  const filtered = currentRequests.filter(r => r.id !== requestId);

  const supabase = getSupabaseClient();
  if (supabase) {
    let tableDeleted = false;
    try {
      const { error } = await supabase
        .from('benchmark_requests')
        .delete()
        .eq('id', requestId);
      if (!error) tableDeleted = true;
    } catch (e) {
      console.warn("Failed deleting benchmark_request from table:", e);
    }

    // Remove from app_settings AND record deletedId tombstone so RLS-protected rows never resurrect
    let appDeleted = false;
    try {
      const appRead = await readAppSettingsBenchmarkRequests(supabase);
      const remainingApp = appRead.ok ? appRead.requests.filter(r => r.id !== requestId) : filtered;
      const nextDeletedIds = [requestId, ...(appRead.deletedIds || []).filter(id => id !== requestId)];
      const appWrite = await writeAppSettingsBenchmarkRequests(supabase, remainingApp, nextDeletedIds);
      appDeleted = appWrite.ok;
    } catch (e) {
      console.warn("Failed cleaning app_settings benchmark requests:", e);
    }

    try {
      const masterRead = await readMasterBenchmarkRequests(supabase);
      if (masterRead.ok && masterRead.requests.some(r => r.id === requestId)) {
        const remainingMaster = masterRead.requests.filter(r => r.id !== requestId);
        const masterWrite = await writeMasterBenchmarkRequests(supabase, remainingMaster);
        if (!masterWrite.ok && !tableDeleted && !appDeleted) {
          throw new Error(`Gagal menghapus riwayat benchmark di database Supabase: ${masterWrite.error?.message}`);
        }
      }
    } catch (e: any) {
      if (!tableDeleted && !appDeleted) {
        throw e;
      }
      console.warn("Failed cleaning MASTER_BENCHMARK_REQUESTS:", e);
    }
  }

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(LOCAL_BENCHMARK_REQUESTS_KEY, JSON.stringify(filtered));
    } catch (err) {
      console.warn("Failed saving deleted benchmark_requests to localStorage:", err);
    }
  }

  if (targetReq) {
    try {
      await addBenchmarkAuditLog({
        requester_id: targetReq.requester_id,
        requester_name: targetReq.requester_name,
        target_id: targetReq.target_id,
        target_name: targetReq.target_name,
        action: 'revoked',
        action_label: 'Riwayat Permintaan Benchmark dihapus',
        performed_by: performedBy || 'Rumah Sakit',
        notes: 'Catatan riwayat benchmark telah dihapus dari sistem'
      });
    } catch (logErr) {
      console.warn("Failed recording delete benchmark audit log:", logErr);
    }
  }
}

export interface PengesahanConfig {
  namaRs: string;
  logoRs?: string;
  kota: string;
  tanggalPengesahan: string;
  
  // Direktur Rumah Sakit
  direkturNama: string;
  direkturGelar?: string;
  direkturJabatan: string;
  direkturNipType?: 'NIP' | 'ID';
  direkturNip: string;
  
  // Penanggung Jawab Survei
  pjNama: string;
  pjGelar?: string;
  pjJabatan: string;
  pjNipType?: 'NIP' | 'ID';
  pjNip: string;
}

export const LOCAL_PENGESAHAN_KEY_PREFIX = 'ahrq_pengesahan_v1_';

export function getPengesahanConfigSync(hospitalIdOrUsername?: string, currentNamaRs?: string): PengesahanConfig {
  const defaultDate = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  const rawId = (hospitalIdOrUsername || '').trim();
  const cleanId = rawId.toLowerCase();
  const rawRs = (currentNamaRs || '').trim();
  const cleanRs = rawRs.toLowerCase();
  const normRs = normalizeHospitalKey(rawRs);

  // Clean any legacy global key from localStorage so it never contaminates other accounts
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(`${LOCAL_PENGESAHAN_KEY_PREFIX}global`);
    } catch {}
  }

  let foundConfig: PengesahanConfig | null = null;

  // 1. Check in-memory cached accounts
  const accounts = getCachedAccountsSync() || [];
  const matchedAcc = accounts.find((a: any) => {
    if (!a) return false;
    const aId = (a.id || '').toLowerCase();
    const aUser = (a.username || '').toLowerCase();
    const aRs = (a.namaRs || '').toLowerCase();
    const aNorm = normalizeHospitalKey(a.namaRs);
    return (
      (cleanId && (aId === cleanId || aUser === cleanId || aRs === cleanId)) ||
      (cleanRs && (aRs === cleanRs || (normRs && aNorm === normRs)))
    );
  });

  if (matchedAcc && matchedAcc.pengesahan_config) {
    const raw = matchedAcc.pengesahan_config;
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (parsed && (parsed.direkturNama || parsed.pjNama || parsed.namaRs)) {
      foundConfig = parsed;
    }
  }

  // 2. Check localStorage candidate keys strictly matching this hospital
  if (!foundConfig && typeof window !== 'undefined') {
    const candidates: string[] = [];
    if (rawId) candidates.push(rawId, cleanId);
    if (rawRs) candidates.push(rawRs, cleanRs);
    if (normRs) candidates.push(normRs);
    if (matchedAcc) {
      if (matchedAcc.id) candidates.push(matchedAcc.id, matchedAcc.id.toLowerCase());
      if (matchedAcc.username) candidates.push(matchedAcc.username, matchedAcc.username.toLowerCase());
      if (matchedAcc.namaRs) {
        candidates.push(matchedAcc.namaRs, matchedAcc.namaRs.toLowerCase());
        const normAcc = normalizeHospitalKey(matchedAcc.namaRs);
        if (normAcc) candidates.push(normAcc);
      }
    }

    for (const cand of candidates) {
      if (!cand || cand === 'default' || cand === 'global' || cand === 'all') continue;
      try {
        const stored = localStorage.getItem(`${LOCAL_PENGESAHAN_KEY_PREFIX}${cand}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && typeof parsed === 'object') {
            const cfgNorm = normalizeHospitalKey(parsed.namaRs);
            if (!normRs || !cfgNorm || cfgNorm === normRs || parsed.namaRs?.toLowerCase() === cleanRs) {
              foundConfig = parsed;
              break;
            }
          }
        }
      } catch {}
    }

    // 3. Scan localStorage keys for strict match by hospital name
    if (!foundConfig && (cleanRs || cleanId)) {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith(LOCAL_PENGESAHAN_KEY_PREFIX) && !key.endsWith('global')) {
            const raw = localStorage.getItem(key);
            if (raw) {
              try {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object' && parsed.namaRs) {
                  const cfgNorm = normalizeHospitalKey(parsed.namaRs);
                  const cfgLower = parsed.namaRs.toLowerCase().trim();
                  if (
                    (normRs && cfgNorm && cfgNorm === normRs) ||
                    (cleanRs && cfgLower === cleanRs)
                  ) {
                    foundConfig = parsed;
                    break;
                  }
                }
              } catch {}
            }
          }
        }
      } catch {}
    }
  }

  // Derive target hospital name
  let targetRsName = rawRs;
  if (!targetRsName && matchedAcc?.namaRs) {
    targetRsName = matchedAcc.namaRs;
  }
  if (!targetRsName && foundConfig?.namaRs) {
    targetRsName = foundConfig.namaRs;
  }
  if (!targetRsName || targetRsName === 'Semua Rumah Sakit') {
    targetRsName = 'Rumah Sakit';
  }

  return {
    namaRs: (foundConfig?.namaRs && foundConfig.namaRs.trim()) || targetRsName,
    logoRs: foundConfig?.logoRs || '',
    kota: foundConfig?.kota || 'Sukabumi',
    tanggalPengesahan: foundConfig?.tanggalPengesahan || defaultDate,
    
    direkturNama: foundConfig?.direkturNama || '',
    direkturGelar: (foundConfig?.direkturGelar !== undefined && foundConfig?.direkturGelar !== null) ? foundConfig.direkturGelar : '',
    direkturJabatan: foundConfig?.direkturJabatan || 'Direktur Utama Rumah Sakit',
    direkturNipType: foundConfig?.direkturNipType || 'NIP',
    direkturNip: foundConfig?.direkturNip || '',

    pjNama: foundConfig?.pjNama || '',
    pjGelar: (foundConfig?.pjGelar !== undefined && foundConfig?.pjGelar !== null) ? foundConfig.pjGelar : '',
    pjJabatan: foundConfig?.pjJabatan || 'Ketua Komite Mutu & Keselamatan Pasien',
    pjNipType: foundConfig?.pjNipType || 'NIP',
    pjNip: foundConfig?.pjNip || '',
  };
}

export async function getPengesahanConfig(hospitalIdOrUsername?: string, currentNamaRs?: string): Promise<PengesahanConfig> {
  const localConfig = getPengesahanConfigSync(hospitalIdOrUsername, currentNamaRs);
  const identifier = (hospitalIdOrUsername || 'default').toLowerCase().trim();
  const supabase = getSupabaseClient();
  if (!supabase || !identifier || identifier === 'default' || identifier === 'all') {
    return localConfig;
  }

  const normTarget = normalizeHospitalKey(currentNamaRs || hospitalIdOrUsername);
  const cleanRs = (currentNamaRs || '').toLowerCase().trim();

  const remotePromise = (async (): Promise<PengesahanConfig | null> => {
    try {
      // Resolve known account identifiers from cache so we query exact primary keys (no .limit(50) truncation!)
      const rawId = (hospitalIdOrUsername || '').trim();
      const cachedAccounts = getCachedAccountsSync() || [];
      const matchedAcc = cachedAccounts.find((a: any) => {
        if (!a) return false;
        const aId = (a.id || '').toLowerCase();
        const aUser = (a.username || '').toLowerCase();
        const aRs = (a.namaRs || '').toLowerCase();
        const aNorm = normalizeHospitalKey(a.namaRs);
        return (
          (identifier && (aId === identifier || aUser === identifier)) ||
          (cleanRs && (aRs === cleanRs || (normTarget && aNorm === normTarget)))
        );
      });

      const candidateKeyParts = Array.from(
        new Set(
          [
            matchedAcc?.id ? String(matchedAcc.id).trim().toLowerCase() : '',
            matchedAcc?.username ? String(matchedAcc.username).trim().toLowerCase() : '',
            identifier,
            rawId,
            normTarget
          ].filter(k => Boolean(k) && !['default', 'global', 'all'].includes(k.toLowerCase()))
        )
      );
      const candidateRowIds = candidateKeyParts.map(k => `PENGESAHAN_${k}`);

      // 1. Direct indexed primary-key lookup in ahrq_surveys (scales to unlimited hospitals without .limit(50))
      if (candidateRowIds.length > 0) {
        const { data: directRows, error: dErr } = await supabase
          .from('ahrq_surveys')
          .select('id, nama_rs, dimensi_scores')
          .in('id', candidateRowIds);

        if (!dErr && directRows && directRows.length > 0) {
          for (const cid of candidateRowIds) {
            const hit = directRows.find((r: any) => (r.id || '').toLowerCase() === cid.toLowerCase());
            if (hit && (hit.dimensi_scores as any)?.pengesahan) {
              return (hit.dimensi_scores as any).pengesahan;
            }
          }
        }
      }

      // 1b. Secondary targeted name query if exact ID lookup missed (still scoped strictly to this RS)
      if (cleanRs) {
        const { data: nameRows, error: nErr } = await supabase
          .from('ahrq_surveys')
          .select('id, nama_rs, dimensi_scores')
          .eq('unit_kerja', 'PENGESAHAN_CONFIG')
          .ilike('nama_rs', cleanRs)
          .limit(5);

        if (!nErr && nameRows && nameRows.length > 0) {
          const hit = nameRows.find((r: any) => (r.dimensi_scores as any)?.pengesahan);
          if (hit) {
            return (hit.dimensi_scores as any).pengesahan;
          }
        }
      }

      // 2. Fallback check hospital_accounts (supports both text IDs like 'rs_...' and UUIDs without fragile regex)
      try {
        let accRow: any = null;
        if (rawId && !['default', 'global', 'all'].includes(identifier)) {
          try {
            const { data: byId } = await supabase
              .from('hospital_accounts')
              .select('id, username, nama_rs, pengesahan_config')
              .eq('id', rawId)
              .limit(1);
            if (byId && byId.length > 0) accRow = byId[0];
          } catch {}

          if (!accRow) {
            const { data: byUser } = await supabase
              .from('hospital_accounts')
              .select('id, username, nama_rs, pengesahan_config')
              .ilike('username', rawId)
              .limit(1);
            if (byUser && byUser.length > 0) accRow = byUser[0];
          }
        }

        if (!accRow && currentNamaRs) {
          const { data: byName } = await supabase
            .from('hospital_accounts')
            .select('id, username, nama_rs, pengesahan_config')
            .ilike('nama_rs', currentNamaRs)
            .limit(1);
          if (byName && byName.length > 0) accRow = byName[0];
        }

        if (accRow && accRow.pengesahan_config) {
          const parsed = typeof accRow.pengesahan_config === 'string'
            ? JSON.parse(accRow.pengesahan_config)
            : accRow.pengesahan_config;
          if (parsed) return parsed;
        }
      } catch {}
    } catch (e) {
      console.warn("Remote pengesahan fetch warning:", e);
    }
    return null;
  })();

  const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500));

  try {
    const remoteResult = await Promise.race([remotePromise, timeoutPromise]);
    if (remoteResult && typeof window !== 'undefined') {
      try {
        localStorage.setItem(`${LOCAL_PENGESAHAN_KEY_PREFIX}${identifier}`, JSON.stringify(remoteResult));
        if (normTarget) {
          localStorage.setItem(`${LOCAL_PENGESAHAN_KEY_PREFIX}${normTarget}`, JSON.stringify(remoteResult));
        }
        if (remoteResult.namaRs) {
          localStorage.setItem(`${LOCAL_PENGESAHAN_KEY_PREFIX}${remoteResult.namaRs.toLowerCase().trim()}`, JSON.stringify(remoteResult));
          const normRemote = normalizeHospitalKey(remoteResult.namaRs);
          if (normRemote) {
            localStorage.setItem(`${LOCAL_PENGESAHAN_KEY_PREFIX}${normRemote}`, JSON.stringify(remoteResult));
          }
        }
      } catch {}
      return {
        namaRs: remoteResult.namaRs || localConfig.namaRs,
        logoRs: remoteResult.logoRs || localConfig.logoRs,
        kota: remoteResult.kota || localConfig.kota,
        tanggalPengesahan: remoteResult.tanggalPengesahan || localConfig.tanggalPengesahan,
        direkturNama: remoteResult.direkturNama || localConfig.direkturNama,
        direkturGelar: (remoteResult.direkturGelar !== undefined && remoteResult.direkturGelar !== null) ? remoteResult.direkturGelar : localConfig.direkturGelar,
        direkturJabatan: remoteResult.direkturJabatan || localConfig.direkturJabatan,
        direkturNipType: remoteResult.direkturNipType || localConfig.direkturNipType,
        direkturNip: remoteResult.direkturNip || localConfig.direkturNip,
        pjNama: remoteResult.pjNama || localConfig.pjNama,
        pjGelar: (remoteResult.pjGelar !== undefined && remoteResult.pjGelar !== null) ? remoteResult.pjGelar : localConfig.pjGelar,
        pjJabatan: remoteResult.pjJabatan || localConfig.pjJabatan,
        pjNipType: remoteResult.pjNipType || localConfig.pjNipType,
        pjNip: remoteResult.pjNip || localConfig.pjNip,
      };
    }
  } catch (err) {
    console.warn("Race pengesahan error:", err);
  }

  return localConfig;
}

export async function savePengesahanConfig(hospitalIdOrUsername: string, config: PengesahanConfig, currentNamaRs?: string): Promise<void> {
  const rawId = (hospitalIdOrUsername || 'default').trim();
  const cleanId = rawId.toLowerCase();
  const nowIso = new Date().toISOString();
  const normKey = normalizeHospitalKey(config.namaRs || currentNamaRs || cleanId);

  // 1. Immediately save to localStorage across all relevant specific keys
  if (typeof window !== 'undefined' && cleanId !== 'default') {
    try {
      localStorage.setItem(`${LOCAL_PENGESAHAN_KEY_PREFIX}${cleanId}`, JSON.stringify(config));
      if (rawId !== cleanId) {
        localStorage.setItem(`${LOCAL_PENGESAHAN_KEY_PREFIX}${rawId}`, JSON.stringify(config));
      }
      if (normKey) {
        localStorage.setItem(`${LOCAL_PENGESAHAN_KEY_PREFIX}${normKey}`, JSON.stringify(config));
      }
      if (config.namaRs) {
        localStorage.setItem(`${LOCAL_PENGESAHAN_KEY_PREFIX}${config.namaRs.toLowerCase().trim()}`, JSON.stringify(config));
        localStorage.setItem(`${LOCAL_PENGESAHAN_KEY_PREFIX}${config.namaRs.trim()}`, JSON.stringify(config));
      }
      if (currentNamaRs) {
        localStorage.setItem(`${LOCAL_PENGESAHAN_KEY_PREFIX}${currentNamaRs.toLowerCase().trim()}`, JSON.stringify(config));
        const normCurrent = normalizeHospitalKey(currentNamaRs);
        if (normCurrent) {
          localStorage.setItem(`${LOCAL_PENGESAHAN_KEY_PREFIX}${normCurrent}`, JSON.stringify(config));
        }
      }
      // Never store global key to prevent cross-contamination
      localStorage.removeItem(`${LOCAL_PENGESAHAN_KEY_PREFIX}global`);
    } catch (e) {
      console.warn("Error saving pengesahan config to localStorage:", e);
    }
  }

  // 2. Broadcast event so open tabs immediately get the updated config
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('pengesahan_updated', { detail: config }));
    } catch {}
  }

  // 3. Update in-memory account cache if available
  const accounts = getCachedAccountsSync() || [];
  const matchedAcc = accounts.find((a: any) => {
    if (!a) return false;
    const aId = (a.id || '').toLowerCase();
    const aUser = (a.username || '').toLowerCase();
    const aRs = (a.namaRs || '').toLowerCase();
    const aNorm = normalizeHospitalKey(a.namaRs);
    return (
      (cleanId && (aId === cleanId || aUser === cleanId || aRs === cleanId)) ||
      (normKey && aNorm === normKey) ||
      (config.namaRs && aRs === config.namaRs.toLowerCase().trim())
    );
  });
  if (matchedAcc) {
    matchedAcc.pengesahan_config = config;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(`${LOCAL_PENGESAHAN_KEY_PREFIX}${matchedAcc.id}`, JSON.stringify(config));
        localStorage.setItem(`${LOCAL_PENGESAHAN_KEY_PREFIX}${matchedAcc.username.toLowerCase()}`, JSON.stringify(config));
      } catch {}
    }
  }

  // 4. Save to Supabase (robust & independent)
  const supabase = getSupabaseClient();
  if (supabase && cleanId && cleanId !== 'default') {
    const savePromise = (async () => {
      // A) Primary: Upsert to ahrq_surveys fallback table under immutable ID, username, and normalized key
      try {
        const upsertRowIds = Array.from(
          new Set(
            [
              matchedAcc?.id ? `PENGESAHAN_${String(matchedAcc.id).trim().toLowerCase()}` : '',
              matchedAcc?.username ? `PENGESAHAN_${String(matchedAcc.username).trim().toLowerCase()}` : '',
              `PENGESAHAN_${cleanId}`,
              normKey ? `PENGESAHAN_${normKey}` : ''
            ].filter(Boolean)
          )
        );

        for (const rId of upsertRowIds) {
          await supabase.from('ahrq_surveys').upsert({
            id: rId,
            nama_rs: config.namaRs || currentNamaRs || '_CONFIG_',
            unit_kerja: 'PENGESAHAN_CONFIG',
            jumlah_responden: 0,
            tanggal_input: nowIso.split('T')[0],
            created_at: nowIso,
            dimensi_scores: { pengesahan: config }
          });
        }
      } catch (errSurveys) {
        console.warn("ahrq_surveys pengesahan upsert error:", errSurveys);
      }

      // B) Secondary: Update hospital_accounts safely (works for text IDs like 'rs_...', UUIDs, and usernames)
      try {
        const updatePayload = {
          pengesahan_config: config,
          updated_at: nowIso
        };
        const targetAccId = matchedAcc?.id || rawId;
        let updated = false;

        if (targetAccId && !['default', 'global', 'all'].includes(String(targetAccId).toLowerCase())) {
          try {
            const { data: resById, error: errById } = await supabase
              .from('hospital_accounts')
              .update(updatePayload)
              .eq('id', targetAccId)
              .select('id');
            if (!errById && resById && resById.length > 0) updated = true;
          } catch {}
        }

        if (!updated && cleanId && !['default', 'global', 'all'].includes(cleanId)) {
          const { data: resByUser, error: errByUser } = await supabase
            .from('hospital_accounts')
            .update(updatePayload)
            .ilike('username', rawId)
            .select('id');
          if (!errByUser && resByUser && resByUser.length > 0) updated = true;
        }

        if (!updated && (currentNamaRs || config.namaRs)) {
          await supabase
            .from('hospital_accounts')
            .update(updatePayload)
            .ilike('nama_rs', currentNamaRs || config.namaRs);
        }
      } catch (errAcc) {
        // Safe to ignore if column does not exist
      }
    })();

    const timeoutPromise = new Promise<void>((r) => setTimeout(r, 2500));
    try {
      await Promise.race([savePromise, timeoutPromise]);
    } catch {}
  }

  triggerGdriveRealtimeSync();
}

export async function sendBenchmarkEmailNotification(to: string, subject: string, body: string): Promise<void> {
  if (!to || !to.includes('@')) return;
  try {
    await sendSystemEmail(to.trim(), subject, body, 'notification');
  } catch (e) {
    console.warn(`[BENCHMARK EMAIL NOTIFICATION] Gagal mengirim email ke ${to}:`, e);
  }
}

function extractAccountEmail(account: any): string {
  if (!account || typeof account !== 'object') return '';
  let email = (
    account.email_rs || 
    account.emailRs || 
    account.email || 
    account.email_kontak || 
    account.kontak_email || 
    account.email_pic || 
    account.email_admin || 
    ''
  ).toString().trim();

  if (!email || !email.includes('@')) {
    for (const val of Object.values(account)) {
      if (typeof val === 'string' && val.includes('@')) {
        const match = val.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
        if (match && match[1]) {
          email = match[1].trim();
          break;
        }
      }
    }
  }
  return email;
}

function findHospitalAccountByIdentifier(accounts: HospitalAccount[], identifier: string): HospitalAccount | null {
  if (!accounts || accounts.length === 0) return null;
  const search = identifier.toLowerCase().trim();
  const cleanSearch = search.replace(/[\s\-_.]/g, '');

  // 1. Direct match
  const exact = accounts.find(a => {
    const u = (a.username || '').toLowerCase().trim();
    const e = extractAccountEmail(a).toLowerCase().trim();
    const k = (a.kodeRs || '').toLowerCase().trim();
    const n = (a.namaRs || '').toLowerCase().trim();
    const id = (a.id || '').toLowerCase().trim();
    return u === search || e === search || k === search || n === search || id === search;
  });

  if (exact) return exact;

  // 2. Normalized match (ignoring whitespace and symbols)
  if (cleanSearch.length >= 3) {
    const fuzzy = accounts.find(a => {
      const u = (a.username || '').toLowerCase().replace(/[\s\-_.]/g, '');
      const e = extractAccountEmail(a).toLowerCase().replace(/[\s\-_.]/g, '');
      const k = (a.kodeRs || '').toLowerCase().replace(/[\s\-_.]/g, '');
      const n = (a.namaRs || '').toLowerCase().replace(/[\s\-_.]/g, '');
      return (
        u === cleanSearch ||
        e === cleanSearch ||
        k === cleanSearch ||
        n === cleanSearch ||
        (n.length > 5 && (n.includes(cleanSearch) || cleanSearch.includes(n)))
      );
    });
    if (fuzzy) return fuzzy;
  }

  return null;
}

export async function requestHospitalPasswordReset(identifier: string): Promise<{ message: string, emailHint?: string }> {
  const cleanId = (identifier || '').trim();
  if (!cleanId) {
    throw new Error('Silakan masukkan Username, Email, atau Kode Rumah Sakit terdaftar.');
  }

  // 1. First attempt: Dedicated Server-Side API Endpoint
  try {
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'request_otp', identifier: cleanId })
    });
    
    const text = await res.text();
    let data: any = {};
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }

    if (res.ok && data.success) {
      return { message: data.message, emailHint: data.emailHint };
    }
    if (!res.ok && data.error) {
      throw new Error(data.error);
    }
  } catch (apiErr: any) {
    if (apiErr.message && !apiErr.message.includes('fetch') && !apiErr.message.includes('NetworkError') && !apiErr.message.includes('Failed to fetch')) {
      throw apiErr;
    }
    console.warn("API reset-password route unavailable or offline, executing direct database fallback:", apiErr);
  }

  // 2. Fallback: Direct Database Execution
  const accounts = await getHospitalAccounts();
  const account = findHospitalAccountByIdentifier(accounts, cleanId);

  if (!account) {
    throw new Error('Akun dengan username, email, atau nama RS tersebut tidak ditemukan dalam sistem.');
  }

  const registeredEmail = extractAccountEmail(account);
  if (!registeredEmail || !registeredEmail.includes('@')) {
    throw new Error(`Akun "${account.namaRs || account.username}" belum memiliki alamat email terdaftar di database. Silakan hubungi Administrator.`);
  }

  // Generate 6 digit code
  const token = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = Date.now() + 15 * 60 * 1000; // 15 mins

  const supabase = getSupabaseClient();
  if (supabase) {
    const tokenPayload = { 
      token, 
      expiresAt, 
      accountId: account.id, 
      username: account.username, 
      email: registeredEmail,
      createdAt: new Date().toISOString()
    };
    
    // Save to app_settings
    try {
      await setAppSetting(supabase, `PWDRESET_${account.id}`, JSON.stringify(tokenPayload));
    } catch (e) {
      console.warn("Error saving reset token to app_settings", e);
    }

    // Save to ahrq_surveys
    try {
      await supabase.from('ahrq_surveys').upsert({
        id: `PWDRESET_${account.id}`,
        nama_rs: account.namaRs || 'RESET',
        unit_kerja: 'PASSWORD_RESET',
        jumlah_responden: 0,
        tanggal_input: new Date().toISOString().split('T')[0],
        dimensi_scores: tokenPayload
      });
    } catch (e) {
      console.warn("Error saving reset token to ahrq_surveys", e);
    }
  }

  // Store in client session storage as local fallback
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(`sops_otp_${account.id}`, JSON.stringify({ token, expiresAt, accountId: account.id }));
      sessionStorage.setItem(`sops_otp_${account.username.toLowerCase()}`, JSON.stringify({ token, expiresAt, accountId: account.id }));
    } catch (e) { /* ignore */ }
  }
  
  const body = `Halo ${account.namaRs},

Permintaan reset password telah diterima untuk akun username: ${account.username}.
Kode Verifikasi (OTP) Anda: ${token}

Kode ini berlaku selama 15 menit. Jika Anda tidak merasa meminta reset password, abaikan email ini.`;

  await sendSystemEmail(registeredEmail, `[KODE OTP] Reset Password - ${account.namaRs}`, body, 'password_reset');
  
  const [name, domain] = registeredEmail.split('@');
  const visibleCount = Math.min(3, Math.max(1, Math.floor(name.length / 2)));
  const maskedEmail = `${name.substring(0, visibleCount)}***@${domain || ''}`;

  return { 
    message: `Kode verifikasi OTP 6 digit telah diproses untuk alamat email terdaftar (${maskedEmail}). Periksa Kotak Masuk atau folder Spam.`, 
    emailHint: maskedEmail 
  };
}

export async function verifyResetTokenAndResetPassword(identifier: string, token: string, newPassword: string): Promise<{ success: boolean, message: string }> {
  const cleanId = (identifier || '').trim();
  const cleanToken = (token || '').trim();

  if (!cleanId || !cleanToken || !newPassword) {
    throw new Error('Semua data (identitas akun, kode OTP, password baru) wajib diisi.');
  }

  if (newPassword.length < 8) {
    throw new Error('Password baru minimal 8 karakter.');
  }

  // 1. First attempt: Server-Side API
  try {
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const res = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'verify_and_reset',
        identifier: cleanId,
        token: cleanToken,
        newPassword
      })
    });
    
    const text = await res.text();
    let data: any = {};
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }

    if (res.ok && data.success) {
      return { success: true, message: data.message };
    }
    if (!res.ok && data.error) {
      throw new Error(data.error);
    }
  } catch (apiErr: any) {
    if (apiErr.message && !apiErr.message.includes('fetch') && !apiErr.message.includes('NetworkError') && !apiErr.message.includes('Failed to fetch')) {
      throw apiErr;
    }
    console.warn("API verify route unavailable, executing direct fallback:", apiErr);
  }

  // 2. Fallback: Direct Database Execution
  const accounts = await getHospitalAccounts();
  const account = findHospitalAccountByIdentifier(accounts, cleanId);

  if (!account) {
    throw new Error('Akun rumah sakit tidak ditemukan.');
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Sistem database tidak tersedia.');
  }

  let storedTokenData: any = null;

  // Check app_settings
  try {
    const settingVal = await getAppSetting(supabase, `PWDRESET_${account.id}`);
    if (settingVal) {
      storedTokenData = typeof settingVal === 'string'
        ? JSON.parse(settingVal)
        : settingVal;
    }
  } catch (e) {
    console.warn("Read app_settings fallback:", e);
  }

  // Check ahrq_surveys
  if (!storedTokenData) {
    try {
      const { data, error } = await supabase.from('ahrq_surveys').select('dimensi_scores').eq('id', `PWDRESET_${account.id}`).maybeSingle();
      if (data && data.dimensi_scores) {
        storedTokenData = typeof data.dimensi_scores === 'string'
          ? JSON.parse(data.dimensi_scores)
          : data.dimensi_scores;
      }
    } catch (e) {
      console.warn("Read ahrq_surveys fallback:", e);
    }
  }

  // Check sessionStorage fallback
  if (!storedTokenData && typeof window !== 'undefined') {
    try {
      const sess = sessionStorage.getItem(`sops_otp_${account.id}`) || sessionStorage.getItem(`sops_otp_${account.username.toLowerCase()}`);
      if (sess) {
        storedTokenData = JSON.parse(sess);
      }
    } catch (e) { /* ignore */ }
  }

  if (!storedTokenData || !storedTokenData.token) {
    throw new Error('Kode token tidak ditemukan atau belum pernah diminta. Silakan minta kode verifikasi baru.');
  }

  if (storedTokenData.token.toString().trim() !== cleanToken) {
    throw new Error('Kode verifikasi OTP salah atau tidak cocok. Periksa kembali email Anda.');
  }
  if (Date.now() > storedTokenData.expiresAt) {
    throw new Error('Kode verifikasi OTP sudah kadaluarsa (lebih dari 15 menit). Silakan minta kode baru.');
  }

  await updateHospitalProfile(account.id, { password: newPassword });

  // Delete the token so it can't be reused
  try {
    await deleteAppSetting(supabase, `PWDRESET_${account.id}`);
  } catch (e) { /* ignore */ }
  try {
    await supabase.from('ahrq_surveys').delete().eq('id', `PWDRESET_${account.id}`);
  } catch (e) { /* ignore */ }
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.removeItem(`sops_otp_${account.id}`);
      sessionStorage.removeItem(`sops_otp_${account.username.toLowerCase()}`);
    } catch (e) { /* ignore */ }
  }
  
  try {
    await addAccountAuditLog({
      hospital_id: account.id,
      hospital_name: account.namaRs,
      action: 'password_reset',
      action_label: 'Password Reset',
      performed_by: account.username,
      reason: 'Password direset menggunakan verifikasi kode OTP Email terdaftar'
    });
  } catch(e) {
    console.warn("Failed to log password reset", e);
  }

  return { success: true, message: 'Password akun rumah sakit berhasil diperbarui. Silakan login dengan password baru.' };
}






// ==========================================
// REALTIME GOOGLE DRIVE DIRECT SYNC (G:\My Drive)
// ==========================================
let gdriveSyncTimer: any = null;
export function triggerGdriveRealtimeSync() {
  if (typeof window === "undefined") return;
  if (gdriveSyncTimer) clearTimeout(gdriveSyncTimer);
  gdriveSyncTimer = setTimeout(async () => {
    try {
      await fetch("/api/backup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-ahrq-backup-client": "realtime-sync"
        },
        body: JSON.stringify({ action: "realtime_sync" })
      });
    } catch (err) {
      console.warn("Realtime Google Drive sync notification skipped:", err);
    }
  }, 1200);
}

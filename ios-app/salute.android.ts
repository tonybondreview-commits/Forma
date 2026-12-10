// Android: lettura da Health Connect (Pixel e altri telefoni con Android 14+)
import {
  SdkAvailabilityStatus,
  aggregateGroupByPeriod,
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  insertRecords,
  readRecords,
  requestPermission,
} from 'react-native-health-connect';
import { GIORNI, type Giorno, chiave, inizioGiorno } from './salute-comune';

const LETTURA = ['Steps', 'ActiveCaloriesBurned', 'Distance', 'HeartRate', 'RestingHeartRate', 'SleepSession', 'Weight'] as const;
const PERMESSI: any[] = [
  ...LETTURA.map((recordType) => ({ accessType: 'read', recordType })),
  { accessType: 'write', recordType: 'Weight' },
];

let pronto = false;
async function avvia() {
  if (pronto) return true;
  const st = await getSdkStatus();
  if (st !== SdkAvailabilityStatus.SDK_AVAILABLE) return false;
  pronto = await initialize();
  return pronto;
}

export async function disponibile() {
  try {
    return await avvia();
  } catch {
    return false;
  }
}

export async function chiediPermessi() {
  if (!(await avvia())) return false;
  const giaDati = await getGrantedPermissions().catch(() => [] as any[]);
  const manca = PERMESSI.filter(
    (p) => !giaDati.some((g: any) => g.recordType === p.recordType && g.accessType === p.accessType),
  );
  if (!manca.length) return true;
  const ok = await requestPermission(PERMESSI);
  if (!ok.length) throw new Error('Permessi di Health Connect non concessi');
  return true;
}

const periodo = (start: Date) => ({
  timeRangeFilter: { operator: 'between' as const, startTime: start.toISOString(), endTime: new Date().toISOString() },
});

async function perGiorno(recordType: any, campo: (r: any) => number | null | undefined, start: Date) {
  const out: Record<string, number> = {};
  try {
    const res: any[] = await aggregateGroupByPeriod({
      recordType,
      ...periodo(start),
      timeRangeSlicer: { period: 'DAYS', length: 1 },
    } as any);
    for (const b of res) {
      const v = campo(b.result);
      if (v != null && v > 0) out[chiave(new Date(b.startTime))] = v;
    }
  } catch (e) {}
  return out;
}

async function tutti(recordType: any, start: Date) {
  const out: any[] = [];
  let pageToken: string | undefined;
  try {
    do {
      const r: any = await readRecords(recordType, { ...periodo(start), pageToken } as any);
      out.push(...(r.records || []));
      pageToken = r.pageToken || undefined;
    } while (pageToken && out.length < 20000);
  } catch (e) {}
  return out;
}

export async function leggiSalute(): Promise<Giorno[]> {
  const start = inizioGiorno(-(GIORNI - 1));
  const [p, k, km, fcMed, battiti, riposo, notti, pesi] = await Promise.all([
    perGiorno('Steps', (r) => r?.COUNT_TOTAL, start),
    perGiorno('ActiveCaloriesBurned', (r) => r?.ACTIVE_CALORIES_TOTAL?.inKilocalories, start),
    perGiorno('Distance', (r) => r?.DISTANCE?.inKilometers, start),
    perGiorno('HeartRate', (r) => r?.BPM_AVG, start),
    tutti('HeartRate', start),
    tutti('RestingHeartRate', start),
    tutti('SleepSession', new Date(start.getTime() - 12 * 3600e3)),
    tutti('Weight', start),
  ]);

  // Ultimo battito di ogni giorno
  const ultimo: Record<string, { t: number; v: number }> = {};
  for (const r of battiti)
    for (const s of r.samples || []) {
      const t = new Date(s.time).getTime();
      const d = chiave(new Date(t));
      if (!ultimo[d] || t > ultimo[d].t) ultimo[d] = { t, v: s.beatsPerMinute };
    }
  const rip: Record<string, number> = {};
  for (const r of riposo) rip[chiave(new Date(r.time))] = r.beatsPerMinute;

  // Sonno: escluse le fasi da sveglio (1 sveglio, 3 fuori dal letto, 7 sveglio a letto); conta per il giorno del risveglio
  const sonno: Record<string, number> = {};
  for (const n of notti) {
    const fine = new Date(n.endTime);
    let ms = fine.getTime() - new Date(n.startTime).getTime();
    if (Array.isArray(n.stages) && n.stages.length) {
      ms = n.stages
        .filter((s: any) => ![1, 3, 7].includes(Number(s.stage)))
        .reduce((a: number, s: any) => a + (new Date(s.endTime).getTime() - new Date(s.startTime).getTime()), 0);
    }
    const d = chiave(fine);
    sonno[d] = (sonno[d] || 0) + ms / 3600e3;
  }

  const peso: Record<string, number> = {};
  for (const w of pesi.sort((a, b) => +new Date(a.time) - +new Date(b.time)))
    peso[chiave(new Date(w.time))] = Math.round(w.weight.inKilograms * 10) / 10;

  const giorni: Giorno[] = [];
  for (let i = 0; i < GIORNI; i++) {
    const d = chiave(inizioGiorno(-(GIORNI - 1) + i));
    const g: Giorno = { data: d };
    if (p[d]) g.passi = Math.round(p[d]);
    if (k[d]) g.kcal = Math.round(k[d]);
    if (km[d]) g.km = Math.round(km[d] * 10) / 10;
    if (ultimo[d]) g.fc = Math.round(ultimo[d].v);
    if (fcMed[d]) g.fcMedia = Math.round(fcMed[d]);
    if (rip[d]) g.fcRiposo = Math.round(rip[d]);
    if (sonno[d]) g.sonno = Math.round(sonno[d] * 10) / 10;
    if (peso[d]) g.peso = peso[d];
    if (Object.keys(g).length > 1) giorni.push(g);
  }
  return giorni;
}

export async function salvaPeso(kg: number, data?: string) {
  if (!(kg > 20 && kg < 400)) return false;
  await chiediPermessi();
  let quando = new Date();
  if (data && data !== chiave(quando)) quando = new Date(`${data}T08:00:00`);
  await insertRecords([
    { recordType: 'Weight', weight: { unit: 'kilograms', value: kg }, time: quando.toISOString() } as any,
  ]);
  return true;
}

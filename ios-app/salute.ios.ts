// iPhone: lettura da Apple Salute (HealthKit)
import {
  isHealthDataAvailable,
  queryCategorySamples,
  queryQuantitySamples,
  queryStatisticsCollectionForQuantity,
  requestAuthorization,
  saveQuantitySample,
} from '@kingstinct/react-native-healthkit';
import { GIORNI, type Giorno, chiave, inizioGiorno } from './salute-comune';

const STEPS = 'HKQuantityTypeIdentifierStepCount';
const ENERGY = 'HKQuantityTypeIdentifierActiveEnergyBurned';
const DISTANCE = 'HKQuantityTypeIdentifierDistanceWalkingRunning';
const WEIGHT = 'HKQuantityTypeIdentifierBodyMass';
const SLEEP = 'HKCategoryTypeIdentifierSleepAnalysis';

export async function disponibile() {
  return isHealthDataAvailable();
}

let autorizzato = false;
export async function chiediPermessi() {
  if (autorizzato) return true;
  const ok = await requestAuthorization({ toRead: [STEPS, ENERGY, DISTANCE, WEIGHT, SLEEP], toShare: [WEIGHT] } as any);
  autorizzato = !!ok;
  return autorizzato;
}

async function somme(id: string, unit: string, start: Date) {
  const out: Record<string, number> = {};
  try {
    const res = await queryStatisticsCollectionForQuantity(
      id as any,
      ['cumulativeSum'],
      start,
      { day: 1 },
      { unit, filter: { date: { startDate: start, endDate: new Date() } } } as any,
    );
    for (const r of res) {
      const q = r.sumQuantity?.quantity;
      if (r.startDate && q != null && q > 0) out[chiave(new Date(r.startDate))] = q;
    }
  } catch (e) {
    // tipo non autorizzato o non presente in Salute: si ignora
  }
  return out;
}

async function pesi(start: Date) {
  const out: Record<string, number> = {};
  try {
    const res = await queryQuantitySamples(WEIGHT as any, {
      limit: 0,
      ascending: true,
      unit: 'kg',
      filter: { date: { startDate: start } },
    } as any);
    for (const s of res) out[chiave(new Date(s.startDate))] = Math.round(s.quantity * 10) / 10; // l'ultima del giorno vince
  } catch (e) {}
  return out;
}

async function sonno(start: Date) {
  // Il sonno di una notte viene assegnato al giorno in cui ti svegli.
  const out: Record<string, number> = {};
  try {
    const res = await queryCategorySamples(SLEEP as any, {
      limit: 0,
      ascending: true,
      filter: { date: { startDate: new Date(start.getTime() - 12 * 3600e3) } },
    } as any);
    for (const s of res as any[]) {
      // 1 = addormentato (generico), 3 = core, 4 = profondo, 5 = REM. 0 = a letto, 2 = sveglio: esclusi
      if (![1, 3, 4, 5].includes(Number(s.value))) continue;
      const fine = new Date(s.endDate);
      const ore = (fine.getTime() - new Date(s.startDate).getTime()) / 3600e3;
      const k = chiave(fine);
      out[k] = (out[k] || 0) + ore;
    }
  } catch (e) {}
  for (const k in out) out[k] = Math.round(out[k] * 10) / 10;
  return out;
}

export async function leggiSalute(): Promise<Giorno[]> {
  const start = inizioGiorno(-(GIORNI - 1));
  const [p, k, km, w, sl] = await Promise.all([
    somme(STEPS, 'count', start),
    somme(ENERGY, 'kcal', start),
    somme(DISTANCE, 'km', start),
    pesi(start),
    sonno(start),
  ]);
  const giorni: Giorno[] = [];
  for (let i = 0; i < GIORNI; i++) {
    const d = chiave(inizioGiorno(-(GIORNI - 1) + i));
    const g: Giorno = { data: d };
    if (p[d]) g.passi = Math.round(p[d]);
    if (k[d]) g.kcal = Math.round(k[d]);
    if (km[d]) g.km = Math.round(km[d] * 10) / 10;
    if (w[d]) g.peso = w[d];
    if (sl[d]) g.sonno = sl[d];
    if (Object.keys(g).length > 1) giorni.push(g);
  }
  return giorni;
}

// Salva in Salute il peso inserito in Forma (data aaaa-mm-gg; oggi = ora attuale, altri giorni = ore 8)
export async function salvaPeso(kg: number, data?: string) {
  if (!(kg > 20 && kg < 400)) return false;
  await chiediPermessi();
  let quando = new Date();
  if (data && data !== chiave(quando)) quando = new Date(`${data}T08:00:00`);
  await saveQuantitySample(WEIGHT as any, 'kg', kg, quando, quando);
  return true;
}

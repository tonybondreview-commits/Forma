// Tracker di camminata e corsa: GPS anche a schermo spento, battito da orologio Bluetooth, voce a ogni km.
// Il motore vive qui (nativo) perché a schermo spento la webapp è ferma: la webapp disegna e salva.
import { PermissionsAndroid, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as Speech from 'expo-speech';
import { Pedometer } from 'expo-sensors';
import { BleManager, type Device, type Subscription } from 'react-native-ble-plx';

const TASK = 'forma-corsa';
const K_RUN = 'forma:corsa'; // corsa in corso, per riprenderla se il sistema chiude l'app
const HR_SVC = '0000180d-0000-1000-8000-00805f9b34fb'; // servizio standard "Heart Rate"
const HR_CHR = '00002a37-0000-1000-8000-00805f9b34fb'; // misura del battito

type Pt = [number, number, number, number]; // lat, lon, tempo (ms), quota (m)
type Fase = [number, string]; // durata in secondi, nome ("Corri", "Cammina")
type Ev = Record<string, any>;

type Run = {
  attiva: boolean;
  tipo: string; // corsa | camminata | intervalli
  inizio: number;
  pausa: boolean; // pausa a mano
  auto: boolean; // pausa automatica (fermo)
  mov: number; // tempo in movimento (ms)
  tick: number;
  dist: number; // metri
  pts: Pt[];
  hr: [number, number][]; // tempo (ms), battiti
  km: number[]; // tempo in movimento al passaggio di ogni km
  kmHr: number[]; // battito medio di ogni km
  piano: Fase[];
  fase: number;
  faseFine: number; // ms di movimento a cui finisce la fase
  voce: boolean;
  basso: number; // da quando la velocità è bassa
  ultimo: Pt | null;
};

let R: Run | null = null;
let inviati = 0; // punti già passati alla webapp
let ultimoBpm = 0;
let ultimoBpmT = 0;
let timer: ReturnType<typeof setInterval> | null = null;
let soloPrimoPiano: Location.LocationSubscription | null = null;
// Contapassi del telefono: passi totali e passi al minuto (cadenza)
let passiSub: { remove: () => void } | null = null;
let passi = 0;
let passiStoria: [number, number][] = [];
async function avviaPassi() {
  passi = 0; passiStoria = [];
  try {
    if (!(await Pedometer.isAvailableAsync())) return;
    const p = await Pedometer.requestPermissionsAsync();
    if (!p.granted) return;
    passiSub = Pedometer.watchStepCount((r) => {
      passi = r.steps;
      const t = Date.now();
      passiStoria.push([t, passi]);
      while (passiStoria.length && t - passiStoria[0][0] > 30000) passiStoria.shift();
    });
  } catch {}
}
function cadenza() {
  if (passiStoria.length < 2) return 0;
  const a = passiStoria[0], b = passiStoria[passiStoria.length - 1];
  const dt = (b[0] - a[0]) / 60000;
  if (dt < 0.15 || Date.now() - b[0] > 8000) return 0;
  return Math.round((b[1] - a[1]) / dt);
}
const ascoltatori = new Set<(e: Ev) => void>();
const emetti = (e: Ev) => ascoltatori.forEach((f) => { try { f(e); } catch {} });
export function ascolta(f: (e: Ev) => void) {
  ascoltatori.add(f);
  return () => { ascoltatori.delete(f); };
}

const rad = (x: number) => (x * Math.PI) / 180;
function metri(a: Pt, b: Pt) {
  const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
const fermo = () => !R || R.pausa || R.auto;

function di(testo: string) {
  if (!R?.voce) return;
  Speech.speak(testo, { language: 'it-IT', rate: 1.0 });
}
function tempoParlato(ms: number) {
  const s = Math.round(ms / 1000), m = Math.floor(s / 60), r = s % 60;
  if (m >= 60) return `${Math.floor(m / 60)} ore e ${m % 60} minuti`;
  return r ? `${m} minuti e ${r}` : `${m} minuti`;
}
function bpmMedio(da: number, a: number) {
  if (!R) return 0;
  const v = R.hr.filter((x) => x[0] >= da && x[0] <= a).map((x) => x[1]);
  return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : 0;
}

// Ogni punto GPS
function punto(loc: Location.LocationObject) {
  if (!R?.attiva) return;
  const c = loc.coords;
  if (c.accuracy != null && c.accuracy > 30) return; // troppo impreciso (palazzi, avvio)
  const p: Pt = [c.latitude, c.longitude, loc.timestamp || Date.now(), Math.round(c.altitude ?? 0)];
  const u = R.ultimo;
  let d = 0, v = c.speed != null && c.speed >= 0 ? c.speed : 0;
  if (u) {
    const dt = (p[2] - u[2]) / 1000;
    if (dt <= 0) return;
    d = metri(u, p);
    if (c.speed == null || c.speed < 0) v = d / dt;
    if (d / dt > 12) return; // salto del GPS: nessuno corre a 43 km/h
  }
  // Pausa automatica: fermo per 8 secondi (semaforo), riparte da sola
  const lento = R.tipo === 'camminata' ? 0.35 : 0.6;
  const veloce = R.tipo === 'camminata' ? 0.7 : 1.1;
  if (!R.pausa) {
    if (v < lento) {
      R.basso = R.basso || p[2];
      if (!R.auto && p[2] - R.basso > 8000) { R.auto = true; di('In pausa'); }
    } else {
      R.basso = 0;
      if (R.auto && v > veloce) { R.auto = false; R.tick = Date.now(); di('Si riparte'); }
    }
  }
  R.ultimo = p;
  if (fermo()) return;
  if (u && d < 1.5) return; // tremolio da fermo
  R.dist += d;
  R.pts.push(p);
  // Un km in più
  const n = Math.floor(R.dist / 1000);
  while (R.km.length < n) {
    aggiornaTempo();
    const prima = R.km.length ? R.km[R.km.length - 1] : 0;
    const tKm = R.mov - prima;
    const fine = Date.now();
    const iniz = fine - tKm;
    const b = bpmMedio(iniz, fine);
    R.km.push(R.mov);
    R.kmHr.push(b);
    const k = R.km.length;
    di(`${k} ${k === 1 ? 'chilometro' : 'chilometri'}. Ultimo chilometro in ${tempoParlato(tKm)}${b ? `, battito medio ${b}` : ''}.`);
  }
}

function aggiornaTempo() {
  if (!R) return;
  const ora = Date.now();
  if (!fermo()) R.mov += ora - R.tick;
  R.tick = ora;
}

let salvato = 0;
function ogniSecondo() {
  if (!R?.attiva) return;
  aggiornaTempo();
  // Intervalli: corri / cammina
  if (R.piano.length && R.fase < R.piano.length && R.mov >= R.faseFine) {
    R.fase++;
    if (R.fase < R.piano.length) {
      const [sec, nome] = R.piano[R.fase];
      R.faseFine = R.mov + sec * 1000;
      di(`${nome} per ${sec >= 60 ? tempoParlato(sec * 1000) : sec + ' secondi'}`);
    } else di('Intervalli finiti. Bravo! Cammina con calma per sciogliere le gambe.');
  }
  emetti(stato());
  if (Date.now() - salvato > 10000) {
    salvato = Date.now();
    AsyncStorage.setItem(K_RUN, JSON.stringify(R)).catch(() => {});
  }
}

export function stato(conPunti = true): Ev {
  if (!R) return { t: 'stato', attiva: false };
  const nuovi = conPunti ? R.pts.slice(inviati).map((p) => [p[0], p[1], p[3]]) : [];
  const da = inviati;
  if (conPunti) inviati = R.pts.length;
  const fase = R.piano.length && R.fase < R.piano.length ? { n: R.fase, nome: R.piano[R.fase][1], resta: Math.max(0, Math.round((R.faseFine - R.mov) / 1000)), tot: R.piano.length } : null;
  return {
    t: 'stato', attiva: R.attiva, tipo: R.tipo, inizio: R.inizio, pausa: R.pausa, auto: R.auto,
    mov: R.mov, dist: Math.round(R.dist), km: R.km, kmHr: R.kmHr, bpm: Date.now() - ultimoBpmT < 8000 ? ultimoBpm : 0,
    da, nuovi, n: R.pts.length, fase, voce: R.voce, gps: !!R.ultimo, primoPiano: !!soloPrimoPiano, passi, cad: cadenza(), hrOk: Date.now() - ultimoBpmT < 8000,
  };
}

TaskManager.defineTask(TASK, async ({ data, error }: any) => {
  if (error || !data?.locations) return;
  for (const l of data.locations as Location.LocationObject[]) punto(l);
});

async function avviaGps(): Promise<string | null> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) return 'permesso';
  let bg = false;
  try { bg = (await Location.requestBackgroundPermissionsAsync()).granted; } catch {}
  const opz: any = {
    accuracy: Location.Accuracy.BestForNavigation,
    distanceInterval: 2,
    timeInterval: 1000,
    activityType: Location.ActivityType.Fitness,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: { notificationTitle: 'Forma sta registrando', notificationBody: 'Camminata o corsa in corso', notificationColor: '#a6f24a', killServiceOnDestroy: false },
  };
  if (bg) {
    try {
      if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK);
      await Location.startLocationUpdatesAsync(TASK, opz);
      return null;
    } catch {}
  }
  // Senza "Consenti sempre": registra solo con Forma aperta
  soloPrimoPiano = await Location.watchPositionAsync(opz, punto);
  return null;
}
async function fermaGps() {
  try { if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK); } catch {}
  soloPrimoPiano?.remove();
  soloPrimoPiano = null;
}

export async function inizia(o: { tipo?: string; piano?: Fase[]; voce?: boolean }) {
  if (R?.attiva) return emetti(stato());
  const ora = Date.now();
  R = {
    attiva: true, tipo: o.tipo || 'corsa', inizio: ora, pausa: false, auto: false, mov: 0, tick: ora, dist: 0,
    pts: [], hr: [], km: [], kmHr: [], piano: Array.isArray(o.piano) ? o.piano : [], fase: 0, faseFine: 0,
    voce: o.voce !== false, basso: 0, ultimo: null,
  };
  inviati = 0;
  const err = await avviaGps();
  avviaPassi();
  if (err) { R = null; return emetti({ t: 'errore', errore: err }); }
  if (R.piano.length) {
    R.faseFine = R.piano[0][0] * 1000;
    di(`Si parte. ${R.piano[0][1]} per ${R.piano[0][0] >= 60 ? tempoParlato(R.piano[0][0] * 1000) : R.piano[0][0] + ' secondi'}`);
  } else di(R.tipo === 'camminata' ? 'Camminata iniziata' : 'Corsa iniziata');
  if (timer) clearInterval(timer);
  timer = setInterval(ogniSecondo, 1000);
  emetti(stato());
}

export function pausa(sì: boolean) {
  if (!R?.attiva) return;
  aggiornaTempo();
  R.pausa = sì;
  R.auto = false;
  R.basso = 0;
  R.tick = Date.now();
  di(sì ? 'In pausa' : 'Si riparte');
  emetti(stato());
}
export function voce(sì: boolean) {
  if (R) R.voce = sì;
}

export async function termina(): Promise<Ev> {
  if (!R) return { t: 'fine', run: null };
  aggiornaTempo();
  if (timer) clearInterval(timer);
  timer = null;
  await fermaGps();
  const r = R;
  r.attiva = false;
  passiSub?.remove(); passiSub = null;
  let passiTot = passi;
  if (Platform.OS === 'ios') { try { passiTot = Math.max(passiTot, (await Pedometer.getStepCountAsync(new Date(r.inizio), new Date())).steps); } catch {} }
  const fine = { tipo: r.tipo, inizio: r.inizio, fine: Date.now(), mov: r.mov, dist: Math.round(r.dist), pts: r.pts, hr: r.hr, km: r.km, kmHr: r.kmHr, piano: r.piano.length, passi: passiTot };
  if (r.voce) Speech.speak(`Fine. ${(r.dist / 1000).toFixed(2).replace('.', ',')} chilometri in ${tempoParlato(r.mov)}.`, { language: 'it-IT' });
  R = null;
  inviati = 0;
  AsyncStorage.removeItem(K_RUN).catch(() => {});
  return { t: 'fine', run: fine };
}

// Se il sistema ha chiuso l'app durante una corsa, la riprende
export async function riprendi() {
  if (R) return;
  try {
    const s = await AsyncStorage.getItem(K_RUN);
    if (!s) return;
    const r = JSON.parse(s) as Run;
    if (!r?.attiva || Date.now() - r.tick > 6 * 3600 * 1000) { AsyncStorage.removeItem(K_RUN).catch(() => {}); return; }
    R = r;
    R.tick = Date.now();
    R.pausa = true; // non sappiamo cosa è successo nel frattempo: riparte in pausa
    inviati = 0;
    await avviaGps();
    avviaPassi();
    if (timer) clearInterval(timer);
    timer = setInterval(ogniSecondo, 1000);
  } catch {}
}
export function ricomincia() {
  inviati = 0; // la webapp si è ricaricata: le ripassa tutto il percorso
}

/* ---------- Battito dall'orologio (Huawei Watch Fit, fasce cardio, ecc.) ---------- */
let ble: BleManager | null = null;
let dispositivo: Device | null = null;
let monitor: Subscription | null = null;
let vuoleId = ''; // orologio da tenere collegato (si ricollega se cade)
let ricollega: ReturnType<typeof setTimeout> | null = null;

function manager() {
  if (!ble) ble = new BleManager();
  return ble;
}
async function permessiBle() {
  if (Platform.OS !== 'android') return true;
  const p = PermissionsAndroid.PERMISSIONS as any;
  // La posizione serve anche per trovare i dispositivi Bluetooth su molti telefoni Android
  const lista = Platform.Version >= 31 ? [p.BLUETOOTH_SCAN, p.BLUETOOTH_CONNECT, p.ACCESS_FINE_LOCATION] : [p.ACCESS_FINE_LOCATION];
  const r = await PermissionsAndroid.requestMultiple(lista.filter(Boolean));
  return Object.values(r).every((x) => x === PermissionsAndroid.RESULTS.GRANTED);
}
const atobSafe = (s: string) => (globalThis as any).atob(s) as string;

export async function cerca() {
  if (!(await permessiBle())) return emetti({ t: 'hrlista', errore: 'permesso', lista: [] });
  const m = manager();
  const st = await m.state();
  if (st === 'PoweredOff') return emetti({ t: 'hrlista', errore: 'spento', lista: [] });
  const trovati = new Map<string, Ev>();
  m.stopDeviceScan();
  m.startDeviceScan(null, { allowDuplicates: false }, (err, d) => {
    if (err) { emetti({ t: 'hrlista', errore: String(err.message || err), lista: [...trovati.values()] }); return; }
    if (!d) return;
    const nome = d.name || d.localName || '';
    const cardio = (d.serviceUUIDs || []).some((u) => u.toLowerCase().includes('180d'));
    if (!nome && !cardio) return;
    if (!cardio && !/huawei|honor|watch|fit|band|hr|heart|polar|garmin|wahoo|coros|suunto|amazfit|xiaomi/i.test(nome)) return;
    trovati.set(d.id, { id: d.id, nome: nome || 'Sensore cardio', cardio, rssi: d.rssi });
    emetti({ t: 'hrlista', lista: [...trovati.values()].sort((a, b) => Number(b.cardio) - Number(a.cardio) || (b.rssi || -99) - (a.rssi || -99)) });
  });
  setTimeout(() => { m.stopDeviceScan(); emetti({ t: 'hrlista', fine: true, lista: [...trovati.values()] }); }, 12000);
}

function leggiBpm(b64: string | null) {
  if (!b64) return;
  const s = atobSafe(b64);
  const f = s.charCodeAt(0);
  const bpm = f & 1 ? s.charCodeAt(1) | (s.charCodeAt(2) << 8) : s.charCodeAt(1);
  if (!bpm || bpm < 30 || bpm > 230) return;
  const t = Date.now();
  ultimoBpm = bpm;
  if (R?.attiva && t - ultimoBpmT >= 1000) R.hr.push([t, bpm]);
  ultimoBpmT = t;
  emetti({ t: 'hr', bpm });
}

let tentativi = 0;
let ultimoDato = 0;
let controllo: ReturnType<typeof setInterval> | null = null;
function riprova(id: string) {
  if (ricollega) clearTimeout(ricollega);
  if (vuoleId !== id) return;
  tentativi++;
  // Prima in fretta, poi con calma: l'orologio può restare in standby a lungo
  const attesa = Math.min(30000, 3000 * tentativi);
  ricollega = setTimeout(() => { if (vuoleId === id) collega(id, true); }, attesa);
}

export async function collega(id: string, automatico = false) {
  vuoleId = id;
  if (!(await permessiBle())) return emetti({ t: 'hrstato', stato: 'permesso' });
  const m = manager();
  m.stopDeviceScan();
  if (!automatico) { tentativi = 0; emetti({ t: 'hrstato', stato: 'collego', id }); }
  try {
    try { await m.cancelDeviceConnection(id); } catch {}
    // Ricollegamento: su iPhone la richiesta resta in attesa finché l'orologio torna a trasmettere;
    // su Android "autoConnect" fa lo stesso. Il primo collegamento invece ha un limite di tempo.
    const d = automatico
      ? await m.connectToDevice(id, Platform.OS === 'android' ? { autoConnect: true } : {})
      : await m.connectToDevice(id, { timeout: 15000 });
    if (vuoleId !== id) { try { await d.cancelConnection(); } catch {} return; }
    await d.discoverAllServicesAndCharacteristics();
    dispositivo = d;
    tentativi = 0;
    ultimoDato = Date.now();
    monitor?.remove();
    monitor = d.monitorCharacteristicForService(HR_SVC, HR_CHR, (err, ch) => {
      if (err) return;
      ultimoDato = Date.now();
      leggiBpm(ch?.value ?? null);
    });
    d.onDisconnected(() => {
      monitor?.remove();
      monitor = null;
      dispositivo = null;
      emetti({ t: 'hrstato', stato: 'perso', id });
      riprova(id);
    });
    // Collegato ma muto (orologio a schermo spento): prima riattiva le notifiche del battito,
    // solo dopo un minuto di silenzio rifà il collegamento da capo
    if (controllo) clearInterval(controllo);
    let riabbonato = false;
    let ultimoRssi = Date.now();
    controllo = setInterval(async () => {
      if (!dispositivo || vuoleId !== id) { if (controllo) clearInterval(controllo); controllo = null; return; }
      // Tiene sveglio il collegamento: legge il segnale ogni 20 secondi (alcuni orologi chiudono i collegamenti inattivi)
      if (Date.now() - ultimoRssi > 20000) { ultimoRssi = Date.now(); dispositivo.readRSSI().catch(() => {}); }
      const zitto = Date.now() - ultimoDato;
      if (zitto > 25000 && !riabbonato) {
        riabbonato = true;
        emetti({ t: 'hrstato', stato: 'muto', id });
        try {
          monitor?.remove();
          monitor = dispositivo.monitorCharacteristicForService(HR_SVC, HR_CHR, (err, ch) => {
            if (err) return;
            ultimoDato = Date.now();
            riabbonato = false;
            leggiBpm(ch?.value ?? null);
          });
        } catch {}
      } else if (zitto > 60000) {
        ultimoDato = Date.now();
        riabbonato = false;
        try { await dispositivo.cancelConnection(); } catch {}
      }
    }, 5000);
    emetti({ t: 'hrstato', stato: 'ok', id, nome: d.name || d.localName || 'Orologio' });
  } catch (e: any) {
    if (!automatico) emetti({ t: 'hrstato', stato: 'errore', id, errore: String(e?.message || e) });
    else emetti({ t: 'hrstato', stato: 'perso', id });
    riprova(id);
  }
}
export async function scollega() {
  const vecchio = vuoleId;
  vuoleId = '';
  if (ricollega) clearTimeout(ricollega);
  if (controllo) clearInterval(controllo);
  controllo = null;
  try { if (!dispositivo && vecchio) await manager().cancelDeviceConnection(vecchio); } catch {} // annulla un ricollegamento in attesa
  monitor?.remove();
  monitor = null;
  try { if (dispositivo) await dispositivo.cancelConnection(); } catch {}
  dispositivo = null;
  emetti({ t: 'hrstato', stato: 'spento' });
}
export function parla(testo: string) {
  Speech.speak(testo, { language: 'it-IT' });
}

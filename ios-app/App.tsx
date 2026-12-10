import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { WebView as WebViewBase, type WebViewMessageEvent } from 'react-native-webview';
import type { ComponentType } from 'react';

// I tipi di react-native-webview 14 non sono compatibili con @types/react 19.3: il componente funziona, si tipizza a mano.
const WebView = WebViewBase as unknown as ComponentType<any>;
type WebViewRef = { injectJavaScript: (js: string) => void };
import {
  isHealthDataAvailable,
  queryCategorySamples,
  queryQuantitySamples,
  queryStatisticsCollectionForQuantity,
  requestAuthorization,
} from '@kingstinct/react-native-healthkit';

// La webapp Forma su GitHub Pages: ogni aggiornamento pubblicato arriva qui senza ricompilare.
const APP_URL = 'https://tonybondreview-commits.github.io/forma/';
const GIORNI = 14; // quanti giorni sincronizzare ogni volta

const STEPS = 'HKQuantityTypeIdentifierStepCount';
const ENERGY = 'HKQuantityTypeIdentifierActiveEnergyBurned';
const DISTANCE = 'HKQuantityTypeIdentifierDistanceWalkingRunning';
const WEIGHT = 'HKQuantityTypeIdentifierBodyMass';
const SLEEP = 'HKCategoryTypeIdentifierSleepAnalysis';

type Giorno = { data: string; passi?: number; kcal?: number; km?: number; peso?: number; sonno?: number };

// Data locale in formato aaaa-mm-gg
const chiave = (d: Date) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
const inizioGiorno = (offset: number) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d;
};

let autorizzato = false;
async function chiediPermessi() {
  if (autorizzato) return true;
  const ok = await requestAuthorization({ toRead: [STEPS, ENERGY, DISTANCE, WEIGHT, SLEEP] });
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

async function leggiSalute(): Promise<Giorno[]> {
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

export default function App() {
  const web = useRef<WebViewRef>(null);
  const pronto = useRef(false);
  const inCorso = useRef(false);
  const [errore, setErrore] = useState(false);

  const sincronizza = useCallback(async (manuale: boolean) => {
    if (!pronto.current || inCorso.current || Platform.OS !== 'ios') return;
    inCorso.current = true;
    let payload: any;
    try {
      if (!isHealthDataAvailable()) throw new Error('Salute non disponibile');
      await chiediPermessi();
      payload = { giorni: await leggiSalute(), manuale };
    } catch (e: any) {
      payload = { errore: String(e?.message || e), manuale };
    }
    inCorso.current = false;
    const js = `window.formaHealth && window.formaHealth(${JSON.stringify(payload)}); true;`;
    web.current?.injectJavaScript(js);
  }, []);

  // Sincronizza ogni volta che riapri l'app
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') sincronizza(false);
    });
    return () => sub.remove();
  }, [sincronizza]);

  const onMessage = (e: WebViewMessageEvent) => {
    if (e.nativeEvent.data === 'forma:sync') sincronizza(true);
  };

  if (errore) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Nessuna connessione</Text>
        <Text style={styles.sub}>Forma ha bisogno di internet la prima volta che si apre.</Text>
        <TouchableOpacity style={styles.btn} onPress={() => setErrore(false)}>
          <Text style={styles.btnTxt}>Riprova</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <WebView
        ref={web}
        source={{ uri: APP_URL }}
        style={styles.root}
        originWhitelist={['*']}
        injectedJavaScriptBeforeContentLoaded={'window.FORMA_NATIVE = true; true;'}
        onMessage={onMessage}
        onLoadEnd={() => {
          pronto.current = true;
          setTimeout(() => sincronizza(false), 600);
        }}
        onError={() => setErrore(true)}
        startInLoadingState
        renderLoading={() => (
          <View style={styles.center}>
            <ActivityIndicator color="#30d158" size="large" />
          </View>
        )}
        allowsBackForwardNavigationGestures={false}
        bounces={false}
        contentInsetAdjustmentBehavior="never"
        cacheEnabled
        domStorageEnabled
        sharedCookiesEnabled
        setSupportMultipleWindows={false}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', padding: 32 },
  title: { color: '#fff', fontSize: 24, fontWeight: '800', marginBottom: 8 },
  sub: { color: '#98989f', fontSize: 16, textAlign: 'center', marginBottom: 24 },
  btn: { backgroundColor: '#30d158', borderRadius: 14, paddingHorizontal: 28, paddingVertical: 14 },
  btnTxt: { color: '#000', fontSize: 17, fontWeight: '700' },
});

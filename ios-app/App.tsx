import { useCallback, useEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import { ActivityIndicator, AppState, Linking, Platform, Share, StatusBar, StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native';
import { WebView as WebViewBase, type WebViewMessageEvent } from 'react-native-webview';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as Haptics from 'expo-haptics';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { chiediPermessi, disponibile, leggiSalute, salvaPeso } from './salute';
import { chiave } from './salute-comune';
import * as Corsa from './corsa';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

// I tipi di react-native-webview 14 non sono compatibili con @types/react 19.3: il componente funziona, si tipizza a mano.
const WebView = WebViewBase as unknown as ComponentType<any>;
type WebViewRef = { injectJavaScript: (js: string) => void; reload: () => void };

// La webapp Forma su GitHub Pages: ogni aggiornamento pubblicato arriva qui senza ricompilare.
// Su GitHub Pages il nome del repository nell'indirizzo distingue maiuscole e minuscole: proviamo entrambe.
const CANDIDATI = ['https://tonybondreview-commits.github.io/Forma/', 'https://tonybondreview-commits.github.io/forma/'];
const K_URL = 'forma:url'; // indirizzo che ha funzionato l'ultima volta
const K_BACKUP = 'forma:backup'; // copia di sicurezza dei dati dell'app
const K_HTML = 'forma:html'; // ultima versione della webapp, per usarla senza connessione
const VERSIONE = '1.5.2'; // versione dell'app (iPhone e Android), mostrata in Impostazioni

// Le notifiche arrivano anche con l'app aperta
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

type Promemoria = { on?: boolean; t?: string };
type Reminders = { peso?: Promemoria; acqua?: Promemoria; allen?: Promemoria; check?: Promemoria };

// Promemoria locali: tutto sul telefono, nessun server
const ora = (t: string | undefined, def: string) => {
  const [h, m] = (t || def).split(':').map((x) => parseInt(x, 10));
  return { hour: isNaN(h) ? 8 : h, minute: isNaN(m) ? 0 : m };
};
async function impostaPromemoria(rem: Reminders) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  const attivi = Object.values(rem || {}).some((r) => r && r.on);
  if (!attivi) return true;
  const perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return false;
  const W = Notifications.SchedulableTriggerInputTypes.WEEKLY;
  const D = Notifications.SchedulableTriggerInputTypes.DAILY;
  const lunMerVen = [2, 4, 6]; // 1 = domenica
  const jobs: Promise<string>[] = [];
  if (rem.peso?.on) {
    const o = ora(rem.peso.t, '07:30');
    for (const weekday of lunMerVen)
      jobs.push(Notifications.scheduleNotificationAsync({ content: { title: 'Pesata', body: 'Al mattino, a digiuno, dopo il bagno: segna il peso in Forma.' }, trigger: { type: W, weekday, ...o } }));
  }
  if (rem.acqua?.on) {
    for (const t of ['10:30', '15:00', '18:00'])
      jobs.push(Notifications.scheduleNotificationAsync({ content: { title: 'Un bicchiere d’acqua', body: 'Bevi e segnalo in Forma.' }, trigger: { type: D, ...ora(t, t) } }));
  }
  if (rem.allen?.on) {
    const o = ora(rem.allen.t, '18:30');
    for (const weekday of lunMerVen)
      jobs.push(Notifications.scheduleNotificationAsync({ content: { title: 'Allenamento', body: '30 minuti a casa: apri Forma e premi Inizia.' }, trigger: { type: W, weekday, ...o } }));
  }
  if (rem.check?.on) {
    const o = ora(rem.check.t, '09:00');
    jobs.push(Notifications.scheduleNotificationAsync({ content: { title: 'Controllo settimanale', body: 'Tre domande e vediamo come va la dieta.' }, trigger: { type: W, weekday: 2, ...o } }));
  }
  await Promise.all(jobs);
  return true;
}

export default function App() {
  const web = useRef<WebViewRef>(null);
  // Scanner del codice a barre (diario alimentare)
  const [scan, setScan] = useState(false);
  const [permCam, chiediCam] = useCameraPermissions();
  const letto = useRef(false);
  const pronto = useRef(false);
  const inCorso = useRef(false);
  const offline = useRef(false);
  const scheme = useColorScheme();
  const [source, setSource] = useState<any>(null);
  const [errore, setErrore] = useState(false);
  const urlOk = useRef(CANDIDATI[0]);

  const invia = useCallback((fn: string, payload: any) => {
    web.current?.injectJavaScript(`window.${fn} && window.${fn}(${JSON.stringify(payload)}); true;`);
  }, []);

  // Tracker corsa: il motore nativo manda stato, battito e orologi trovati alla webapp
  useEffect(() => {
    const via = Corsa.ascolta((e) => { if (pronto.current) invia('formaRun', e); });
    Corsa.riprendi();
    return via;
  }, [invia]);

  const sincronizza = useCallback(async (manuale: boolean) => {
    if (!pronto.current || inCorso.current) return;
    inCorso.current = true;
    let payload: any;
    try {
      if (!(await disponibile())) throw new Error(Platform.OS === 'android' ? 'Health Connect non disponibile' : 'Salute non disponibile');
      await chiediPermessi();
      payload = { giorni: await leggiSalute(), manuale };
    } catch (e: any) {
      payload = { errore: String(e?.message || e), manuale };
    }
    inCorso.current = false;
    invia('formaHealth', payload);
  }, [invia]);

  // Sincronizza ogni volta che riapri l'app
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      sincronizza(false);
      // La webapp decide se far partire il comando rapido (non lo rifà se è appena tornato da lì)
      if (pronto.current) setTimeout(() => invia('formaNative', { t: 'foreground' }), 700);
    });
    return () => sub.remove();
  }, [sincronizza]);

  // Senza connessione o sito irraggiungibile: apre l'ultima versione salvata, con lo stesso indirizzo (così ritrova i dati)
  const usaCopiaOffline = useCallback(async () => {
    if (offline.current) return setErrore(true);
    const html = await AsyncStorage.getItem(K_HTML).catch(() => null);
    const base = (await AsyncStorage.getItem(K_URL).catch(() => null)) || urlOk.current;
    if (html) {
      offline.current = true;
      setSource({ html, baseUrl: base });
    } else setErrore(true);
  }, []);

  // All'avvio: cerca l'indirizzo che risponde davvero, salva una copia per l'uso offline e lo apre
  const avvia = useCallback(async () => {
    offline.current = false;
    pronto.current = false;
    setErrore(false);
    setSource(null);
    const salvato = await AsyncStorage.getItem(K_URL).catch(() => null);
    const lista = salvato ? [salvato, ...CANDIDATI.filter((u) => u !== salvato)] : CANDIDATI;
    for (const u of lista) {
      try {
        const r = await fetch(u, { headers: { 'Cache-Control': 'no-cache' } });
        if (!r.ok) continue;
        const t = await r.text();
        if (!t.includes('formaHealth')) continue;
        urlOk.current = u;
        AsyncStorage.setItem(K_URL, u).catch(() => {});
        AsyncStorage.setItem(K_HTML, t).catch(() => {});
        setSource({ uri: u + '?v=' + Date.now() }); // sempre l'ultima versione pubblicata
        return;
      } catch (e) {}
    }
    usaCopiaOffline();
  }, [usaCopiaOffline]);

  useEffect(() => {
    avvia();
  }, [avvia]);

  // Comando rapido: forma://salute?passi=8432&kcal=410&sonno=7.2&fc=72&peso=91.4&data=2026-12-10
  // Funziona anche quando l'installazione ha tolto il permesso di Salute.
  const inAttesa = useRef<any>(null);
  const daLink = useCallback((url?: string | null) => {
    if (!url || !url.toLowerCase().startsWith('forma://')) return;
    const q = url.includes('?') ? url.slice(url.indexOf('?') + 1) : '';
    const g: any = { data: chiave(new Date()) };
    for (const kv of q.split('&')) {
      const i = kv.indexOf('=');
      if (i < 1) continue;
      const k = kv.slice(0, i);
      const v = kv.slice(i + 1);
      // result = quello che restituisce il comando rapido (per esempio il JSON di Health Export Kit)
      if (k === 'result' || k === 'kit') {
        try { g.kit = decodeURIComponent(v); } catch { g.kit = v; }
        continue;
      }
      let val = v;
      try { val = decodeURIComponent(v.replace(/\+/g, ' ')).trim(); } catch {}
      if (['passi', 'kcal', 'km', 'sonno', 'peso', 'fc'].includes(k) && val) g[k] = val;
      if (k === 'bpm' && val) g.fc = val;
      if (k === 'errore') g.errore = true;
      if (k === 'data' && /^\d{4}-\d{2}-\d{2}$/.test(val)) g.data = val;
    }
    const payload = { giorni: [g], manuale: true, link: true };
    if (pronto.current) invia('formaHealth', payload);
    else inAttesa.current = payload;
  }, [invia]);
  useEffect(() => {
    Linking.getInitialURL().then(daLink).catch(() => {});
    const sub = Linking.addEventListener('url', (ev) => daLink(ev.url));
    return () => sub.remove();
  }, [daLink]);

  const onMessage = async (e: WebViewMessageEvent) => {
    const raw = e.nativeEvent.data;
    if (raw === 'forma:sync') return sincronizza(true); // versioni precedenti della webapp
    let m: any;
    try { m = JSON.parse(raw); } catch { return; }
    switch (m?.t) {
      case 'sync':
        return sincronizza(true);
      case 'backup':
        if (typeof m.data === 'string' && m.data.length > 2) AsyncStorage.setItem(K_BACKUP, m.data).catch(() => {});
        return;
      case 'restore?': {
        const b = await AsyncStorage.getItem(K_BACKUP).catch(() => null);
        if (b) invia('formaRestore', b);
        return;
      }
      case 'weight':
        try { invia('formaNative', { t: 'weight', ok: await salvaPeso(Number(m.kg), m.date) }); } catch { invia('formaNative', { t: 'weight', ok: false }); }
        return;
      case 'reminders':
        try { invia('formaNative', { t: 'reminders', ok: await impostaPromemoria(m.rem || {}) }); } catch { invia('formaNative', { t: 'reminders', ok: false }); }
        return;
      case 'shortcut': {
        // Fa partire il comando rapido che legge Salute e torna qui con forma://salute?...
        const nome = String(m.name || 'Forma');
        // x-success: finito il comando, Comandi riapre Forma che legge i dati appena inviati
        const torna = encodeURIComponent('forma://salute');
        Linking.openURL(
          'shortcuts://x-callback-url/run-shortcut?name=' + encodeURIComponent(nome) +
            '&x-success=' + torna + '&x-cancel=' + torna + '&x-error=' + encodeURIComponent('forma://salute?errore=1'),
        ).catch(() =>
          invia('formaNative', { t: 'shortcut', ok: false }),
        );
        return;
      }
      case 'open':
        if (typeof m.url === 'string' && /^https:\/\//.test(m.url)) Linking.openURL(m.url).catch(() => {});
        return;
      case 'reload':
        avvia();
        return;
      case 'scan': {
        letto.current = false;
        (permCam?.granted ? Promise.resolve(permCam) : chiediCam()).then((r) => {
          if (r?.granted) setScan(true);
          else invia('formaNative', { t: 'scan', errore: 'permesso' });
        });
        return;
      }
      case 'run.start':
        return Corsa.inizia({ tipo: m.tipo, piano: m.piano, voce: m.voce });
      case 'run.pause':
        return Corsa.pausa(!!m.on);
      case 'run.voice':
        return Corsa.voce(!!m.on);
      case 'run.state':
        Corsa.ricomincia();
        return invia('formaRun', Corsa.stato());
      case 'run.stop':
        return invia('formaRun', await Corsa.termina());
      case 'hr.scan':
        return Corsa.cerca();
      case 'hr.connect':
        if (m.id) Corsa.collega(String(m.id));
        return;
      case 'hr.off':
        return Corsa.scollega();
      case 'say':
        return Corsa.parla(String(m.text || ''));
      case 'sharefile':
        // Un file vero (per esempio il GPX della corsa) da aprire con Strava o salvare in File
        try {
          const nome = String(m.name || 'Forma.txt').replace(/[^\w .\-àèéìòù]/g, '');
          const f = new File(Paths.cache, nome);
          if (f.exists) f.delete();
          f.create();
          f.writeSync(String(m.text || ''));
          await Sharing.shareAsync(f.uri, { mimeType: m.mime || 'text/plain', dialogTitle: nome });
        } catch {
          Share.share({ message: String(m.text || '') }).catch(() => {});
        }
        return;
      case 'shareimage':
        // Cartolina della corsa: arriva come PNG in base64
        try {
          const nome = String(m.name || 'Forma.png').replace(/[^\w .\-]/g, '');
          const bin = (globalThis as any).atob(String(m.b64 || ''));
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const f = new File(Paths.cache, nome);
          if (f.exists) f.delete();
          f.create();
          f.writeSync(bytes);
          await Sharing.shareAsync(f.uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: nome });
        } catch {}
        return;
      case 'share':
        Share.share({ message: String(m.text || '') }).catch(() => {});
        return;
      case 'haptic':
        if (m.k === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        return;
    }
  };

  const scuro = scheme !== 'light';

  if (errore) {
    return (
      <View style={styles.center}>
        <StatusBar barStyle="light-content" />
        <Text style={styles.title}>Non riesco ad aprire Forma</Text>
        <Text style={styles.sub}>Controlla la connessione e riprova. Dopo la prima apertura Forma funziona anche senza internet.</Text>
        <TouchableOpacity
          style={styles.btn}
          onPress={avvia}
        >
          <Text style={styles.btnTxt}>Riprova</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!source) {
    return (
      <View style={[styles.center, { backgroundColor: scuro ? '#000' : '#f2f2f4' }]}>
        <StatusBar barStyle={scuro ? 'light-content' : 'dark-content'} />
        <ActivityIndicator color="#a6f24a" size="large" />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: scuro ? '#000' : '#f2f2f4' }]}>
      <StatusBar barStyle={scuro ? 'light-content' : 'dark-content'} />
      <WebView
        ref={web}
        source={source}
        style={[styles.root, { backgroundColor: scuro ? '#000' : '#f2f2f4' }]}
        originWhitelist={['*']}
        injectedJavaScriptBeforeContentLoaded={`window.FORMA_NATIVE = 2; window.FORMA_APP = '${VERSIONE}'; window.FORMA_OS = '${Platform.OS}'; true;`}
        onMessage={onMessage}
        onLoadEnd={() => {
          pronto.current = true;
          if (inAttesa.current) {
            const p = inAttesa.current;
            inAttesa.current = null;
            setTimeout(() => invia('formaHealth', p), 400);
          }
          setTimeout(() => sincronizza(false), 600);
        }}
        onError={usaCopiaOffline}
        onHttpError={(ev: any) => {
          if (ev?.nativeEvent?.statusCode >= 400) usaCopiaOffline();
        }}
        onContentProcessDidTerminate={() => web.current?.reload()}
        startInLoadingState
        renderLoading={() => (
          <View style={[styles.center, { backgroundColor: scuro ? '#000' : '#f2f2f4' }]}>
            <ActivityIndicator color="#a6f24a" size="large" />
          </View>
        )}
        allowsBackForwardNavigationGestures={false}
        allowsLinkPreview={false}
        keyboardDisplayRequiresUserAction={false}
        bounces={false}
        contentInsetAdjustmentBehavior="never"
        cacheEnabled
        domStorageEnabled
        sharedCookiesEnabled
        setSupportMultipleWindows={false}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
      />
      {scan && (
        <View style={styles.scan}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
            onBarcodeScanned={(r) => {
              if (letto.current || !r?.data) return;
              letto.current = true;
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
              setScan(false);
              invia('formaNative', { t: 'scan', code: String(r.data) });
            }}
          />
          <View style={styles.mirino} pointerEvents="none" />
          <Text style={styles.scanTxt}>Inquadra il codice a barre</Text>
          <TouchableOpacity style={styles.scanChiudi} onPress={() => { setScan(false); invia('formaNative', { t: 'scan', annullato: true }); }}>
            <Text style={styles.btnTxt}>Chiudi</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', padding: 32 },
  title: { color: '#fff', fontSize: 24, fontWeight: '800', marginBottom: 8 },
  sub: { color: '#98989f', fontSize: 16, textAlign: 'center', marginBottom: 24 },
  btn: { backgroundColor: '#a6f24a', borderRadius: 14, paddingHorizontal: 28, paddingVertical: 14 },
  btnTxt: { color: '#000', fontSize: 17, fontWeight: '700' },
  scan: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  mirino: { width: 280, height: 170, borderRadius: 18, borderWidth: 3, borderColor: '#a6f24a' },
  scanTxt: { position: 'absolute', top: 90, color: '#fff', fontSize: 18, fontWeight: '700' },
  scanChiudi: { position: 'absolute', bottom: 60, backgroundColor: '#a6f24a', borderRadius: 14, paddingHorizontal: 34, paddingVertical: 14 },
});

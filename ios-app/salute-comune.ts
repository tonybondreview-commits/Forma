// Funzioni comuni alla lettura dei dati di salute su iPhone (Salute) e Android (Health Connect)
export const GIORNI = 14; // quanti giorni sincronizzare ogni volta

export type Giorno = {
  data: string;
  passi?: number;
  kcal?: number;
  km?: number;
  peso?: number;
  sonno?: number;
  fc?: number;
  fcMedia?: number;
  fcRiposo?: number;
};

// Data locale in formato aaaa-mm-gg
export const chiave = (d: Date) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
export const inizioGiorno = (offset: number) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d;
};

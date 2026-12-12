/**
 * Airport search for the request form and the price estimate, like the web portal's airport picker.
 * The full directory is the web portal's OurAirports file (/data/ourAirports.json, ~6 MB), downloaded once and
 * kept on the phone for a week. Until it is there (or if the web address is not set) the backend's airport
 * search answers instead.
 */
import { File, Paths } from "expo-file-system";
import { api } from "./api";
import { getWebUrl } from "./config";

export interface Airport {
  icao: string;
  iata?: string;
  name: string;
  city: string;
  country?: string;
  lat?: number;
  lng?: number;
}

const CACHE_NAME = "orbaero-airports-v1.json";
const MAX_AGE = 7 * 24 * 3600 * 1000;

let directory: Airport[] | null = null;
let loading: Promise<Airport[] | null> | null = null;
const byIcao = new Map<string, Airport>();

function decodeCompact(data: any): Airport[] {
  const countries: string[] = Array.isArray(data?.countries) ? data.countries : [];
  const out: Airport[] = [];
  if (Array.isArray(data?.rows)) {
    for (const r of data.rows as any[]) {
      if (!Array.isArray(r) || !r[1] || !r[5]) continue;
      const country = countries[r[3]] || "";
      const a: Airport = { icao: String(r[5]).toUpperCase(), name: String(r[1]), city: String(r[2] || country || ""), country, iata: r[4] || "" };
      if (r[8] !== "" && r[8] !== undefined && r[9] !== "" && r[9] !== undefined) {
        a.lat = Number(r[8]);
        a.lng = Number(r[9]);
      }
      out.push(a);
    }
  } else if (Array.isArray(data?.airports)) {
    for (const x of data.airports) {
      if (!x || !x.icao) continue;
      out.push({ icao: String(x.icao).toUpperCase(), name: x.name || "", city: x.city || "", country: x.country || "", iata: x.iata || "", lat: x.coordinates?.lat, lng: x.coordinates?.lng });
    }
  }
  return out;
}

function publish(list: Airport[]) {
  directory = list;
  byIcao.clear();
  list.forEach((a) => byIcao.set(a.icao, a));
}

/** Loads the directory in the background (safe to call many times). */
export function loadAirportDirectory(): Promise<Airport[] | null> {
  if (directory) return Promise.resolve(directory);
  if (loading) return loading;
  loading = (async () => {
    let cache: File | null = null;
    try {
      cache = new File(Paths.cache, CACHE_NAME);
      if (cache.exists && cache.modificationTime && Date.now() - cache.modificationTime < MAX_AGE) {
        const list = decodeCompact(JSON.parse(await cache.text()));
        if (list.length > 1000) {
          publish(list);
          return directory;
        }
      }
    } catch {
      /* no usable copy on the phone */
    }
    const web = getWebUrl();
    if (!web) return null;
    try {
      const res = await fetch(`${web}/data/ourAirports.json`);
      if (!res.ok) return null;
      const text = await res.text();
      const list = decodeCompact(JSON.parse(text));
      if (list.length < 1000) return null;
      publish(list);
      try {
        if (cache) {
          cache.create({ overwrite: true });
          await cache.write(text);
        }
      } catch {
        /* kept in memory only */
      }
      return directory;
    } catch {
      return null;
    }
  })().finally(() => {
    loading = null;
  });
  return loading;
}

const fold = (v: string) =>
  String(v || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");

function score(a: Airport, q: string): number | null {
  const fields: [string, number[]][] = [
    [fold(a.icao), [0, 10, 20, 40]],
    [fold(a.iata || ""), [0, 10, 20, 40]],
    [fold(a.name), [1, 20, 25, 50]],
    [fold(a.city), [2, 30, 35, 60]],
    [fold(a.country || ""), [3, 65, 68, 70]]
  ];
  let best: number | null = null;
  for (const [v, s] of fields) {
    if (!v) continue;
    let x: number | null = null;
    if (v === q) x = s[0];
    else if (v.startsWith(q)) x = s[1];
    else if (v.includes(` ${q}`)) x = s[2];
    else if (v.includes(q)) x = s[3];
    if (x !== null && (best === null || x < best)) best = x;
  }
  return best;
}

function rankLocal(list: Airport[], text: string, limit: number): Airport[] {
  const q = fold(text);
  if (!q) return [];
  const tokens = q.split(" ");
  const scored: { a: Airport; s: number }[] = [];
  for (const a of list) {
    let s = score(a, q);
    if (s === null && tokens.length > 1) {
      let total = 90;
      for (const t of tokens) {
        const ts = score(a, t);
        if (ts === null) {
          total = -1;
          break;
        }
        total += ts;
      }
      s = total >= 0 ? total : null;
    }
    if (s !== null) scored.push({ a, s });
  }
  scored.sort((x, y) => x.s - y.s);
  const seen = new Set<string>();
  const out: Airport[] = [];
  for (const { a } of scored) {
    if (seen.has(a.icao)) continue;
    seen.add(a.icao);
    out.push(a);
    if (out.length >= limit) break;
  }
  return out;
}

const fromBackend = (x: any): Airport | null => {
  const icao = String(x?.icao || x?.code || "").toUpperCase();
  if (!icao) return null;
  return {
    icao,
    iata: x?.iata || "",
    name: x?.name || "",
    city: x?.city || "",
    country: x?.country || "",
    lat: Number(x?.coordinates?.lat ?? x?.lat ?? x?.latitude) || undefined,
    lng: Number(x?.coordinates?.lng ?? x?.lng ?? x?.lon ?? x?.longitude) || undefined
  };
};

/** City, name or code → up to `limit` airports, best first. */
export async function searchAirports(text: string, limit = 8): Promise<Airport[]> {
  if (fold(text).length < 2) return [];
  const list = directory || (await loadAirportDirectory());
  if (list && list.length) return rankLocal(list, text, limit);
  try {
    const res = await api.airports.search(text.trim(), limit);
    const rows = Array.isArray(res) ? res : Array.isArray((res as any)?.data) ? (res as any).data : [];
    rows.forEach((x: any) => {
      const a = fromBackend(x);
      if (a && !byIcao.has(a.icao)) byIcao.set(a.icao, a);
    });
    return rows.map(fromBackend).filter(Boolean).slice(0, limit) as Airport[];
  } catch {
    return [];
  }
}

/** The airport for a code already picked (null if unknown so far). */
export const airportByIcao = (icao: string) => byIcao.get(String(icao || "").toUpperCase()) || null;

/** "Lagos (DNMM)" */
export const airportLabel = (a?: Airport | null) => (a ? `${(a.city || a.name || "").split(/[\/,(]/)[0].trim()} (${a.icao})` : "");

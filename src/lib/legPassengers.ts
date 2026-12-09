/**
 * Passengers per leg (client change 8, build pack §3 / §8): who flies which leg, what was booked,
 * what is still missing, and the amber/red flag per leg.
 *
 * Storage is the booking's own legs: `legs[i].paxCount` is what was sold, `legs[i].passengers`
 * are the people ticked on that leg. A person is the same person on every leg they fly
 * (matched by contact id, passenger id or name).
 */

export const PAX_FIELDS: [keyof LegPerson, string][] = [
  ["name", "Full name"],
  ["dob", "Date of birth"],
  ["nationality", "Nationality"],
  ["passport", "Passport no."],
  ["expiry", "Passport expiry"]
];

export interface LegPerson {
  key: string;
  name: string;
  dob: string;
  nationality: string;
  passport: string;
  expiry: string;
  contactId?: string;
  lead?: boolean;
  /** one flag per live leg, same order as `legs` */
  legs: boolean[];
}

export interface LegRow {
  /** index into the booking's legs array (cancelled legs are skipped) */
  index: number;
  from: string;
  to: string;
  date: string;
  departs: string;
  arrives: string;
  /** what was booked on this leg */
  pax: number;
  pets: number;
  weapons: number;
}

export interface LegInfo {
  named: number;
  /** booked seats without a name yet */
  unnamed: number;
  /** more people ticked than booked */
  over: number;
  incomplete: number;
  issues: string[];
  hoursToGo: number | null;
  sev: "ok" | "warn" | "bad" | "flown";
}

const str = (v: any) => (v === null || v === undefined ? "" : String(v)).trim();
export const keyOfPassenger = (p: any) => str(p?.contactId) || str(p?.id) || str(p?.fullName).replace(/\s*\(lead\)\s*$/i, "").toLowerCase();

function fromContact(p: any, contacts: any[]) {
  const id = str(p?.contactId);
  if (!id || !Array.isArray(contacts)) return null;
  return contacts.find((c) => str(c?.id) === id || str(c?._id) === id) || null;
}

/** Build the per-leg view from the booking's legs (and saved contacts, for passport details kept there). */
export function legPassengerView(legsRaw: any[], contacts: any[] = []): { legs: LegRow[]; people: LegPerson[] } {
  const live = (legsRaw || []).map((l, index) => ({ l, index })).filter(({ l }) => l && !l.isCancelled);
  const people: LegPerson[] = [];
  const byKey = new Map<string, LegPerson>();
  live.forEach(({ l }, li) => {
    (Array.isArray(l.passengers) ? l.passengers : []).forEach((p: any) => {
      const key = keyOfPassenger(p);
      if (!key) return;
      // One record per person (P2-13): the same name without a conflicting contact is the same person
      const nameKey = str(p.fullName).replace(/\s*\(lead\)\s*$/i, "").replace(/\s+/g, " ").toLowerCase();
      let person = byKey.get(key);
      if (!person && nameKey) {
        const same = people.find((x) => x.name.replace(/\s+/g, " ").toLowerCase() === nameKey && (!x.contactId || !str(p.contactId) || x.contactId === str(p.contactId)));
        if (same) {
          person = same;
          byKey.set(key, same);
        }
      }
      if (person) {
        // Fill what the other entry of the same person did not have
        const c = fromContact(p, contacts);
        const pp = (c && (c.passportDetails || c.idDetails)) || {};
        if (!person.contactId && str(p.contactId)) person.contactId = str(p.contactId);
        if (!person.dob) person.dob = str(p.dateOfBirth) || str(c?.dateOfBirth) || str(c?.birthDate);
        if (!person.nationality) person.nationality = str(p.nationality) || str(c?.nationality) || str(pp.issuingCountry) || str(pp.nationality);
        if (!person.passport) person.passport = str(p.passportNumber) || str(pp.passportNumber) || str(pp.idNumber);
        if (!person.expiry) person.expiry = str(p.passportExpiry) || str(pp.expirationDate);
        if (p.isLeadPassenger) person.lead = true;
      }
      if (!person) {
        const c = fromContact(p, contacts);
        const pp = (c && (c.passportDetails || c.idDetails)) || {};
        const cName = c ? str(c.fullName) || [str(c.firstName), str(c.lastName)].filter(Boolean).join(" ") : "";
        person = {
          key,
          name: str(p.fullName).replace(/\s*\(lead\)\s*$/i, "") || cName,
          dob: str(p.dateOfBirth) || str(c?.dateOfBirth) || str(c?.birthDate),
          nationality: str(p.nationality) || str(c?.nationality) || str(pp.issuingCountry) || str(pp.nationality),
          passport: str(p.passportNumber) || str(pp.passportNumber) || str(pp.idNumber),
          expiry: str(p.passportExpiry) || str(pp.expirationDate),
          contactId: str(p.contactId) || undefined,
          lead: Boolean(p.isLeadPassenger),
          legs: live.map(() => false)
        };
        byKey.set(key, person);
        people.push(person);
      }
      person.legs[li] = true;
    });
  });
  const legs: LegRow[] = live.map(({ l, index }) => ({
    index,
    from: str(l.origin?.icao) || str(l.origin?.iata) || str(l.from),
    to: str(l.destination?.icao) || str(l.destination?.iata) || str(l.to),
    date: str(l.flightDate),
    departs: str(l.departureTimeLocal) || str(l.departureTime),
    arrives: str(l.arrivalTimeLocal),
    pax: Math.max(0, Number(l.paxCount) || 0),
    pets: l.pets && (l.pets.hasPets || Number(l.pets.petCount) > 0) ? Math.max(1, Number(l.pets.petCount) || 0) : 0,
    weapons: l.weapons && l.weapons.onBoard ? 1 : 0
  }));
  return { legs, people };
}

export const missingOf = (p: LegPerson) => PAX_FIELDS.filter(([k]) => !str(p[k])).map(([, label]) => label);

/** Flag rule: amber when something is missing and the leg is more than 48 h away; red within 48 h,
 *  or at once when more people are ticked than booked. */
export function legInfo(legs: LegRow[], people: LegPerson[], li: number, now = Date.now()): LegInfo {
  const leg = legs[li];
  const ppl = people.filter((p) => p.legs[li]);
  const incomplete = ppl.filter((p) => missingOf(p).length).length;
  const unnamed = Math.max(0, leg.pax - ppl.length);
  const over = Math.max(0, ppl.length - leg.pax);
  const issues: string[] = [];
  if (unnamed) issues.push(`${unnamed} passenger name${unnamed > 1 ? "s" : ""} missing`);
  if (incomplete) issues.push(`${incomplete} passenger${incomplete > 1 ? "s" : ""} with missing details`);
  if (over) issues.push(`${over} more ticked than booked · revise the count`);
  let hoursToGo: number | null = null;
  if (leg.date) {
    const t = new Date(`${leg.date}T${/^\d{2}:\d{2}/.test(leg.departs) ? leg.departs.slice(0, 5) : "12:00"}:00`).getTime();
    if (!isNaN(t)) hoursToGo = (t - now) / 3.6e6;
  }
  const sev: LegInfo["sev"] =
    hoursToGo !== null && hoursToGo < 0 ? "flown" : !issues.length ? "ok" : over || (hoursToGo !== null && hoursToGo <= 48) ? "bad" : "warn";
  return { named: Math.min(ppl.length, leg.pax), unnamed, over, incomplete, issues, hoursToGo, sev };
}

export const whenLabel = (h: number | null) =>
  h === null ? "" : h < 0 ? "Flown" : h <= 48 ? `${Math.round(h)} h to departure` : `${Math.floor(h / 24)} days to departure`;

/** Write the people back onto the legs (keeps every other field of an existing passenger entry). */
export function applyLegPassengers(legsRaw: any[], people: LegPerson[]): any[] {
  const liveIdx = (legsRaw || []).map((l, i) => (l && !l.isCancelled ? i : -1)).filter((i) => i >= 0);
  return (legsRaw || []).map((l, i) => {
    const li = liveIdx.indexOf(i);
    if (li < 0) return l;
    const existing: any[] = Array.isArray(l.passengers) ? l.passengers : [];
    const passengers = people
      .filter((p) => p.legs[li])
      .map((p) => {
        const old = existing.find((x) => keyOfPassenger(x) === p.key) || {};
        return {
          ...old,
          id: old.id || p.key,
          fullName: p.name,
          dateOfBirth: p.dob,
          nationality: p.nationality,
          passportNumber: p.passport,
          passportExpiry: p.expiry,
          ...(p.contactId ? { contactId: p.contactId } : {}),
          ...(p.passport ? { documentType: old.documentType || "Passport" } : {}),
          isLeadPassenger: Boolean(old.isLeadPassenger || p.lead)
        };
      });
    return { ...l, passengers };
  });
}

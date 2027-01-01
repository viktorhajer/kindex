import { Component, computed, inject, output } from '@angular/core';
import { dateSortKey } from '../../models/date';
import { fullName, Gender, Person } from '../../models/person';
import { FactService } from '../../services/fact.service';
import { PersonService } from '../../services/person.service';

interface DateParts {
  year: number;
  month: number;
  day: number;
}

interface MarriageRecord {
  spouses: [Person, Person];
  days: number;
  label: string;
}

interface Bar {
  label: string;
  count: number;
  percent: number;
}

const monthNames = ['Január', 'Február', 'Március', 'Április', 'Május', 'Június', 'Július',
  'Augusztus', 'Szeptember', 'Október', 'November', 'December'];

// Kezdőnap szerint növekvő sorrendben; az év eleji napok a Bakhoz tartoznak.
const zodiacStarts: [string, number, number][] = [
  ['Vízöntő', 1, 21], ['Halak', 2, 20], ['Kos', 3, 21], ['Bika', 4, 21], ['Ikrek', 5, 21],
  ['Rák', 6, 22], ['Oroszlán', 7, 23], ['Szűz', 8, 23], ['Mérleg', 9, 23], ['Skorpió', 10, 23],
  ['Nyilas', 11, 22], ['Bak', 12, 22],
];
const zodiacOrder = ['Kos', 'Bika', 'Ikrek', 'Rák', 'Oroszlán', 'Szűz', 'Mérleg', 'Skorpió', 'Nyilas',
  'Bak', 'Vízöntő', 'Halak'];

function parts(value: string | undefined): DateParts | undefined {
  const key = dateSortKey(value);
  if (!Number.isFinite(key)) return undefined;
  const year = Math.floor(key / 10000);
  return year ? { year, month: Math.floor(key / 100) % 100, day: key % 100 } : undefined;
}

function yearsBetween(from: DateParts, to: DateParts): number {
  let years = to.year - from.year;
  if (from.month && to.month &&
    (to.month < from.month || (to.month === from.month && from.day && to.day && to.day < from.day))) years--;
  return years;
}

function daysBetween(from: DateParts, to: DateParts): number | undefined {
  if (!from.month || !from.day || !to.month || !to.day) return undefined;
  const timestamp = (date: DateParts) => new Date(0).setUTCFullYear(date.year, date.month - 1, date.day);
  return (timestamp(to) - timestamp(from)) / 86400000;
}

function dateKey(date: DateParts): number {
  return date.year * 10000 + date.month * 100 + date.day;
}

function compareKnownDates(a: DateParts, b: DateParts): number {
  if (a.year !== b.year || !a.month || !b.month) return a.year - b.year;
  if (a.month !== b.month || !a.day || !b.day) return a.month - b.month;
  return a.day - b.day;
}

function marriageDuration(from: DateParts, to: DateParts): Omit<MarriageRecord, 'spouses'> {
  const daysPerYear = 365.2425;
  const days = daysBetween(from, to);
  if (days !== undefined) {
    return { days, label: yearsBetween(from, to) < 1 ? `${days} nap` : formatYears(days / daysPerYear) };
  }

  const monthsKnown = !!(from.month && to.month);
  const months = (to.year - from.year) * 12 + (monthsKnown ? to.month - from.month : 0);
  const label = months === 0
    ? (monthsKnown ? '1 hónapnál rövidebb' : '1 évnél rövidebb')
    : `kb. ${months < 12 ? `${months} hónap` : formatYears(months / 12)}`;
  return { days: months * daysPerYear / 12, label };
}

function fractionalYear(date: DateParts): number {
  return date.year + ((date.month || 1) - 1) / 12 + ((date.day || 1) - 1) / 365;
}

function formatYears(value: number): string {
  return `${value.toLocaleString('hu-HU', { maximumFractionDigits: 1 })} év`;
}

function average(values: number[]): string {
  return values.length ? formatYears(values.reduce((sum, value) => sum + value, 0) / values.length) : 'Nincs adat';
}

function bars(entries: [string, number][]): Bar[] {
  const max = Math.max(1, ...entries.map(([, count]) => count));
  return entries.map(([label, count]) => ({ label, count, percent: (count / max) * 100 }));
}

function isLiving(person: Person): boolean {
  return !person.deceased && !person.deathDate?.trim();
}

@Component({
  selector: 'app-statistics-dialog',
  templateUrl: './statistics-dialog.html',
  styleUrl: './statistics-dialog.scss',
})
export class StatisticsDialog {
  private readonly people = inject(PersonService);
  private readonly factService = inject(FactService);

  readonly closed = output<void>();

  protected readonly fullName = fullName;

  private readonly lifespans = computed(() => this.people.persons().flatMap((person) => {
    const birth = parts(person.birthDate);
    const death = parts(person.deathDate);
    if (!birth || !death) return [];
    const years = yearsBetween(birth, death);
    const days = daysBetween(birth, death);
    return years < 0 || (days !== undefined && days < 0) ? [] : [{ person, years, days }];
  }));

  protected readonly counts = computed(() => {
    const persons = this.people.persons();
    const living = persons.filter(isLiving).length;
    return {
      total: persons.length,
      male: persons.filter((p) => p.gender === 'male').length,
      female: persons.filter((p) => p.gender === 'female').length,
      living,
      deceased: persons.length - living,
    };
  });

  protected readonly averageLifespan = computed(() => {
    const spans = this.lifespans();
    const of = (gender?: Gender) => average(spans.filter((s) => !gender || s.person.gender === gender).map((s) => s.years));
    return { total: of(), male: of('male'), female: of('female'), count: spans.length };
  });

  protected readonly generationCount = computed(() => Math.max(0, ...this.people.generations().values()));

  protected readonly earliestBirth = computed(() => {
    let best: { person: Person; key: number } | undefined;
    for (const person of this.people.persons()) {
      const key = dateSortKey(person.birthDate);
      if (Number.isFinite(key) && key >= 10000 && (!best || key < best.key)) best = { person, key };
    }
    return best && { person: best.person, year: Math.floor(best.key / 10000) };
  });

  protected readonly oldest = computed(() => {
    const today = new Date();
    const now = { year: today.getFullYear(), month: today.getMonth() + 1, day: today.getDate() };
    const candidates = [
      ...this.lifespans().map((s) => ({ person: s.person, years: s.years, living: false })),
      ...this.people.persons().filter(isLiving).flatMap((person) => {
        const birth = parts(person.birthDate);
        const years = birth ? yearsBetween(birth, now) : -1;
        // A nagyon régen született, halálozási adat nélküli személy valószínűleg csak nincs elhunytnak jelölve.
        return years >= 0 && years <= 120 ? [{ person, years, living: true }] : [];
      }),
    ];
    return candidates.reduce<(typeof candidates)[number] | undefined>(
      (best, candidate) => !best || candidate.years > best.years ? candidate : best, undefined);
  });

  protected readonly shortest = computed(() => {
    const spans = this.lifespans();
    const score = (s: (typeof spans)[number]) => s.days ?? s.years * 365.25;
    const best = spans.reduce<(typeof spans)[number] | undefined>(
      (current, span) => !current || score(span) < score(current) ? span : current, undefined);
    if (!best) return undefined;
    let label = formatYears(best.years);
    if (best.years < 1) {
      if (best.days === undefined) label = '1 évnél rövidebb';
      else if (best.days < 31) label = `${best.days} nap`;
      else label = `${Math.floor(best.days / 30.44)} hónap`;
    }
    return { person: best.person, label };
  });

  protected readonly byGeneration = computed(() => {
    const generations = this.people.generations();
    const groups = new Map<number, number[]>();
    for (const span of this.lifespans()) {
      const generation = generations.get(span.person.id);
      if (generation !== undefined) groups.set(generation, [...(groups.get(generation) ?? []), span.years]);
    }
    return [...groups.entries()].sort(([a], [b]) => a - b)
      .map(([generation, values]) => ({ generation, average: average(values), count: values.length }));
  });

  protected readonly birthMonths = computed(() => {
    const counts = monthNames.map(() => 0);
    for (const person of this.people.persons()) {
      const birth = parts(person.birthDate);
      if (birth?.month) counts[birth.month - 1]++;
    }
    return bars(monthNames.map((name, index) => [name, counts[index]]));
  });

  protected readonly zodiacs = computed(() => {
    const counts = new Map(zodiacOrder.map((name) => [name, 0]));
    for (const person of this.people.persons()) {
      const birth = parts(person.birthDate);
      if (!birth?.month || !birth.day) continue;
      const sign = [...zodiacStarts].reverse()
        .find(([, month, day]) => birth.month > month || (birth.month === month && birth.day >= day))?.[0] ?? 'Bak';
      counts.set(sign, (counts.get(sign) ?? 0) + 1);
    }
    return bars([...counts.entries()]);
  });

  protected readonly spouseGap = computed(() => {
    const persons = this.people.persons();
    const byId = new Map(persons.map((person) => [person.id, person]));
    const pairs = new Map<string, [Person, Person]>();
    const addPair = (a: Person | undefined, b: Person | undefined) => {
      if (!a || !b || a.id === b.id) return;
      const pair: [Person, Person] = a.id < b.id ? [a, b] : [b, a];
      pairs.set(`${pair[0].id}|${pair[1].id}`, pair);
    };
    for (const child of persons) {
      if (child.fatherId && child.motherId) addPair(byId.get(child.fatherId), byId.get(child.motherId));
    }
    for (const fact of this.factService.facts()) {
      if (fact.type !== 'marriage') continue;
      const spouses = fact.personIds.map((id) => byId.get(id)).filter((p): p is Person => !!p);
      const men = spouses.filter((p) => p.gender === 'male');
      const women = spouses.filter((p) => p.gender === 'female');
      if (men.length === 1 && women.length === 1) addPair(men[0], women[0]);
    }
    let best: { older: Person; younger: Person; gap: number; years: number } | undefined;
    for (const [a, b] of pairs.values()) {
      const birthA = parts(a.birthDate);
      const birthB = parts(b.birthDate);
      if (!birthA || !birthB) continue;
      const aFirst = fractionalYear(birthA) <= fractionalYear(birthB);
      const [older, younger] = aFirst ? [a, b] : [b, a];
      const [olderBirth, youngerBirth] = aFirst ? [birthA, birthB] : [birthB, birthA];
      const gap = fractionalYear(youngerBirth) - fractionalYear(olderBirth);
      if (!best || gap > best.gap) best = { older, younger, gap, years: yearsBetween(olderBirth, youngerBirth) };
    }
    return best;
  });

  protected readonly marriageRecords = computed(() => {
    const people = new Map(this.people.persons().map((person) => [person.id, person]));
    const couples = new Map<string, {
      spouses: [Person, Person];
      weddings: Map<number, DateParts>;
      divorces: Map<number, DateParts>;
    }>();

    for (const fact of this.factService.facts()) {
      if ((fact.type !== 'marriage' && fact.type !== 'divorce') || fact.personIds.length !== 2) continue;
      const [aId, bId] = [...fact.personIds].sort();
      const a = people.get(aId);
      const b = people.get(bId);
      const date = parts(fact.date);
      if (!a || !b || a === b || !date) continue;
      // A gyermek házasságkötése a szülővel is megosztható.
      if (a.fatherId === bId || a.motherId === bId || b.fatherId === aId || b.motherId === aId) continue;

      const key = JSON.stringify([aId, bId]);
      let couple = couples.get(key);
      if (!couple) {
        couple = { spouses: [a, b], weddings: new Map(), divorces: new Map() };
        couples.set(key, couple);
      }
      (fact.type === 'marriage' ? couple.weddings : couple.divorces).set(dateKey(date), date);
    }

    let longest: MarriageRecord | undefined;
    let shortest: MarriageRecord | undefined;
    const chronological = (a: DateParts, b: DateParts) => dateKey(a) - dateKey(b);
    for (const { spouses, weddings, divorces } of couples.values()) {
      const starts = [...weddings.values()].sort(chronological);
      const deaths = spouses.map((person) => parts(person.deathDate)).filter((date) => date !== undefined);
      const ends = [...divorces.values(), ...deaths].sort(chronological);
      for (const [index, start] of starts.entries()) {
        if (deaths.some((death) => compareKnownDates(death, start) < 0)) continue;
        const next = starts[index + 1];
        const end = ends.find((date) => {
          const order = compareKnownDates(date, start);
          // Egy részleges dátum ne zárjon le olyan újraházasodást, amely előtt is lehetett.
          if (order < 0 || (order === 0 && index > 0 && dateKey(date) !== dateKey(start))) return false;
          return !next || compareKnownDates(date, next) < 0;
        });
        if (!end) continue;
        const record = { spouses, ...marriageDuration(start, end) };
        if (!longest || record.days > longest.days) longest = record;
        if (!shortest || record.days < shortest.days) shortest = record;
      }
    }
    return { longest, shortest };
  });

  protected readonly commonNames = computed(() => {
    const top = (gender: Gender) => {
      const counts = new Map<string, number>();
      for (const person of this.people.persons()) {
        const name = person.gender === gender ? person.firstName.trim().split(/\s+/)[0] : '';
        if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
      }
      const max = Math.max(0, ...counts.values());
      const names = [...counts.entries()].filter(([, count]) => count === max).map(([name]) => name)
        .sort((a, b) => a.localeCompare(b, 'hu'));
      return max ? { names: names.join(', '), count: max } : undefined;
    };
    return { female: top('female'), male: top('male') };
  });
}

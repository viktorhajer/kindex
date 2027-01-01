import { PersonNote } from './person-note';

export type Gender = 'male' | 'female';

export interface Person {
  id: string;
  lastName: string;
  firstName: string;
  birthDate?: string;
  deathDate?: string;
  birthPlace?: string;
  deathPlace?: string;
  deathCause?: string;
  occupation?: string;
  religion?: string;
  deceased?: boolean;
  gender: Gender;
  fatherId?: string;
  motherId?: string;
  favorite?: boolean;
  notes?: PersonNote[];
}

export type PersonData = Omit<Person, 'id' | 'fatherId' | 'motherId' | 'favorite' | 'notes'>;

export type StoredPerson = Person & { birthYear?: number; deathYear?: number };

export function migratePerson(person: StoredPerson): Person {
  const { birthYear, deathYear, ...rest } = person;
  return {
    ...rest,
    birthDate: rest.birthDate ?? (birthYear === undefined ? undefined : String(birthYear).padStart(4, '0')),
    deathDate: rest.deathDate ?? (deathYear === undefined ? undefined : String(deathYear).padStart(4, '0')),
    deceased: rest.deceased ?? !!(rest.deathDate || rest.deathPlace || deathYear !== undefined),
  };
}

export function dateYear(value: string | null | undefined): string | undefined {
  return typeof value === 'string' && /^\d{4}/.test(value) ? value.slice(0, 4) : undefined;
}

export function fullName(p: Person): string {
  return `${p.lastName} ${p.firstName}`;
}

export function lifeSpan(p: Person): string {
  const birth = dateYear(p.birthDate);
  const death = dateYear(p.deathDate);
  if (birth === undefined && death === undefined) return '';
  return `${birth ?? '?'} – ${death ?? ''}`.trim();
}

export function lifeSpanWithDeceased(p: Person): string {
  if (dateYear(p.deathDate)) return lifeSpan(p);
  const birth = dateYear(p.birthDate);
  if (p.deceased) return birth ? `${birth} – Elhunyt` : 'Elhunyt';
  return birth ?? '';
}

export interface TreeNode {
  person?: Person;
  // Üres hely: ide adható hozzá szülő a childId személyhez
  placeholder?: { childId: string; gender: Gender };
  children?: TreeNode[];
}

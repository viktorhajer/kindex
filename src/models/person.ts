export type Gender = 'male' | 'female';

export interface Person {
  id: string;
  lastName: string;
  firstName: string;
  birthYear?: number;
  deathYear?: number;
  gender: Gender;
  fatherId?: string;
  motherId?: string;
  favorite?: boolean;
}

export type PersonData = Omit<Person, 'id' | 'fatherId' | 'motherId' | 'favorite'>;

export function fullName(p: Person): string {
  return `${p.lastName} ${p.firstName}`;
}

export function lifeSpan(p: Person): string {
  if (p.birthYear === undefined && p.deathYear === undefined) return '';
  return `${p.birthYear ?? '?'} – ${p.deathYear ?? ''}`.trim();
}

export interface TreeNode {
  person?: Person;
  // Üres hely: ide adható hozzá szülő a childId személyhez
  placeholder?: { childId: string; gender: Gender };
  children?: TreeNode[];
}

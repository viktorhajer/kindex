import { Injectable, effect, inject, signal } from '@angular/core';
import { Fact } from '../models/fact';
import { PersonService } from './person.service';

const STORAGE_KEY = 'kindex.facts';

@Injectable({ providedIn: 'root' })
export class FactService {
  private readonly personService = inject(PersonService);
  readonly facts = signal<Fact[]>([]);

  constructor() {
    try {
      const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
      if (raw) this.facts.set(JSON.parse(raw));
    } catch (error) {
      console.error('A tények betöltése nem sikerült.', error);
    }

    effect(() => {
      const existing = new Set(this.personService.persons().map((person) => person.id));
      const current = this.facts();
      if (current.every((fact) => fact.personIds.length && fact.personIds.every((id) => existing.has(id)))) return;
      this.replaceAll(current
        .map((fact) => ({ ...fact, personIds: fact.personIds.filter((id) => existing.has(id)) }))
        .filter((fact) => fact.personIds.length));
    });
  }

  forPerson(id: string): Fact[] {
    return this.facts().filter((fact) => fact.personIds.includes(id));
  }

  saveForPerson(personId: string, facts: Fact[], detachedFacts: Fact[] = [], deletedFactIds: string[] = []): void {
    const updated = new Map([...facts, ...detachedFacts].map((fact) => [fact.id, fact]));
    const deleted = new Set(deletedFactIds);
    const existing = this.facts();
    const result = existing.flatMap((fact) => {
      if (deleted.has(fact.id)) return [];
      const edited = updated.get(fact.id);
      if (edited) {
        updated.delete(fact.id);
        return [edited];
      }
      if (!fact.personIds.includes(personId)) return [fact];
      const personIds = fact.personIds.filter((id) => id !== personId);
      return personIds.length ? [{ ...fact, personIds }] : [];
    });
    this.replaceAll([...result, ...updated.values()]);
  }

  replaceAll(facts: Fact[]): void {
    if (!globalThis.localStorage) throw new Error('A helyi tárhely nem érhető el.');
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(facts));
    this.facts.set(facts);
  }
}

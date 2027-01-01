import { Injectable, effect, inject, signal } from '@angular/core';
import { FamilyBranch } from '../models/family-branch';
import { PersonService } from './person.service';

const STORAGE_KEY = 'kindex.branches';

@Injectable({ providedIn: 'root' })
export class BranchService {
  private readonly personService = inject(PersonService);
  readonly branches = signal<FamilyBranch[]>([]);

  constructor() {
    try {
      const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
      if (raw) this.branches.set(JSON.parse(raw));
    } catch (error) {
      console.error('A családfa-részletek betöltése nem sikerült.', error);
    }

    effect(() => {
      const existing = new Set(this.personService.persons().map((person) => person.id));
      const active = this.personService.branch();
      if (active && !existing.has(active.personId)) this.personService.showBranch(null);
      const current = this.branches();
      if (current.every((branch) => existing.has(branch.personId))) return;
      this.replaceAll(current.filter((branch) => existing.has(branch.personId)));
    });
  }

  add(data: Omit<FamilyBranch, 'id'>): void {
    this.replaceAll([...this.branches(), { ...data, id: crypto.randomUUID() }]);
  }

  update(branch: FamilyBranch): void {
    this.replaceAll(this.branches().map((item) => item.id === branch.id ? branch : item));
    if (this.personService.branch()?.id === branch.id) this.personService.showBranch(branch);
  }

  remove(id: string): void {
    this.replaceAll(this.branches().filter((branch) => branch.id !== id));
    if (this.personService.branch()?.id === id) this.personService.showBranch(null);
  }

  replaceAll(branches: FamilyBranch[]): void {
    if (!globalThis.localStorage) throw new Error('A helyi tárhely nem érhető el.');
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(branches));
    this.branches.set(branches);
  }
}

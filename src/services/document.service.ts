import { Injectable, effect, inject, signal } from '@angular/core';
import { Document, DocumentData } from '../models/document';
import { PersonService } from './person.service';

const STORAGE_KEY = 'kindex.documents';

@Injectable({ providedIn: 'root' })
export class DocumentService {
  private readonly personService = inject(PersonService);
  readonly documents = signal<Document[]>([]);

  constructor() {
    try {
      const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
      if (raw) this.documents.set(JSON.parse(raw));
    } catch (error) {
      console.error('A dokumentumok betöltése nem sikerült.', error);
    }

    effect(() => {
      const existing = new Set(this.personService.persons().map((person) => person.id));
      const current = this.documents();
      if (current.every((doc) => doc.personIds.length && doc.personIds.every((id) => existing.has(id)))) return;
      this.replaceAll(current
        .map((doc) => ({ ...doc, personIds: doc.personIds.filter((id) => existing.has(id)) }))
        .filter((doc) => doc.personIds.length));
    });
  }

  forPerson(id: string): Document[] {
    return this.documents().filter((doc) => doc.personIds.includes(id));
  }

  replaceAll(documents: Document[]): void {
    if (!globalThis.localStorage) throw new Error('A helyi tárhely nem érhető el.');
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(documents));
    this.documents.set(documents);
  }

  add(data: DocumentData): void {
    this.replaceAll([...this.documents(), { ...data, id: crypto.randomUUID() }]);
  }

  update(id: string, data: DocumentData): void {
    this.replaceAll(this.documents().map((doc) => doc.id === id ? { ...data, id } : doc));
  }

  remove(id: string): void {
    this.replaceAll(this.documents().filter((doc) => doc.id !== id));
  }
}

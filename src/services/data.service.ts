import { Injectable, inject } from '@angular/core';
import { Person, StoredPerson, migratePerson } from '../models/person';
import { Document } from '../models/document';
import { SourceImage } from '../models/source-image';
import { ImageService } from './image.service';
import { PersonService } from './person.service';
import { DocumentService } from './document.service';
import { Fact } from '../models/fact';
import { FactService } from './fact.service';

interface ExportFile {
  app: 'kindex';
  version: 1;
  exportedAt: string;
  rootId: string | null;
  persons: Person[];
  images: SourceImage[];
  documents: Document[];
  facts: Fact[];
}

@Injectable({ providedIn: 'root' })
export class DataService {
  private readonly personService = inject(PersonService);
  private readonly imageService = inject(ImageService);
  private readonly documentService = inject(DocumentService);
  private readonly factService = inject(FactService);

  exportToFile(): void {
    const data: ExportFile = {
      app: 'kindex',
      version: 1,
      exportedAt: new Date().toISOString(),
      rootId: this.personService.rootId(),
      persons: this.personService.persons(),
      images: this.imageService.images(),
      documents: this.documentService.documents(),
      facts: this.factService.facts(),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `kindex-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async importFromFile(file: File): Promise<void> {
    let data: Partial<ExportFile>;
    try {
      data = JSON.parse(await file.text());
    } catch {
      throw new Error('A fájl nem érvényes JSON.');
    }
    if (data?.app !== 'kindex' || !Array.isArray(data.persons)) {
      throw new Error('A fájl nem KINdex exportfájl.');
    }

    const persons = data.persons as StoredPerson[];
    const ids = new Set(persons.map((p) => p?.id));
    const validPerson = (p: StoredPerson) =>
      typeof p?.id === 'string' &&
      typeof p.firstName === 'string' &&
      typeof p.lastName === 'string' &&
      (p.gender === 'male' || p.gender === 'female') &&
      (p.deceased === undefined || typeof p.deceased === 'boolean') &&
      [p.birthDate, p.deathDate].every((date) => date === undefined || (typeof date === 'string' && (date === '' || /^\d{4}/.test(date)))) &&
      [p.birthPlace, p.deathPlace].every((place) => place === undefined || typeof place === 'string') &&
      [p.birthYear, p.deathYear].every((year) => year === undefined || (Number.isInteger(year) && year >= 1 && year <= 9999));
    if (!persons.length || !persons.every(validPerson) || ids.size !== persons.length) {
      throw new Error('A fájlban hibás személyadatok találhatók.');
    }
    if (typeof data.rootId !== 'string' || !ids.has(data.rootId)) {
      throw new Error('A fájlból hiányzik a családfa kiinduló személye.');
    }

    const images = (Array.isArray(data.images) ? data.images : [])
      .filter((i) => typeof i?.id === 'string' && Array.isArray(i.personIds) && Array.isArray(i.marks))
      .map((i) => ({ ...i, personIds: i.personIds.filter((id) => ids.has(id)) }))
      .filter((i) => i.personIds.length);

    if (data.documents !== undefined && (!Array.isArray(data.documents) ||
      !data.documents.every((doc) =>
        typeof doc?.id === 'string' && typeof doc.name === 'string' && !!doc.name.trim() &&
        typeof doc.description === 'string' && typeof doc.content === 'string' &&
        Array.isArray(doc.personIds) && doc.personIds.length > 0 &&
        doc.personIds.every((id) => typeof id === 'string' && ids.has(id))) ||
      new Set(data.documents.map((doc) => doc.id)).size !== data.documents.length)) {
      throw new Error('A fájlban hibás dokumentumadatok találhatók.');
    }
    const documents = data.documents ?? [];

    if (data.facts !== undefined && (!Array.isArray(data.facts) ||
      !data.facts.every((fact) =>
        typeof fact?.id === 'string' && !!fact.id &&
        typeof fact.name === 'string' && !!fact.name.trim() &&
        (fact.date === undefined || typeof fact.date === 'string') &&
        (fact.place === undefined || typeof fact.place === 'string') &&
        Array.isArray(fact.personIds) && fact.personIds.length > 0 &&
        fact.personIds.every((id) => typeof id === 'string' && ids.has(id)) &&
        new Set(fact.personIds).size === fact.personIds.length) ||
      new Set(data.facts.map((fact) => fact.id)).size !== data.facts.length)) {
      throw new Error('A fájlban hibás tényadatok találhatók.');
    }
    const facts = data.facts ?? [];

    this.personService.replaceAll(persons.map(migratePerson), data.rootId);
    this.imageService.replaceAll(images);
    this.documentService.replaceAll(documents);
    this.factService.replaceAll(facts);
  }

  clearAll(): void {
    this.personService.replaceAll([], null);
    this.imageService.replaceAll([]);
    this.documentService.replaceAll([]);
    this.factService.replaceAll([]);
  }
}

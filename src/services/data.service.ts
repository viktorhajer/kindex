import { Injectable, inject } from '@angular/core';
import { Person } from '../models/person';
import { SourceImage } from '../models/source-image';
import { ImageService } from './image.service';
import { PersonService } from './person.service';

interface ExportFile {
  app: 'kindex';
  version: 1;
  exportedAt: string;
  rootId: string | null;
  persons: Person[];
  images: SourceImage[];
}

@Injectable({ providedIn: 'root' })
export class DataService {
  private readonly personService = inject(PersonService);
  private readonly imageService = inject(ImageService);

  exportToFile(): void {
    const data: ExportFile = {
      app: 'kindex',
      version: 1,
      exportedAt: new Date().toISOString(),
      rootId: this.personService.rootId(),
      persons: this.personService.persons(),
      images: this.imageService.images(),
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

    const persons = data.persons as Person[];
    const ids = new Set(persons.map((p) => p?.id));
    const validPerson = (p: Person) =>
      typeof p?.id === 'string' &&
      typeof p.firstName === 'string' &&
      typeof p.lastName === 'string' &&
      (p.gender === 'male' || p.gender === 'female');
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

    this.personService.replaceAll(persons, data.rootId);
    this.imageService.replaceAll(images);
  }

  clearAll(): void {
    this.personService.replaceAll([], null);
    this.imageService.replaceAll([]);
  }
}

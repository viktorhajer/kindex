import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { SourceImage, SourceImageData } from '../models/source-image';
import { PersonService } from './person.service';

const STORAGE_KEY = 'kindex.images';

@Injectable({ providedIn: 'root' })
export class ImageService {
  private readonly personService = inject(PersonService);
  readonly images = signal<SourceImage[]>([]);

  readonly countsByPerson = computed(() => {
    const counts = new Map<string, number>();
    for (const img of this.images()) {
      for (const id of new Set(img.personIds)) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  });

  constructor() {
    this.load();
    // Törölt személyekhez tartozó kapcsolatok eltávolítása; személy nélküli forrás törlése
    effect(() => {
      const existing = new Set(this.personService.persons().map((p) => p.id));
      const current = this.images();
      const clean = (img: SourceImage) =>
        img.personIds.every((id) => existing.has(id)) &&
        !!img.personIds.length &&
        img.marks.every((m) => !m.personId || existing.has(m.personId));
      if (current.every(clean)) return;
      this.images.set(
        current
          .map((img) => ({
            ...img,
            personIds: img.personIds.filter((id) => existing.has(id)),
            marks: img.marks.map((m) => (m.personId && !existing.has(m.personId) ? { ...m, personId: undefined } : m)),
          }))
          .filter((img) => img.personIds.length),
      );
      this.save();
    });
  }

  forPerson(personId: string): SourceImage[] {
    return this.images().filter((img) => img.personIds.includes(personId));
  }

  replaceAll(images: SourceImage[]): void {
    this.images.set(images);
    this.save();
  }

  add(data: SourceImageData): void {
    this.images.update((list) => [...list, { ...data, id: crypto.randomUUID() }]);
    this.save();
  }

  update(id: string, data: SourceImageData): void {
    this.images.update((list) => list.map((img) => (img.id === id ? { ...data, id } : img)));
    this.save();
  }

  remove(id: string): void {
    this.images.update((list) => list.filter((img) => img.id !== id));
    this.save();
  }

  private load(): void {
    try {
      const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
      if (raw) this.images.set(JSON.parse(raw));
    } catch {
      // sérült adat esetén üres állapotból indulunk
    }
  }

  private save(): void {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.images()));
    } catch {
      // a mentés opcionális
    }
  }
}

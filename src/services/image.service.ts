import { Injectable, computed, inject, signal } from '@angular/core';
import { SourceImage, SourceImageData } from '../models/source-image';
import { Media } from '../models/media';
import { MediaService } from './media.service';
import { PersonService } from './person.service';

@Injectable({ providedIn: 'root' })
export class ImageService {
  private readonly mediaService = inject(MediaService);
  private readonly personService = inject(PersonService);
  readonly images = signal<SourceImage[]>([]);
  readonly ready = this.load();
  private pending: Promise<void> = Promise.resolve();

  readonly countsByPerson = computed(() => {
    const counts = new Map<string, number>();
    for (const img of this.images()) {
      for (const id of new Set(img.personIds)) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  });

  forPerson(personId: string): SourceImage[] {
    return this.images().filter((img) => img.personIds.includes(personId));
  }

  replaceAllWithMedia(images: SourceImage[], media: Media[]): Promise<void> {
    const operation = this.pending.then(async () => {
      await this.ready;
      await this.mediaService.replaceLibrary(media, images);
      this.images.set(images);
    });
    this.pending = operation.catch(() => {});
    return operation;
  }

  add(data: SourceImageData, file: Blob): Promise<void> {
    return this.change((images) => [...images, { ...data, id: crypto.randomUUID(), file }]);
  }

  update(id: string, data: SourceImageData, file: Blob | null): Promise<void> {
    return this.change((images) => {
      const existing = images.find((image) => image.id === id);
      if (!existing) throw new Error('A forrás nem található.');
      return images.map((image) => image.id === id ? { ...data, id, file: file ?? existing.file } : image);
    });
  }

  remove(id: string): Promise<void> {
    return this.change((images) => images.filter((image) => image.id !== id));
  }

  removeMissingPeople(personIds: ReadonlySet<string>): Promise<void> {
    return this.change((images) => this.cleanPeople(images, personIds));
  }

  private async load(): Promise<void> {
    const stored = await this.mediaService.loadSources();
    const images = this.cleanPeople(stored, new Set(this.personService.persons().map((person) => person.id)));
    if (stored.length !== images.length || images.some((image, index) => image !== stored[index])) {
      const ids = new Set(images.map((image) => image.id));
      await this.mediaService.writeSources((store) => {
        for (const image of stored) if (!ids.has(image.id)) store.delete(image.id);
        for (const image of images) if (!stored.includes(image)) store.put(image);
      });
    }
    this.images.set(images);
  }

  private cleanPeople(images: SourceImage[], personIds: ReadonlySet<string>): SourceImage[] {
    return images.flatMap((image) => {
      const linked = image.personIds.filter((id) => personIds.has(id));
      if (!linked.length) return [];
      if (linked.length === image.personIds.length &&
          image.marks.every((mark) => !mark.personId || personIds.has(mark.personId))) return [image];
      return [{
        ...image,
        personIds: linked,
        marks: image.marks.map((mark) =>
          mark.personId && !personIds.has(mark.personId) ? { ...mark, personId: undefined } : mark),
      }];
    });
  }

  private change(update: (images: SourceImage[]) => SourceImage[]): Promise<void> {
    const operation = this.pending.then(async () => {
      await this.ready;
      const previous = this.images();
      const images = update(previous);
      const previousById = new Map(previous.map((image) => [image.id, image]));
      const nextIds = new Set(images.map((image) => image.id));
      await this.mediaService.writeSources((store) => {
        for (const image of previous) if (!nextIds.has(image.id)) store.delete(image.id);
        for (const image of images) if (previousById.get(image.id) !== image) store.put(image);
      });
      this.images.set(images);
    });
    this.pending = operation.catch(() => {});
    return operation;
  }
}

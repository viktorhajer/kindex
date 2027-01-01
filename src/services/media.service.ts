import { Injectable, signal } from '@angular/core';
import { retainLinkedMarkPeople } from '../models/image-mark';
import { Media, MediaData } from '../models/media';
import { SourceImage } from '../models/source-image';

const WRITE_TIMEOUT_MS = 30_000;
const LEGACY_SOURCES_KEY = 'kindex.images';

export class LibraryWriteTimeoutError extends Error {
  constructor() {
    super('A mentés túl sokáig tartott. Zárd be a többi KINdex lapot, majd próbáld újra.');
  }
}

@Injectable({ providedIn: 'root' })
export class MediaService {
  readonly media = signal<Media[]>([]);
  readonly blocked = signal(false);
  private readonly database = this.open();
  readonly ready = this.load();

  constructor() {
    void this.ready.catch((error) => console.error('A médiatár nem érhető el.', error));
  }

  forPerson(id: string): Media[] {
    return this.media().filter((item) => item.personIds.includes(id));
  }

  async add(data: MediaData, file: Blob): Promise<void> {
    await this.ready;
    const item: Media = { ...data, id: crypto.randomUUID(), file };
    await this.write((store) => store.put(item));
    this.media.update((items) => [...items, item]);
  }

  async update(id: string, data: MediaData): Promise<void> {
    await this.ready;
    const existing = this.media().find((item) => item.id === id);
    if (!existing) throw new Error('A média nem található.');
    const item: Media = { ...data, id, file: existing.file };
    await this.write((store) => store.put(item));
    this.media.update((items) => items.map((current) => current.id === id ? item : current));
  }

  async remove(id: string): Promise<void> {
    await this.ready;
    await this.write((store) => store.delete(id));
    this.media.update((items) => items.filter((item) => item.id !== id));
  }

  async replaceAll(items: Media[]): Promise<void> {
    await this.ready;
    await this.write((store) => {
      store.clear();
      for (const item of items) store.put(item);
    });
    this.media.set(items);
  }

  async removeMissingPeople(ids: ReadonlySet<string>): Promise<void> {
    await this.ready;
    await this.replaceAll(this.media().flatMap((item) => {
      const personIds = item.personIds.filter((id) => ids.has(id));
      if (!personIds.length) return [];
      return [{
        ...item,
        personIds,
        ...(item.marks ? { marks: retainLinkedMarkPeople(item.marks, personIds) } : {}),
      }];
    }));
  }

  async loadSources(): Promise<SourceImage[]> {
    const db = await this.database;
    await this.migrateSources();
    return new Promise((resolve, reject) => {
      const request = db.transaction('sources').objectStore('sources').getAll();
      request.onsuccess = () => resolve(request.result as SourceImage[]);
      request.onerror = () => reject(request.error ?? new Error('A források nem olvashatók.'));
    });
  }

  async writeSources(action: (store: IDBObjectStore) => void): Promise<void> {
    await this.transact(['sources'], (transaction) => action(transaction.objectStore('sources')));
  }

  async replaceLibrary(media: Media[], sources: SourceImage[]): Promise<void> {
    await this.ready;
    await this.transact(['media', 'sources'], (transaction) => {
      const mediaStore = transaction.objectStore('media');
      const sourceStore = transaction.objectStore('sources');
      mediaStore.clear();
      sourceStore.clear();
      for (const item of media) mediaStore.put(item);
      for (const source of sources) sourceStore.put(source);
    });
    this.media.set(media);
  }

  private open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('kindex.media', 2);
      request.onupgradeneeded = (event) => {
        this.blocked.set(false);
        if (event.oldVersion < 1) request.result.createObjectStore('media', { keyPath: 'id' });
        if (event.oldVersion < 2) request.result.createObjectStore('sources', { keyPath: 'id' });
      };
      request.onsuccess = () => {
        this.blocked.set(false);
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
      request.onerror = () => {
        this.blocked.set(false);
        reject(request.error ?? new Error('A médiatár nem nyitható meg.'));
      };
      request.onblocked = () => this.blocked.set(true);
    });
  }

  private async migrateSources(): Promise<void> {
    const raw = globalThis.localStorage?.getItem(LEGACY_SOURCES_KEY);
    if (!raw) return;
    const images: unknown = JSON.parse(raw);
    if (!Array.isArray(images) || !images.every((image) =>
      image && typeof image.id === 'string' && Array.isArray(image.personIds) && Array.isArray(image.marks)) ||
      new Set(images.map((image) => image.id)).size !== images.length) {
      throw new Error('A korábbi forrásadatok hibásak.');
    }
    await this.writeSources((store) => {
      for (const image of images) {
        const request = store.get(image.id);
        request.onsuccess = () => {
          if (request.result === undefined) store.add(image);
        };
      }
    });
    try {
      globalThis.localStorage?.removeItem(LEGACY_SOURCES_KEY);
    } catch (error) {
      console.error('A korábbi forrásadatok eltávolítása nem sikerült.', error);
    }
  }

  private async load(): Promise<void> {
    const db = await this.database;
    const items = await new Promise<Media[]>((resolve, reject) => {
      const request = db.transaction('media').objectStore('media').getAll();
      request.onsuccess = () => resolve(request.result as Media[]);
      request.onerror = () => reject(request.error ?? new Error('A médiatár nem olvasható.'));
    });
    this.media.set(items);
  }

  private async write(action: (store: IDBObjectStore) => void): Promise<void> {
    await this.transact(['media'], (transaction) => action(transaction.objectStore('media')));
  }

  private async transact(stores: string[], action: (transaction: IDBTransaction) => void): Promise<void> {
    const db = await this.database;
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(stores, 'readwrite');
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        try {
          transaction.abort();
        } catch (error) {
          if (error instanceof DOMException && error.name === 'InvalidStateError') return;
          reject(error);
        }
      }, WRITE_TIMEOUT_MS);
      transaction.oncomplete = () => {
        clearTimeout(timer);
        resolve();
      };
      transaction.onabort = () => {
        clearTimeout(timer);
        reject(timedOut ? new LibraryWriteTimeoutError()
          : transaction.error ?? new Error('A médiatár mentése nem sikerült.'));
      };
      try {
        action(transaction);
      } catch (error) {
        clearTimeout(timer);
        transaction.abort();
        reject(error);
      }
    });
  }
}

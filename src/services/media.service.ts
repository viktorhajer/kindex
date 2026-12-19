import { Injectable, signal } from '@angular/core';
import { Media, MediaData } from '../models/media';

@Injectable({ providedIn: 'root' })
export class MediaService {
  readonly media = signal<Media[]>([]);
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

  private open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('kindex.media', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('media', { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('A médiatár nem nyitható meg.'));
      request.onblocked = () => reject(new Error('A médiatár megnyitását egy másik lap akadályozza.'));
    });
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
    const db = await this.database;
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('media', 'readwrite');
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error('A média mentése nem sikerült.'));
      transaction.onerror = () => reject(transaction.error ?? new Error('A média mentése nem sikerült.'));
      action(transaction.objectStore('media'));
    });
  }
}

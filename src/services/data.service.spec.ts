import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataService } from './data.service';
import { PersonService } from './person.service';
import { DocumentService } from './document.service';

const legacyPerson = { id: '1', firstName: 'Anna', lastName: 'Nagy', gender: 'female', birthYear: 1842, deathYear: 1901 };

describe('person date migration', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('loads and persists migrated local data', () => {
    localStorage.setItem('kindex.data', JSON.stringify({ persons: [legacyPerson], rootId: '1' }));
    const service = TestBed.inject(PersonService);
    expect(service.get('1')?.birthDate).toBe('1842');
    expect(service.get('1')?.deceased).toBe(true);
    const stored = JSON.parse(localStorage.getItem('kindex.data')!);
    expect(stored.persons[0].deathDate).toBe('1901');
    expect(stored.persons[0].deceased).toBe(true);
    expect(stored.persons[0]).not.toHaveProperty('birthYear');
  });

  it('imports legacy data and retains full dates and places on import', async () => {
    const dataService = TestBed.inject(DataService);
    const personService = TestBed.inject(PersonService);
    const importPerson = (person: object) =>
      dataService.importFromFile({
        text: async () => JSON.stringify({ app: 'kindex', persons: [person], rootId: '1' }),
      } as File);

    await importPerson(legacyPerson);
    expect(personService.get('1')?.birthDate).toBe('1842');
    expect(personService.get('1')?.deceased).toBe(true);
    await importPerson({ ...legacyPerson, birthDate: '1842. június 3.', birthPlace: 'Budapest' });
    expect(personService.get('1')?.birthDate).toBe('1842. június 3.');
    expect(personService.get('1')?.birthPlace).toBe('Budapest');
    await importPerson({ ...legacyPerson, deceased: false });
    expect(personService.get('1')?.deceased).toBe(false);
    await expect(importPerson({ ...legacyPerson, deceased: 'igen' })).rejects.toThrow('hibás személyadatok');
    await expect(importPerson({ ...legacyPerson, birthDate: 'rossz dátum' })).rejects.toThrow('hibás személyadatok');
  });

  it('imports documents, rejects malformed documents and clears documents on legacy import', async () => {
    const dataService = TestBed.inject(DataService);
    const documents = TestBed.inject(DocumentService);
    const doc = { id: 'd', name: 'Napló', description: 'Leírás', content: '# Cím', personIds: ['1'] };
    const load = (extra: object) => dataService.importFromFile({
      text: async () => JSON.stringify({ app: 'kindex', persons: [legacyPerson], rootId: '1', ...extra }),
    } as File);
    await load({ documents: [doc] });
    expect(documents.documents()).toEqual([doc]);
    expect(JSON.parse(localStorage.getItem('kindex.documents')!)).toEqual([doc]);
    await expect(load({ documents: [{ ...doc, personIds: ['missing'] }] })).rejects.toThrow('hibás dokumentumadatok');
    expect(documents.documents()).toEqual([doc]);
    await load({});
    expect(documents.documents()).toEqual([]);
  });

  it('includes document contents in exports', () => {
    const dataService = TestBed.inject(DataService);
    const documents = TestBed.inject(DocumentService);
    const doc = { id: 'd', name: 'Napló', description: 'Leírás', content: '# Cím', personIds: ['1'] };
    documents.replaceAll([doc]);
    let payload = '';
    vi.stubGlobal('Blob', class {
      constructor(parts: string[]) { payload = parts.join(''); }
    });
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:test', revokeObjectURL: () => {} });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    dataService.exportToFile();
    expect(JSON.parse(payload).documents).toEqual([doc]);
  });
});

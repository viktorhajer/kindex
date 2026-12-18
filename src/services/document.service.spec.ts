import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentService } from './document.service';
import { PersonService } from './person.service';

describe('DocumentService', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  it('persists changes and removes only deleted person links until none remain', () => {
    const people = TestBed.inject(PersonService);
    people.persons.set([
      { id: '1', lastName: 'Nagy', firstName: 'Anna', gender: 'female' },
      { id: '2', lastName: 'Kiss', firstName: 'Béla', gender: 'male' },
    ]);
    const service = TestBed.inject(DocumentService);
    service.add({ name: 'Napló', description: 'Leírás', content: '# Cím', personIds: ['1', '2'] });
    const doc = service.documents()[0];
    expect(JSON.parse(localStorage.getItem('kindex.documents')!)[0].content).toBe('# Cím');
    expect(service.forPerson('2')[0].id).toBe(doc.id);
    service.update(doc.id, { ...doc, content: '**Módosított**' });
    expect(service.documents()[0].content).toBe('**Módosított**');

    people.persons.set([people.persons()[1]]);
    TestBed.tick();
    expect(service.documents()[0].personIds).toEqual(['2']);
    people.persons.set([]);
    TestBed.tick();
    expect(service.documents()).toEqual([]);
    expect(JSON.parse(localStorage.getItem('kindex.documents')!)).toEqual([]);
  });

  it('does not update in-memory data when storage fails', () => {
    const service = TestBed.inject(DocumentService);
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('full'); });
    expect(() => service.add({ name: 'Napló', description: '', content: '', personIds: ['1'] })).toThrow('full');
    expect(service.documents()).toEqual([]);
  });
});

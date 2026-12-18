import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PersonData } from '../models/person';
import { PersonService } from './person.service';

describe('adding a child', () => {
  const child: PersonData = { lastName: 'Nagy', firstName: 'Anna', gender: 'female', deceased: false };

  beforeEach(() => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  it.each(['male', 'female'] as const)('creates a new root linked to its %s parent and persists it', (gender) => {
    const service = TestBed.inject(PersonService);
    const parent = service.createFirst({ lastName: 'Nagy', firstName: 'Szülő', gender });
    const ancestor = service.addParent(parent.id, { lastName: 'Nagy', firstName: 'Nagyszülő', gender: 'male' })!;
    service.select(parent.id);
    const created = service.addChild(parent.id, child)!;

    expect(created[gender === 'male' ? 'fatherId' : 'motherId']).toBe(parent.id);
    expect(service.rootId()).toBe(created.id);
    expect(service.selectedId()).toBe(created.id);
    expect(service.focusRequest()?.id).toBe(created.id);
    expect(service.expandedIds().has(created.id)).toBe(true);
    expect(service.expandedIds().has(parent.id)).toBe(true);
    expect(service.treeData()?.children?.some((node) => node.person?.id === parent.id)).toBe(true);
    expect(service.generations().get(ancestor.id)).toBe(3);
    expect(service.addChild(parent.id, child)).toBeNull();
    const persisted = JSON.parse(localStorage.getItem('kindex.data')!);
    expect(persisted.rootId).toBe(created.id);
    expect(persisted.persons).toHaveLength(3);
    const reloaded = new PersonService();
    expect(reloaded.rootId()).toBe(created.id);
    expect(reloaded.get(created.id)?.[gender === 'male' ? 'fatherId' : 'motherId']).toBe(parent.id);
  });
});

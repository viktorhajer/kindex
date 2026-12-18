import { Component, output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FamilyTree } from '../component/family-tree/family-tree';
import { Gender, Person } from '../models/person';
import { ImageService } from '../services/image.service';
import { PersonService } from '../services/person.service';
import { App } from './app';

@Component({ selector: 'app-family-tree', template: '' })
class FamilyTreeStub {
  readonly addParent = output<{ childId: string; gender: Gender }>();
  readonly sourcesOpened = output<[Person, Person]>();
}

describe('favorite navigation', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('opens favorites before export and reveals a collapsed ancestor when selected', () => {
    TestBed.overrideComponent(App, { remove: { imports: [FamilyTree] }, add: { imports: [FamilyTreeStub] } });
    const service = TestBed.inject(PersonService);
    service.persons.set([
      { id: 'root', lastName: 'Nagy', firstName: 'Anna', gender: 'female', fatherId: 'parent' },
      { id: 'parent', lastName: 'Nagy', firstName: 'Béla', gender: 'male', favorite: true, birthDate: '1900. január' },
    ]);
    service.rootId.set('root');
    service.expandedIds.set(new Set());
    service.select(null);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const actions = fixture.nativeElement.querySelectorAll('.actions button') as NodeListOf<HTMLButtonElement>;
    expect(actions[0].title).toBe('Források');
    expect(actions[1].title).toBe('Kedvencek');
    expect(actions[2].title).toBe('Exportálás');
    actions[1].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-favorites-dialog')).not.toBeNull();
    (fixture.nativeElement.querySelector('.favorite') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(service.selectedId()).toBe('parent');
    expect(service.expandedIds().has('root')).toBe(true);
    expect(service.focusRequest()?.id).toBe('parent');
    expect(fixture.nativeElement.querySelector('app-favorites-dialog')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-person-sidebar')).not.toBeNull();
  });

  it('opens a source from the global list and returns after editing or deletion', () => {
    TestBed.overrideComponent(App, { remove: { imports: [FamilyTree] }, add: { imports: [FamilyTreeStub] } });
    const people = TestBed.inject(PersonService);
    people.persons.set([{ id: 'root', lastName: 'Nagy', firstName: 'Anna', gender: 'female' }]);
    people.rootId.set('root');
    const images = TestBed.inject(ImageService);
    images.images.set([{
      id: 'source', fileName: 'lap.jpg', type: 'photo', note: 'régi', personIds: ['root'], marks: [],
    }]);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('button[title="Források"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const search = fixture.nativeElement.querySelector('app-all-sources-dialog input') as HTMLInputElement;
    search.value = 'LAP';
    search.dispatchEvent(new Event('input'));
    const type = fixture.nativeElement.querySelector('app-all-sources-dialog select') as HTMLSelectElement;
    type.value = 'photo';
    type.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('app-all-sources-dialog .open') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-image-dialog h2')?.textContent).toContain('Forrás adatai');
    (fixture.nativeElement.querySelector('app-image-dialog .footer button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-all-sources-dialog')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-all-sources-dialog .open')?.textContent).toContain('lap.jpg');
    expect((fixture.nativeElement.querySelector('app-all-sources-dialog input') as HTMLInputElement).value).toBe('LAP');
    expect((fixture.nativeElement.querySelector('app-all-sources-dialog select') as HTMLSelectElement).value).toBe('photo');

    (fixture.nativeElement.querySelector('app-all-sources-dialog .open') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('app-image-dialog .footer .danger') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('app-confirm-dialog .danger') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-all-sources-dialog')?.textContent).toContain('Nincs csatolt forrás.');
  });

  it('only enables adding a child to the current root and opens the child form', async () => {
    TestBed.overrideComponent(App, { remove: { imports: [FamilyTree] }, add: { imports: [FamilyTreeStub] } });
    const service = TestBed.inject(PersonService);
    service.persons.set([
      { id: 'root', lastName: 'Nagy', firstName: 'Anna', gender: 'female', fatherId: 'parent' },
      { id: 'parent', lastName: 'Nagy', firstName: 'Béla', gender: 'male' },
    ]);
    service.rootId.set('root');
    service.select('parent');
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const childButton = () => fixture.nativeElement.querySelector('button[title="Gyermek hozzáadása"]') as HTMLButtonElement;
    expect(childButton().disabled).toBe(true);
    childButton().click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-person-dialog')).toBeNull();

    service.select('root');
    fixture.detectChanges();
    expect(childButton().disabled).toBe(false);
    childButton().click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('app-person-dialog h2')?.textContent).toContain('Gyermek hozzáadása');
    for (const [name, value] of [['lastName', 'Nagy'], ['firstName', 'Gyermek']]) {
      const input = fixture.nativeElement.querySelector(`app-person-dialog input[name="${name}"]`) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('app-person-dialog form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    const child = service.get(service.rootId())!;
    expect(child.firstName).toBe('Gyermek');
    expect(child.motherId).toBe('root');
    expect(service.selectedId()).toBe(child.id);
    expect(fixture.nativeElement.querySelector('app-person-dialog')).toBeNull();
    expect(childButton().disabled).toBe(false);
    service.select('root');
    fixture.detectChanges();
    expect(childButton().disabled).toBe(true);
  });

  it('creates, reopens and deletes a document from the sidebar', async () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
    TestBed.overrideComponent(App, { remove: { imports: [FamilyTree] }, add: { imports: [FamilyTreeStub] } });
    const people = TestBed.inject(PersonService);
    people.persons.set([{ id: 'root', lastName: 'Nagy', firstName: 'Anna', gender: 'female' }]);
    people.rootId.set('root');
    people.select('root');
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const sidebar = fixture.nativeElement.querySelector('app-person-sidebar') as HTMLElement;
    const tools = sidebar.querySelector('.tools')!;
    const upload = tools.querySelector('[title="Forrás feltöltése"]')!;
    const create = tools.querySelector('[title="Dokumentum létrehozása"]') as HTMLButtonElement;
    expect(upload.nextElementSibling).toBe(create);
    expect(create.nextElementSibling?.getAttribute('title')).toBe('Törlés');
    create.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const name = fixture.nativeElement.querySelector('app-document-dialog input[name="name"]') as HTMLInputElement;
    const content = fixture.nativeElement.querySelector('app-document-dialog textarea[name="content"]') as HTMLTextAreaElement;
    name.value = 'Családi napló';
    name.dispatchEvent(new Event('input'));
    content.value = '# Történet\n\n**Markdown**';
    content.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('app-document-dialog form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    const documentButton = sidebar.querySelector('.document') as HTMLButtonElement;
    expect(documentButton.textContent).toContain('Családi napló');
    documentButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect((fixture.nativeElement.querySelector('app-document-dialog textarea[name="content"]') as HTMLTextAreaElement).value)
      .toBe('# Történet\n\n**Markdown**');
    (fixture.nativeElement.querySelector('app-document-dialog .footer .danger') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('app-document-dialog app-confirm-dialog .danger') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(sidebar.querySelector('.document')).toBeNull();
    expect(JSON.parse(localStorage.getItem('kindex.documents')!)).toEqual([]);
  });
});

import { Injectable, computed, signal } from '@angular/core';
import { FamilyBranch } from '../models/family-branch';
import { Gender, Person, PersonData, StoredPerson, TreeNode, migratePerson } from '../models/person';

const STORAGE_KEY = 'kindex.data';

interface StoredData {
  persons: StoredPerson[];
  rootId: string | null;
}

@Injectable({ providedIn: 'root' })
export class PersonService {
  readonly persons = signal<Person[]>([]);
  readonly rootId = signal<string | null>(null);
  readonly expandedIds = signal<ReadonlySet<string>>(new Set());
  readonly selectedId = signal<string | null>(null);
  readonly focusRequest = signal<{ id: string; delay: number; seq: number } | null>(null);
  // Ha ki van választva, a diagram csak ezt a családfa-részletet mutatja
  readonly branch = signal<FamilyBranch | null>(null);
  private readonly collapsedBranchIds = signal<ReadonlySet<string>>(new Set());
  private focusSeq = 0;

  readonly hasData = computed(() => this.rootId() !== null);
  readonly selected = computed(() => this.get(this.selectedId()));

  readonly generations = computed(() => {
    const map = new Map<string, number>();
    const rootId = this.rootId();
    if (!rootId) return map;
    let level = [rootId];
    for (let gen = 1; level.length; gen++) {
      const next: string[] = [];
      for (const id of level) {
        if (map.has(id)) continue;
        map.set(id, gen);
        const p = this.get(id);
        if (p?.fatherId) next.push(p.fatherId);
        if (p?.motherId) next.push(p.motherId);
      }
      level = next;
    }
    return map;
  });

  readonly treeData = computed<TreeNode | null>(() => {
    const branch = this.branch();
    const root = this.get(branch?.personId ?? this.rootId());
    return root ? this.buildNode(root, branch?.generations ?? Infinity) : null;
  });

  constructor() {
    this.load();
  }

  get(id: string | null | undefined): Person | undefined {
    return id ? this.persons().find((p) => p.id === id) : undefined;
  }

  hasParents(person: Person): boolean {
    return !!(person.fatherId || person.motherId);
  }

  freeParentGenders(person: Person): Gender[] {
    const free: Gender[] = [];
    if (!person.fatherId) free.push('male');
    if (!person.motherId) free.push('female');
    return free;
  }

  replaceAll(persons: Person[], rootId: string | null): void {
    this.persons.set(persons);
    this.rootId.set(rootId);
    this.expandedIds.set(new Set());
    this.selectedId.set(null);
    this.focusRequest.set(null);
    this.branch.set(null);
    this.save();
  }

  createFirst(data: PersonData): Person {
    const person: Person = { ...data, id: crypto.randomUUID() };
    this.persons.set([person]);
    this.rootId.set(person.id);
    this.expandedIds.set(new Set());
    this.selectedId.set(null);
    this.save();
    return person;
  }

  addParent(childId: string, data: PersonData): Person | null {
    const child = this.get(childId);
    if (!child) return null;
    const isFather = data.gender === 'male';
    if (isFather ? child.fatherId : child.motherId) return null;

    const parent: Person = { ...data, id: crypto.randomUUID() };
    const link = isFather ? { fatherId: parent.id } : { motherId: parent.id };
    this.persons.update((list) => [...list.map((p) => (p.id === childId ? { ...p, ...link } : p)), parent]);
    this.expandedIds.update((s) => new Set(s).add(childId));
    this.save();
    return parent;
  }

  addChild(parentId: string, data: PersonData): Person | null {
    const parent = this.get(parentId);
    if (!parent || this.rootId() !== parentId ||
        this.persons().some((person) => person.fatherId === parentId || person.motherId === parentId)) return null;

    const link = parent.gender === 'male' ? { fatherId: parent.id } : { motherId: parent.id };
    const child: Person = { ...data, id: crypto.randomUUID(), ...link };
    this.persons.update((list) => [...list, child]);
    this.rootId.set(child.id);
    this.expandedIds.update((ids) => new Set(ids).add(child.id));
    this.reveal(child.id);
    this.save();
    return child;
  }

  update(id: string, data: PersonData): void {
    this.commitPersons(this.persons().map((p) => (p.id === id ? { ...p, ...data } : p)));
  }

  saveNote(personId: string, text: string, noteId?: string): void {
    const person = this.get(personId);
    if (!person) throw new Error('A jegyzethez tartozó személy nem található.');
    const notes = person.notes ?? [];
    if (noteId && !notes.some((note) => note.id === noteId)) {
      throw new Error('A jegyzet nem található.');
    }
    const updated = noteId
      ? notes.map((note) => note.id === noteId ? { ...note, text } : note)
      : [{ id: crypto.randomUUID(), text, createdAt: new Date().toISOString() }, ...notes];
    this.commitPersons(this.persons().map((p) => p.id === personId ? { ...p, notes: updated } : p));
  }

  removeNote(personId: string, noteId: string): void {
    const person = this.get(personId);
    if (!person) throw new Error('A jegyzethez tartozó személy nem található.');
    const notes = (person.notes ?? []).filter((note) => note.id !== noteId);
    this.commitPersons(this.persons().map((p) => p.id === personId ? { ...p, notes } : p));
  }

  private commitPersons(persons: Person[]): void {
    if (!globalThis.localStorage) throw new Error('A helyi tárhely nem érhető el.');
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify({ persons, rootId: this.rootId() } satisfies StoredData));
    this.persons.set(persons);
  }

  toggleFavorite(id: string): void {
    this.persons.update((list) => list.map((p) => (p.id === id ? { ...p, favorite: !p.favorite } : p)));
    this.save();
  }

  showBranch(branch: FamilyBranch | null): void {
    this.collapsedBranchIds.set(new Set());
    this.branch.set(branch);
    const selected = this.selectedId();
    if (branch && selected && !this.pathTo(branch.personId, selected, branch.generations)) this.selectedId.set(null);
  }

  isExpanded(id: string): boolean {
    return this.branch() ? !this.collapsedBranchIds().has(id) : this.expandedIds().has(id);
  }

  toggle(id: string): void {
    const ids = this.branch() ? this.collapsedBranchIds : this.expandedIds;
    ids.update((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  select(id: string | null): void {
    this.selectedId.set(id);
  }

  // Kinyitja az utat a gyökértől a személyig, kijelöli, és kéri a diagram odaléptetését
  reveal(id: string): void {
    const branch = this.branch();
    let path = branch ? this.pathTo(branch.personId, id, branch.generations) : null;
    if (path) {
      const opened = new Set(path.slice(0, -1));
      this.collapsedBranchIds.update((s) => new Set([...s].filter((x) => !opened.has(x))));
    } else {
      // A részleten kívüli személyhez a teljes családfára váltunk
      path = this.pathTo(this.rootId(), id);
      if (!path) return;
      this.branch.set(null);
      const ancestors = path.slice(0, -1);
      this.expandedIds.update((s) => new Set([...s, ...ancestors]));
    }
    const delay = this.selectedId() ? 0 : 320;
    this.selectedId.set(id);
    this.focusRequest.set({ id, delay, seq: ++this.focusSeq });
  }

  private pathTo(startId: string | null, targetId: string, generations = Infinity): string[] | null {
    const visit = (id: string | undefined, trail: string[]): string[] | null => {
      const p = this.get(id);
      if (!p) return null;
      const next = [...trail, p.id];
      if (p.id === targetId) return next;
      if (trail.length >= generations) return null;
      return visit(p.fatherId, next) ?? visit(p.motherId, next);
    };
    return visit(startId ?? undefined, []);
  }

  replacementRoot(id: string): Person | undefined {
    const person = this.get(id);
    if (!person || id !== this.rootId() || !!person.fatherId === !!person.motherId) return undefined;
    return this.get(person.fatherId || person.motherId);
  }

  // Törli a személyt és felmenőit, kivéve az egyetlen szülővel rendelkező gyökeret
  remove(id: string): void {
    const replacement = this.replacementRoot(id);
    const doomed = new Set<string>();
    const collect = (pid: string | undefined) => {
      const p = this.get(pid);
      if (!p || doomed.has(p.id)) return;
      doomed.add(p.id);
      collect(p.fatherId);
      collect(p.motherId);
    };
    if (replacement) doomed.add(id);
    else collect(id);

    const remaining = this.persons()
      .filter((p) => !doomed.has(p.id))
      .map((p) => ({
        ...p,
        fatherId: p.fatherId && doomed.has(p.fatherId) ? undefined : p.fatherId,
        motherId: p.motherId && doomed.has(p.motherId) ? undefined : p.motherId,
      }));
    this.persons.set(remaining);
    const rootId = this.rootId();
    if (rootId && doomed.has(rootId)) this.rootId.set(replacement?.id ?? null);
    const selectedId = this.selectedId();
    if (selectedId && doomed.has(selectedId)) this.selectedId.set(null);
    const focusRequest = this.focusRequest();
    if (focusRequest && doomed.has(focusRequest.id)) this.focusRequest.set(null);
    this.expandedIds.update((s) => new Set([...s].filter((x) => !doomed.has(x))));
    this.save();
  }

  private buildNode(person: Person, generations: number, depth = 0): TreeNode {
    const node: TreeNode = { person };
    // Részletben a szülő nélküliek nem nyílnak ki, így nem jelenik meg alattuk két üres hely
    if (depth >= generations || !this.isExpanded(person.id) || (this.branch() && !this.hasParents(person))) return node;

    const father = this.get(person.fatherId);
    const mother = this.get(person.motherId);
    node.children = [
      father
        ? this.buildNode(father, generations, depth + 1)
        : { placeholder: { childId: person.id, gender: 'male' as Gender } },
      mother
        ? this.buildNode(mother, generations, depth + 1)
        : { placeholder: { childId: person.id, gender: 'female' as Gender } },
    ];
    return node;
  }

  private load(): void {
    try {
      const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as StoredData;
      const persons = data.persons ?? [];
      this.persons.set(persons.map(migratePerson));
      this.rootId.set(data.rootId ?? null);
      if (persons.some((p) => 'birthYear' in p || 'deathYear' in p || p.deceased === undefined)) this.save();
    } catch {
      // sérült adat esetén üres állapotból indulunk
    }
  }

  private save(): void {
    try {
      const data: StoredData = { persons: this.persons(), rootId: this.rootId() };
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // a mentés opcionális
    }
  }
}

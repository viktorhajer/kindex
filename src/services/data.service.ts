import { Injectable, inject } from '@angular/core';
import { Person, StoredPerson, migratePerson } from '../models/person';
import { Document } from '../models/document';
import { ImageMark } from '../models/image-mark';
import { SourceImage } from '../models/source-image';
import { ImageService } from './image.service';
import { PersonService } from './person.service';
import { DocumentService } from './document.service';
import { FACT_TYPES, Fact } from '../models/fact';
import { FactService } from './fact.service';
import { FamilyBranch } from '../models/family-branch';
import { BranchService } from './branch.service';
import { Media, MediaData } from '../models/media';
import { MediaService } from './media.service';

interface ExportMedia extends MediaData {
  id: string;
  mimeType: string;
  content: string;
}

interface ExportSourceImage extends Omit<SourceImage, 'file'> {
  file?: { mimeType: string; content: string };
}

interface ExportFile {
  app: 'kindex';
  version: 1;
  exportedAt: string;
  rootId: string | null;
  persons: Person[];
  images: ExportSourceImage[];
  documents: Document[];
  facts: Fact[];
  branches: FamilyBranch[];
  media: ExportMedia[];
}

function validMediaMarks(type: Media['type'], marks: ImageMark[] | undefined, personIds: string[]): boolean {
  return marks === undefined || (type === 'image' && Array.isArray(marks) &&
    marks.every((mark) =>
      typeof mark?.id === 'string' && !!mark.id &&
      [mark.x, mark.y, mark.width, mark.height].every((value) => Number.isFinite(value) && value >= 0 && value <= 1) &&
      mark.width > 0 && mark.height > 0 &&
      mark.x + mark.width <= 1 + Number.EPSILON && mark.y + mark.height <= 1 + Number.EPSILON &&
      (mark.personId === undefined || personIds.includes(mark.personId))) &&
    new Set(marks.map((mark) => mark.id)).size === marks.length);
}

@Injectable({ providedIn: 'root' })
export class DataService {
  private readonly personService = inject(PersonService);
  private readonly imageService = inject(ImageService);
  private readonly documentService = inject(DocumentService);
  private readonly factService = inject(FactService);
  private readonly branchService = inject(BranchService);
  private readonly mediaService = inject(MediaService);

  async exportToFile(): Promise<void> {
    await Promise.all([this.mediaService.ready, this.imageService.ready]);
    const media = await Promise.all(this.mediaService.media().map(async ({ file, ...item }) => ({
      ...item, mimeType: file.type, content: await this.encodeFile(file),
    })));
    const images = await Promise.all(this.imageService.images().map(async ({ file, ...image }) => ({
      ...image,
      ...(file ? { file: { mimeType: file.type, content: await this.encodeFile(file) } } : {}),
    })));
    const data: ExportFile = {
      app: 'kindex',
      version: 1,
      exportedAt: new Date().toISOString(),
      rootId: this.personService.rootId(),
      persons: this.personService.persons(),
      images,
      documents: this.documentService.documents(),
      facts: this.factService.facts(),
      branches: this.branchService.branches(),
      media,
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

    const persons = data.persons as StoredPerson[];
    const ids = new Set(persons.map((p) => p?.id));
    const validPerson = (p: StoredPerson) =>
      typeof p?.id === 'string' &&
      typeof p.firstName === 'string' &&
      typeof p.lastName === 'string' &&
      (p.gender === 'male' || p.gender === 'female') &&
      (p.deceased === undefined || typeof p.deceased === 'boolean') &&
      [p.birthDate, p.deathDate].every((date) => date === undefined || (typeof date === 'string' && (date === '' || /^\d{4}/.test(date)))) &&
      [p.birthPlace, p.deathPlace, p.deathCause, p.occupation, p.religion].every((text) => text === undefined || typeof text === 'string') &&
      [p.birthYear, p.deathYear].every((year) => year === undefined || (Number.isInteger(year) && year >= 1 && year <= 9999));
    if (!persons.length || !persons.every(validPerson) || ids.size !== persons.length) {
      throw new Error('A fájlban hibás személyadatok találhatók.');
    }
    if (persons.some(({ notes }) => notes !== undefined && (
      !Array.isArray(notes) ||
      !notes.every((note) =>
        typeof note?.id === 'string' && !!note.id &&
        typeof note.text === 'string' && !!note.text.trim() &&
        typeof note.createdAt === 'string' && Number.isFinite(Date.parse(note.createdAt))) ||
      new Set(notes.map((note) => note.id)).size !== notes.length
    ))) {
      throw new Error('A fájlban hibás jegyzetadatok találhatók.');
    }
    if (typeof data.rootId !== 'string' || !ids.has(data.rootId)) {
      throw new Error('A fájlból hiányzik a családfa kiinduló személye.');
    }

    let images: SourceImage[];
    try {
      images = (Array.isArray(data.images) ? data.images : [])
        .filter((i) => typeof i?.id === 'string' && Array.isArray(i.personIds) && Array.isArray(i.marks))
        .map(({ file, ...image }) => {
          if (file !== undefined && (typeof file?.mimeType !== 'string' || typeof file.content !== 'string')) {
            throw new Error('Hibás forrásfájl.');
          }
          const binary = file ? atob(file.content) : null;
          return {
            ...image,
            personIds: image.personIds.filter((id) => ids.has(id)),
            ...(file && binary !== null ? {
              file: new Blob([Uint8Array.from(binary, (char) => char.charCodeAt(0))], { type: file.mimeType }),
            } : {}),
          };
        })
        .filter((image) => image.personIds.length);
    } catch {
      throw new Error('A fájlban hibás forrástartalom található.');
    }
    if (new Set(images.map((image) => image.id)).size !== images.length) {
      throw new Error('A fájlban ismétlődő forrásazonosítók találhatók.');
    }

    if (data.documents !== undefined && (!Array.isArray(data.documents) ||
      !data.documents.every((doc) =>
        typeof doc?.id === 'string' && typeof doc.name === 'string' && !!doc.name.trim() &&
        typeof doc.description === 'string' && typeof doc.content === 'string' &&
        Array.isArray(doc.personIds) && doc.personIds.length > 0 &&
        doc.personIds.every((id) => typeof id === 'string' && ids.has(id))) ||
      new Set(data.documents.map((doc) => doc.id)).size !== data.documents.length)) {
      throw new Error('A fájlban hibás dokumentumadatok találhatók.');
    }
    const documents = data.documents ?? [];

    if (data.facts !== undefined && (!Array.isArray(data.facts) ||
      !data.facts.every((fact) =>
        typeof fact?.id === 'string' && !!fact.id &&
        (fact.type === undefined || FACT_TYPES.some((type) => type.value === fact.type)) &&
        typeof fact.name === 'string' && !!fact.name.trim() &&
        (fact.date === undefined || typeof fact.date === 'string') &&
        (fact.place === undefined || typeof fact.place === 'string') &&
        (fact.sourceIds === undefined ||
          (Array.isArray(fact.sourceIds) && fact.sourceIds.every((id) => typeof id === 'string'))) &&
        Array.isArray(fact.personIds) && fact.personIds.length > 0 &&
        fact.personIds.every((id) => typeof id === 'string' && ids.has(id)) &&
        new Set(fact.personIds).size === fact.personIds.length) ||
      new Set(data.facts.map((fact) => fact.id)).size !== data.facts.length)) {
      throw new Error('A fájlban hibás tényadatok találhatók.');
    }
    const facts = data.facts ?? [];

    if (data.branches !== undefined && (!Array.isArray(data.branches) ||
      !data.branches.every((branch) =>
        typeof branch?.id === 'string' && !!branch.id &&
        typeof branch.name === 'string' && !!branch.name.trim() &&
        (branch.description === undefined || typeof branch.description === 'string') &&
        ids.has(branch.personId) &&
        (branch.generations === undefined || (Number.isInteger(branch.generations) && branch.generations >= 1))) ||
      new Set(data.branches.map((branch) => branch.id)).size !== data.branches.length)) {
      throw new Error('A fájlban hibás családfa-részlet adatok találhatók.');
    }
    const branches = data.branches ?? [];

    if (data.media !== undefined && (!Array.isArray(data.media) ||
      !data.media.every((item) =>
        typeof item?.id === 'string' && !!item.id &&
        typeof item.name === 'string' && !!item.name.trim() &&
        typeof item.fileName === 'string' && !!item.fileName.trim() &&
        (item.type === 'image' || item.type === 'audio' || item.type === 'video') &&
        Number.isSafeInteger(item.size) && item.size >= 0 &&
        typeof item.mimeType === 'string' && typeof item.content === 'string' &&
        typeof item.description === 'string' && typeof item.note === 'string' &&
        Array.isArray(item.personIds) && item.personIds.length > 0 &&
        item.personIds.every((id) => typeof id === 'string' && ids.has(id)) &&
        validMediaMarks(item.type, item.marks, item.personIds) &&
        new Set(item.personIds).size === item.personIds.length) ||
      new Set(data.media.map((item) => item.id)).size !== data.media.length)) {
      throw new Error('A fájlban hibás médiaadatok találhatók.');
    }
    let media: Media[];
    try {
      media = (data.media ?? []).map(({ content, mimeType, ...item }) => {
        const binary = atob(content);
        const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
        if (bytes.length !== item.size) throw new Error('Hibás fájlméret.');
        return { ...item, file: new Blob([bytes], { type: mimeType }) };
      });
    } catch {
      throw new Error('A fájlban hibás médiatartalom található.');
    }

    await Promise.all([this.mediaService.ready, this.imageService.ready]);
    await this.imageService.replaceAllWithMedia(images, media);
    this.personService.replaceAll(persons.map(migratePerson), data.rootId);
    this.documentService.replaceAll(documents);
    this.factService.replaceAll(facts);
    this.branchService.replaceAll(branches);
  }

  async clearAll(): Promise<void> {
    await Promise.all([this.mediaService.ready, this.imageService.ready]);
    await this.imageService.replaceAllWithMedia([], []);
    this.personService.replaceAll([], null);
    this.documentService.replaceAll([]);
    this.factService.replaceAll([]);
    this.branchService.replaceAll([]);
  }

  private encodeFile(file: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') {
          reject(new Error('A fájl nem olvasható.'));
          return;
        }
        resolve(reader.result.slice(reader.result.indexOf(',') + 1));
      };
      reader.onerror = () => reject(reader.error ?? new Error('A fájl nem olvasható.'));
      reader.readAsDataURL(file);
    });
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { ConfirmDialog } from '../component/confirm-dialog/confirm-dialog';
import { AllSourcesDialog } from '../component/all-sources-dialog/all-sources-dialog';
import { AllDocumentsDialog } from '../component/all-documents-dialog/all-documents-dialog';
import { FamilyTree } from '../component/family-tree/family-tree';
import { FavoritesDialog } from '../component/favorites-dialog/favorites-dialog';
import { DocumentDialog } from '../component/document-dialog/document-dialog';
import { ImageDialog } from '../component/image-dialog/image-dialog';
import { MediaDialog } from '../component/media-dialog/media-dialog';
import { Logo } from '../component/logo/logo';
import { PersonDialog } from '../component/person-dialog/person-dialog';
import { PersonSidebar } from '../component/person-sidebar/person-sidebar';
import { SearchBar } from '../component/search-bar/search-bar';
import { StartScreen } from '../component/start-screen/start-screen';
import { SourcesDialog } from '../component/sources-dialog/sources-dialog';
import { Gender, Person, PersonData } from '../models/person';
import { Document, DocumentData } from '../models/document';
import { SourceImage, SourceImageData } from '../models/source-image';
import { ImageService } from '../services/image.service';
import { DataService } from '../services/data.service';
import { PersonService } from '../services/person.service';
import { DocumentService } from '../services/document.service';
import { FactService } from '../services/fact.service';
import { Fact } from '../models/fact';
import { Media, MediaData, mediaFormatForFile } from '../models/media';
import { MediaService } from '../services/media.service';

type SourcesState = { kind: 'sources'; persons: [Person, Person] };
type AllSourcesState = { kind: 'all-sources'; query: string; type: string };
type AllDocumentsState = { kind: 'all-documents'; query: string };
type SourceListState = SourcesState | AllSourcesState;

type DialogState =
  | { kind: 'create' }
  | { kind: 'parent'; childId: string; allowed: Gender[] }
  | { kind: 'child'; parentId: string }
  | { kind: 'edit'; person: Person }
  | { kind: 'delete'; person: Person }
  | { kind: 'favorites' }
  | { kind: 'document'; personId: string; document: Document | null; error: string; returnTo?: AllDocumentsState }
  | SourcesState
  | AllSourcesState
  | AllDocumentsState
  | { kind: 'image'; personId: string; image: SourceImage | null; url: string | null; fileName: string; returnTo?: SourceListState }
  | { kind: 'image-delete'; image: SourceImage; returnTo?: SourceListState }
  | { kind: 'media'; personId: string; media: Media | null; file: File | null; error: string; saving: boolean }
  | { kind: 'clear' }
  | { kind: 'message'; text: string; title?: string };

@Component({
  selector: 'app-root',
  imports: [StartScreen, FamilyTree, FavoritesDialog, AllSourcesDialog, AllDocumentsDialog, PersonSidebar, PersonDialog, ConfirmDialog, ImageDialog, MediaDialog, DocumentDialog, SearchBar, Logo, SourcesDialog],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly service = inject(PersonService);
  protected readonly imageService = inject(ImageService);
  protected readonly dataService = inject(DataService);
  protected readonly documentService = inject(DocumentService);
  protected readonly factService = inject(FactService);
  protected readonly mediaService = inject(MediaService);
  protected readonly factSaveError = signal('');
  protected readonly dialog = signal<DialogState | null>(null);

  constructor() {
    void this.mediaService.ready.catch((error) => {
      console.error('A médiatár betöltése nem sikerült.', error);
      this.dialog.set({ kind: 'message', title: 'Médiatár hiba', text: 'A médiatár betöltése nem sikerült.' });
    });
  }

  protected readonly clearDialog = computed(() => this.dialog()?.kind === 'clear');
  protected readonly favoritesDialog = computed(() => this.dialog()?.kind === 'favorites');
  protected readonly allSourcesDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'all-sources' ? d : null;
  });
  protected readonly allDocumentsDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'all-documents' ? d : null;
  });
  protected readonly messageDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'message' ? d : null;
  });

  protected async importData(file: File): Promise<void> {
    try {
      await this.dataService.importFromFile(file);
    } catch (e) {
      this.dialog.set({ kind: 'message', text: e instanceof Error ? e.message : 'Az import sikertelen.' });
    }
  }

  protected async clearAll(): Promise<void> {
    try {
      await this.dataService.clearAll();
      this.closeDialog();
    } catch (error) {
      console.error('Az adatok törlése nem sikerült.', error);
      this.dialog.set({ kind: 'message', title: 'Törlési hiba', text: 'Az adatok törlése nem sikerült.' });
    }
  }

  protected async exportData(): Promise<void> {
    try {
      await this.dataService.exportToFile();
    } catch (error) {
      console.error('Az exportálás nem sikerült.', error);
      this.dialog.set({ kind: 'message', title: 'Export hiba', text: 'Az exportálás nem sikerült.' });
    }
  }

  protected selectFavorite(id: string): void {
    this.closeDialog();
    this.service.reveal(id);
  }

  protected updateSourceFilters(update: Partial<Pick<AllSourcesState, 'query' | 'type'>>): void {
    this.dialog.update((state) => state?.kind === 'all-sources' ? { ...state, ...update } : state);
  }

  protected updateDocumentQuery(query: string): void {
    this.dialog.update((state) => state?.kind === 'all-documents' ? { ...state, query } : state);
  }

  protected openListedDocument(document: Document, returnTo: AllDocumentsState): void {
    const personId = document.personIds.find((id) => this.service.get(id));
    if (!personId) {
      console.error('A dokumentumhoz nem tartozik érvényes személy.', document.id);
      this.dialog.set({ kind: 'message', title: 'Dokumentum megnyitása', text: 'A dokumentumhoz nem tartozik érvényes személy.' });
      return;
    }
    this.dialog.set({ kind: 'document', personId, document, error: '', returnTo });
  }

  protected readonly imageDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'image' ? d : null;
  });
  protected readonly documentDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'document' ? d : null;
  });
  protected readonly mediaDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'media' ? d : null;
  });
  protected readonly imageDeleteDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'image-delete' ? d : null;
  });
  protected readonly sourcesDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'sources' ? d : null;
  });

  protected readonly createDialog = computed(() => this.dialog()?.kind === 'create');
  protected readonly childDialog = computed(() => this.dialog()?.kind === 'child');
  protected readonly parentDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'parent' ? d : null;
  });
  protected readonly editDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'edit' ? d : null;
  });
  protected readonly deleteDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'delete' ? d : null;
  });

  protected openAddParent(childId: string): void {
    const child = this.service.get(childId);
    if (child) this.dialog.set({ kind: 'parent', childId, allowed: this.service.freeParentGenders(child) });
  }

  protected save(data: PersonData): void {
    const d = this.dialog();
    if (!d) return;
    if (d.kind === 'create') this.service.createFirst(data);
    else if (d.kind === 'parent') this.service.addParent(d.childId, data);
    else if (d.kind === 'child' && !this.service.addChild(d.parentId, data)) {
      this.dialog.set({ kind: 'message', title: 'Gyermek hozzáadása', text: 'A személyhez már nem adható hozzá gyermek.' });
      return;
    }
    this.dialog.set(null);
  }

  protected savePersonEdit(data: { person: PersonData; facts: Fact[]; detachedFacts: Fact[]; deletedFactIds: string[] }): void {
    const d = this.dialog();
    if (d?.kind !== 'edit') return;
    const previousFacts = this.factService.facts();
    try {
      this.factService.saveForPerson(d.person.id, data.facts, data.detachedFacts, data.deletedFactIds);
    } catch (error) {
      console.error('A tények mentése nem sikerült.', error);
      this.factSaveError.set('A tények mentése nem sikerült. Ellenőrizd a tárhelyet.');
      return;
    }
    try {
      this.service.update(d.person.id, data.person);
    } catch (error) {
      console.error('A személy mentése nem sikerült.', error);
      try {
        this.factService.replaceAll(previousFacts);
        this.factSaveError.set('A személy mentése nem sikerült. Ellenőrizd a tárhelyet.');
      } catch (rollbackError) {
        console.error('A tények visszaállítása nem sikerült.', rollbackError);
        this.factSaveError.set('A személy mentése és a tények visszaállítása nem sikerült. Ellenőrizd a tényeket és a tárhelyet.');
      }
      return;
    }
    this.dialog.set(null);
  }

  protected openImageUpload(personId: string, file: File): void {
    this.closeDialog();
    this.dialog.set({ kind: 'image', personId, image: null, url: URL.createObjectURL(file), fileName: file.name });
  }

  protected openMediaUpload(personId: string, file: File): void {
    const format = mediaFormatForFile(file.name);
    if (!format) {
      this.dialog.set({ kind: 'message', title: 'Média feltöltése', text: 'A kiválasztott fájltípus nem támogatott.' });
      return;
    }
    const mediaFile = new File([file], file.name, { type: format.mime, lastModified: file.lastModified });
    this.dialog.set({ kind: 'media', personId, media: null, file: mediaFile, error: '', saving: false });
  }

  protected async saveMedia(data: MediaData): Promise<void> {
    const d = this.dialog();
    if (d?.kind !== 'media' || d.saving) return;
    this.dialog.set({ ...d, error: '', saving: true });
    try {
      if (d.media) await this.mediaService.update(d.media.id, data);
      else if (d.file) await this.mediaService.add(data, d.file);
      else throw new Error('A médiafájl hiányzik.');
      this.closeDialog();
    } catch (error) {
      console.error('A média mentése nem sikerült.', error);
      this.dialog.set({ ...d, error: 'A média mentése nem sikerült. Ellenőrizd a tárhelyet.', saving: false });
    }
  }

  protected async deleteMedia(): Promise<void> {
    const d = this.dialog();
    if (d?.kind !== 'media' || !d.media || d.saving) return;
    this.dialog.set({ ...d, error: '', saving: true });
    try {
      await this.mediaService.remove(d.media.id);
      this.closeDialog();
    } catch (error) {
      console.error('A média törlése nem sikerült.', error);
      this.dialog.set({ ...d, error: 'A média törlése nem sikerült.', saving: false });
    }
  }

  protected openSharedImage(image: SourceImage, sources: SourcesState): void {
    this.dialog.set({ kind: 'image', personId: sources.persons[0].id, image, url: null, fileName: '', returnTo: sources });
  }

  protected openListedImage(image: SourceImage, sources: AllSourcesState): void {
    this.dialog.set({
      kind: 'image',
      personId: image.personIds[0],
      image,
      url: null,
      fileName: '',
      returnTo: sources,
    });
  }

  protected uploadSharedImage(file: File, sources: SourcesState): void {
    this.dialog.set({
      kind: 'image',
      personId: sources.persons[0].id,
      image: null,
      url: URL.createObjectURL(file),
      fileName: file.name,
      returnTo: sources,
    });
  }

  protected requestImageDelete(): void {
    const d = this.dialog();
    if (d?.kind === 'image' && d.image) {
      this.dialog.set({ kind: 'image-delete', image: d.image, returnTo: d.returnTo });
    }
  }

  protected saveImage(data: SourceImageData): void {
    const d = this.dialog();
    if (d?.kind !== 'image') return;
    if (d.image) this.imageService.update(d.image.id, data);
    else this.imageService.add(data);
    this.closeDialog();
  }

  protected saveDocument(data: DocumentData): void {
    const d = this.dialog();
    if (d?.kind !== 'document') return;
    try {
      if (d.document) this.documentService.update(d.document.id, data);
      else this.documentService.add(data);
      this.closeDialog();
    } catch (error) {
      console.error('A dokumentum mentése nem sikerült.', error);
      this.dialog.set({ ...d, error: 'A dokumentum mentése nem sikerült. Ellenőrizd a tárhelyet.' });
    }
  }

  protected deleteDocument(): void {
    const d = this.dialog();
    if (d?.kind !== 'document' || !d.document) return;
    try {
      this.documentService.remove(d.document.id);
      this.closeDialog();
    } catch (error) {
      console.error('A dokumentum törlése nem sikerült.', error);
      this.dialog.set({ ...d, error: 'A dokumentum törlése nem sikerült.' });
    }
  }

  protected confirmImageDelete(image: SourceImage): void {
    this.imageService.remove(image.id);
    this.closeDialog();
  }

  protected closeDialog(): void {
    const d = this.dialog();
    if (d?.kind === 'image' && d.url) URL.revokeObjectURL(d.url);
    this.dialog.set(d?.kind === 'image' || d?.kind === 'image-delete' || d?.kind === 'document' ? d.returnTo ?? null : null);
  }

  protected async confirmDelete(person: Person): Promise<void> {
    this.service.remove(person.id);
    try {
      await this.mediaService.ready;
      const ids = new Set(this.service.persons().map((p) => p.id));
      await this.mediaService.replaceAll(this.mediaService.media()
        .map((item) => ({ ...item, personIds: item.personIds.filter((id) => ids.has(id)) }))
        .filter((item) => item.personIds.length));
      this.dialog.set(null);
    } catch (error) {
      console.error('A médiakapcsolatok törlése nem sikerült.', error);
      this.dialog.set({ kind: 'message', title: 'Törlési hiba', text: 'A személy törlődött, de a médiakapcsolatok tisztítása nem sikerült.' });
    }
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { ConfirmDialog } from '../component/confirm-dialog/confirm-dialog';
import { AllSourcesDialog } from '../component/all-sources-dialog/all-sources-dialog';
import { AllMediaDialog } from '../component/all-media-dialog/all-media-dialog';
import { AllDocumentsDialog } from '../component/all-documents-dialog/all-documents-dialog';
import { FamilyTree } from '../component/family-tree/family-tree';
import { FavoritesDialog } from '../component/favorites-dialog/favorites-dialog';
import { DocumentDialog } from '../component/document-dialog/document-dialog';
import { ImageDialog } from '../component/image-dialog/image-dialog';
import { MediaDialog } from '../component/media-dialog/media-dialog';
import { BranchCreateDialog } from '../component/branch-create-dialog/branch-create-dialog';
import { BranchListDialog } from '../component/branch-list-dialog/branch-list-dialog';
import { NoteDialog } from '../component/note-dialog/note-dialog';
import { NotesDialog } from '../component/notes-dialog/notes-dialog';
import { StatisticsDialog } from '../component/statistics-dialog/statistics-dialog';
import { FamilyBranch } from '../models/family-branch';
import { PersonNote } from '../models/person-note';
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
import { MediaService, LibraryWriteTimeoutError } from '../services/media.service';

type SourcesState = { kind: 'sources'; persons: [Person, Person] };
type AllSourcesState = { kind: 'all-sources'; query: string; type: string };
type AllDocumentsState = { kind: 'all-documents'; query: string };
type AllMediaState = { kind: 'all-media'; query: string; type: string };
type SourceListState = SourcesState | AllSourcesState;

type DialogState =
  | { kind: 'create' }
  | { kind: 'parent'; childId: string; allowed: Gender[] }
  | { kind: 'child'; parentId: string }
  | { kind: 'edit'; person: Person; confirmingDelete?: boolean }
  | { kind: 'favorites' }
  | { kind: 'notes' }
  | { kind: 'statistics' }
  | { kind: 'note'; personId: string; note?: PersonNote }
  | { kind: 'branch-create'; personId: string; branch?: FamilyBranch }
  | { kind: 'branches' }
  | { kind: 'document'; personId: string; document: Document | null; error: string; returnTo?: AllDocumentsState }
  | SourcesState
  | AllSourcesState
  | AllDocumentsState
  | AllMediaState
  | { kind: 'image'; personId: string; image: SourceImage | null; file: File | null; fileName: string; error: string; saving: boolean; returnTo?: SourceListState }
  | { kind: 'image-delete'; image: SourceImage; returnTo?: SourceListState }
  | { kind: 'media'; personId: string; media: Media | null; file: File | null; error: string; saving: boolean; returnTo?: AllMediaState }
  | { kind: 'clear' }
  | { kind: 'message'; text: string; title?: string };

@Component({
  selector: 'app-root',
  imports: [StartScreen, FamilyTree, FavoritesDialog, AllSourcesDialog, AllDocumentsDialog, PersonSidebar, PersonDialog, ConfirmDialog, ImageDialog, MediaDialog, DocumentDialog, SearchBar, Logo, SourcesDialog, BranchCreateDialog, BranchListDialog, NoteDialog, NotesDialog, StatisticsDialog, AllMediaDialog],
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
    void this.imageService.ready.catch((error) => {
      console.error('A források betöltése nem sikerült.', error);
      this.dialog.set({ kind: 'message', title: 'Forrástár hiba', text: 'A források betöltése nem sikerült.' });
    });
  }

  protected readonly clearDialog = computed(() => this.dialog()?.kind === 'clear');
  protected readonly favoritesDialog = computed(() => this.dialog()?.kind === 'favorites');
  protected readonly notesDialog = computed(() => this.dialog()?.kind === 'notes');
  protected readonly statisticsDialog = computed(() => this.dialog()?.kind === 'statistics');
  protected readonly noteDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'note' ? d : null;
  });
  protected readonly branchCreateDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'branch-create' ? d : null;
  });
  protected readonly branchListDialog = computed(() => this.dialog()?.kind === 'branches');
  protected readonly allSourcesDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'all-sources' ? d : null;
  });
  protected readonly allDocumentsDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'all-documents' ? d : null;
  });
  protected readonly allMediaDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'all-media' ? d : null;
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

  protected revealPerson(id: string): void {
    this.closeDialog();
    this.service.reveal(id);
  }

  protected updateSourceFilters(update: Partial<Pick<AllSourcesState, 'query' | 'type'>>): void {
    this.dialog.update((state) => state?.kind === 'all-sources' ? { ...state, ...update } : state);
  }

  protected updateDocumentQuery(query: string): void {
    this.dialog.update((state) => state?.kind === 'all-documents' ? { ...state, query } : state);
  }

  protected updateMediaFilters(update: Partial<Pick<AllMediaState, 'query' | 'type'>>): void {
    this.dialog.update((state) => state?.kind === 'all-media' ? { ...state, ...update } : state);
  }

  protected openListedMedia(media: Media, returnTo: AllMediaState): void {
    const personId = media.personIds.find((id) => this.service.get(id));
    if (!personId) {
      console.error('A médiához nem tartozik érvényes személy.', media.id);
      this.dialog.set({ kind: 'message', title: 'Média megnyitása', text: 'A médiához nem tartozik érvényes személy.' });
      return;
    }
    this.dialog.set({ kind: 'media', personId, media, file: null, error: '', saving: false, returnTo });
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
    return d?.kind === 'edit' && d.confirmingDelete ? d : null;
  });

  // A szerkesztő nyitva marad a megerősítés alatt, így a nem mentett módosítások nem vesznek el
  protected setDeleteConfirmation(confirmingDelete: boolean): void {
    const d = this.dialog();
    if (d?.kind === 'edit') this.dialog.set({ ...d, confirmingDelete });
  }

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
    this.dialog.set({ kind: 'image', personId, image: null, file, fileName: file.name, error: '', saving: false });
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
      this.dialog.set({ ...d, error: error instanceof LibraryWriteTimeoutError
        ? error.message : 'A média mentése nem sikerült. Ellenőrizd a tárhelyet.', saving: false });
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
      this.dialog.set({ ...d, error: error instanceof LibraryWriteTimeoutError
        ? error.message : 'A média törlése nem sikerült.', saving: false });
    }
  }

  protected openSharedImage(image: SourceImage, sources: SourcesState): void {
    this.dialog.set({ kind: 'image', personId: sources.persons[0].id, image, file: null, fileName: '', error: '', saving: false, returnTo: sources });
  }

  protected openListedImage(image: SourceImage, sources: AllSourcesState): void {
    this.dialog.set({
      kind: 'image',
      personId: image.personIds[0],
      image,
      file: null,
      fileName: '',
      error: '',
      saving: false,
      returnTo: sources,
    });
  }

  protected uploadSharedImage(file: File, sources: SourcesState): void {
    this.dialog.set({
      kind: 'image',
      personId: sources.persons[0].id,
      image: null,
      file,
      fileName: file.name,
      error: '',
      saving: false,
      returnTo: sources,
    });
  }

  protected requestImageDelete(): void {
    const d = this.dialog();
    if (d?.kind === 'image' && d.image) {
      this.dialog.set({ kind: 'image-delete', image: d.image, returnTo: d.returnTo });
    }
  }

  protected async saveImage({ data, file }: { data: SourceImageData; file: Blob | null }): Promise<void> {
    const d = this.dialog();
    if (d?.kind !== 'image' || d.saving) return;
    this.dialog.set({ ...d, error: '', saving: true });
    try {
      if (d.image) await this.imageService.update(d.image.id, data, file);
      else {
        const sourceFile = file ?? d.file;
        if (!sourceFile) throw new Error('A forrásfájl hiányzik.');
        await this.imageService.add(data, sourceFile);
      }
      this.closeDialog();
    } catch (error) {
      console.error('A forrás mentése nem sikerült.', error);
      this.dialog.set({ ...d, error: error instanceof LibraryWriteTimeoutError
        ? error.message : 'A forrás mentése nem sikerült. Ellenőrizd a tárhelyet.', saving: false });
    }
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

  protected async confirmImageDelete(image: SourceImage): Promise<void> {
    try {
      await this.imageService.remove(image.id);
      this.closeDialog();
    } catch (error) {
      console.error('A forrás törlése nem sikerült.', error);
      this.dialog.set({ kind: 'message', title: 'Törlési hiba', text: 'A forrás törlése nem sikerült.' });
    }
  }

  protected closeDialog(): void {
    const d = this.dialog();
    if (d?.kind === 'branch-create' && d.branch) {
      this.dialog.set({ kind: 'branches' });
      return;
    }
    this.dialog.set(d?.kind === 'image' || d?.kind === 'image-delete' || d?.kind === 'document' || d?.kind === 'media' ? d.returnTo ?? null : null);
  }

  protected async confirmDelete(person: Person): Promise<void> {
    this.service.remove(person.id);
    try {
      await this.mediaService.ready;
      const ids = new Set(this.service.persons().map((p) => p.id));
      await this.imageService.removeMissingPeople(ids);
      await this.mediaService.removeMissingPeople(ids);
      this.dialog.set(null);
    } catch (error) {
      console.error('A médiakapcsolatok törlése nem sikerült.', error);
      this.dialog.set({ kind: 'message', title: 'Törlési hiba', text: 'A személy törlődött, de a forrás- vagy médiakapcsolatok tisztítása nem sikerült.' });
    }
  }
}

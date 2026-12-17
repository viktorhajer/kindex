import { Component, computed, inject, signal } from '@angular/core';
import { ConfirmDialog } from '../component/confirm-dialog/confirm-dialog';
import { FamilyTree } from '../component/family-tree/family-tree';
import { ImageDialog } from '../component/image-dialog/image-dialog';
import { Logo } from '../component/logo/logo';
import { PersonDialog } from '../component/person-dialog/person-dialog';
import { PersonSidebar } from '../component/person-sidebar/person-sidebar';
import { SearchBar } from '../component/search-bar/search-bar';
import { StartScreen } from '../component/start-screen/start-screen';
import { SourcesDialog } from '../component/sources-dialog/sources-dialog';
import { Gender, Person, PersonData } from '../models/person';
import { SourceImage, SourceImageData } from '../models/source-image';
import { ImageService } from '../services/image.service';
import { DataService } from '../services/data.service';
import { PersonService } from '../services/person.service';

type SourcesState = { kind: 'sources'; persons: [Person, Person] };

type DialogState =
  | { kind: 'create' }
  | { kind: 'parent'; childId: string; allowed: Gender[] }
  | { kind: 'edit'; person: Person }
  | { kind: 'delete'; person: Person }
  | SourcesState
  | { kind: 'image'; personId: string; image: SourceImage | null; url: string | null; fileName: string; returnTo?: SourcesState }
  | { kind: 'image-delete'; image: SourceImage; returnTo?: SourcesState }
  | { kind: 'clear' }
  | { kind: 'message'; text: string };

@Component({
  selector: 'app-root',
  imports: [StartScreen, FamilyTree, PersonSidebar, PersonDialog, ConfirmDialog, ImageDialog, SearchBar, Logo, SourcesDialog],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly service = inject(PersonService);
  protected readonly imageService = inject(ImageService);
  protected readonly dataService = inject(DataService);
  protected readonly dialog = signal<DialogState | null>(null);

  protected readonly clearDialog = computed(() => this.dialog()?.kind === 'clear');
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

  protected clearAll(): void {
    this.dataService.clearAll();
    this.closeDialog();
  }

  protected readonly imageDialog = computed(() => {
    const d = this.dialog();
    return d?.kind === 'image' ? d : null;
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
    else if (d.kind === 'edit') this.service.update(d.person.id, data);
    this.dialog.set(null);
  }

  protected openImageUpload(personId: string, file: File): void {
    this.closeDialog();
    this.dialog.set({ kind: 'image', personId, image: null, url: URL.createObjectURL(file), fileName: file.name });
  }

  protected openSharedImage(image: SourceImage, sources: SourcesState): void {
    this.dialog.set({ kind: 'image', personId: sources.persons[0].id, image, url: null, fileName: '', returnTo: sources });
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

  protected confirmImageDelete(image: SourceImage): void {
    this.imageService.remove(image.id);
    this.closeDialog();
  }

  protected closeDialog(): void {
    const d = this.dialog();
    if (d?.kind === 'image' && d.url) URL.revokeObjectURL(d.url);
    this.dialog.set(d?.kind === 'image' || d?.kind === 'image-delete' ? d.returnTo ?? null : null);
  }

  protected confirmDelete(person: Person): void {
    this.service.remove(person.id);
    this.dialog.set(null);
  }
}

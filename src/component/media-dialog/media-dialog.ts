import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ImageMark, retainLinkedMarkPeople } from '../../models/image-mark';
import { Media, MediaData, MediaType, formatMediaSize, mediaTypeForFile, mediaTypeLabel } from '../../models/media';
import { Person, fullName, lifeSpanWithDeceased } from '../../models/person';
import { PersonService } from '../../services/person.service';
import { PersonDates } from '../person-dates/person-dates';
import { ConfirmDialog } from '../confirm-dialog/confirm-dialog';
import { MarkedImageViewer } from '../marked-image-viewer/marked-image-viewer';
import { downloadFile } from '../download-file';

@Component({
  selector: 'app-media-dialog',
  imports: [FormsModule, PersonDates, ConfirmDialog, MarkedImageViewer],
  templateUrl: './media-dialog.html',
  styleUrl: './media-dialog.scss',
})
export class MediaDialog {
  private readonly personService = inject(PersonService);
  readonly personId = input.required<string>();
  readonly file = input<File | null>(null);
  readonly media = input<Media | null>(null);
  readonly error = input('');
  readonly saving = input(false);
  readonly saved = output<MediaData>();
  readonly deleted = output<void>();
  readonly cancelled = output<void>();

  protected readonly name = signal('');
  protected readonly fileName = signal('');
  protected readonly description = signal('');
  protected readonly note = signal('');
  protected readonly personIds = signal<string[]>([]);
  protected readonly submitted = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly url = signal('');
  protected readonly type = signal<MediaType>('image');
  protected readonly size = signal(0);
  protected readonly marks = signal<ImageMark[]>([]);
  protected readonly focusedPersonId = signal<string | null>(null);
  protected readonly markedPersonIds = computed(
    () => new Set(this.marks().flatMap((mark) => mark.personId ? [mark.personId] : [])),
  );
  protected readonly fullName = fullName;
  protected readonly lifeSpan = lifeSpanWithDeceased;
  protected readonly linkedPersons = computed(() => this.personIds()
    .map((id) => this.personService.get(id)).filter((person): person is Person => !!person));
  protected readonly availablePersons = computed(() => {
    const ids = new Set(this.personIds());
    return this.personService.persons().filter((person) => !ids.has(person.id));
  });
  protected readonly typeLabel = computed(() => mediaTypeLabel(this.type()));
  protected readonly formattedSize = computed(() => formatMediaSize(this.size()));

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.url()) URL.revokeObjectURL(this.url());
    });
  }

  ngOnInit(): void {
    const media = this.media();
    const file = media?.file ?? this.file();
    if (!file) throw new Error('A médiafájl hiányzik.');
    const type = media?.type ?? mediaTypeForFile(this.file()!.name);
    if (!type) throw new Error('Nem támogatott médiatípus.');
    this.name.set(media?.name ?? this.file()!.name);
    this.fileName.set(media?.fileName ?? this.file()!.name);
    this.description.set(media?.description ?? '');
    this.note.set(media?.note ?? '');
    this.type.set(type);
    this.size.set(file.size);
    this.personIds.set(media ? [...media.personIds] : [this.personId()]);
    if (type === 'image') this.marks.set(retainLinkedMarkPeople(media?.marks ?? [], this.personIds()));
    this.url.set(URL.createObjectURL(file));
  }

  protected toggleFocus(personId: string): void {
    this.focusedPersonId.update((id) => id === personId ? null : personId);
  }

  protected addPerson(select: HTMLSelectElement): void {
    if (select.value && !this.personIds().includes(select.value)) this.personIds.update((ids) => [...ids, select.value]);
    select.value = '';
  }

  protected removePerson(id: string): void {
    this.personIds.update((ids) => ids.filter((personId) => personId !== id));
    this.marks.update((marks) => retainLinkedMarkPeople(marks, this.personIds()));
    if (this.focusedPersonId() === id) this.focusedPersonId.set(null);
  }

  protected download(): void {
    const media = this.media();
    if (media) downloadFile(media.file, media.fileName);
  }

  protected save(): void {
    this.submitted.set(true);
    if (!this.name().trim() || !this.fileName().trim() || !this.personIds().length) return;
    this.saved.emit({
      name: this.name().trim(), fileName: this.fileName().trim(), type: this.type(), size: this.size(),
      description: this.description(), note: this.note(), personIds: [...this.personIds()],
      ...(this.type() === 'image' && this.marks().length ? { marks: this.marks() } : {}),
    });
  }
}

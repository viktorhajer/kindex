import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Person, fullName, lifeSpanWithDeceased } from '../../models/person';
import { ImageMark, retainLinkedMarkPeople } from '../../models/image-mark';
import { IMAGE_TYPES, ImageType, SourceImage, SourceImageData } from '../../models/source-image';
import { PersonService } from '../../services/person.service';
import { PersonDates } from '../person-dates/person-dates';
import { MarkedImageViewer } from '../marked-image-viewer/marked-image-viewer';
import { downloadFile } from '../download-file';

@Component({
  selector: 'app-image-dialog',
  imports: [FormsModule, PersonDates, MarkedImageViewer],
  templateUrl: './image-dialog.html',
  styleUrl: './image-dialog.scss',
})
export class ImageDialog {
  private readonly personService = inject(PersonService);

  readonly personId = input.required<string>();
  readonly image = input<SourceImage | null>(null);
  readonly file = input<Blob | null>(null);
  readonly error = input('');
  readonly saving = input(false);
  readonly initialFileName = input('');
  readonly initialPersonIds = input<string[] | null>(null);
  readonly saved = output<{ data: SourceImageData; file: Blob | null }>();
  readonly cancelled = output<void>();
  readonly deleted = output<void>();

  protected readonly types = IMAGE_TYPES;
  protected readonly fullName = fullName;
  protected readonly lifeSpan = lifeSpanWithDeceased;

  protected readonly fileName = signal('');
  protected readonly type = signal<ImageType>('other-document');
  protected readonly urlField = signal('');
  protected readonly copyStatus = signal<'' | 'success' | 'error'>('');
  protected readonly location = signal('');
  protected readonly date = signal('');
  protected readonly note = signal('');
  protected readonly marks = signal<ImageMark[]>([]);
  protected readonly personIds = signal<string[]>([]);
  protected readonly focusedPersonId = signal<string | null>(null);
  protected readonly submitted = signal(false);

  protected readonly url = signal<string | null>(null);
  protected readonly brightness = signal(100);
  protected readonly contrast = signal(100);
  protected readonly sharpen = signal(0);
  protected readonly inverted = signal(false);
  protected readonly grayscale = signal(false);
  protected readonly originalView = signal(false);

  protected readonly sharpenKernel = computed(() => {
    const a = this.sharpen() / 50;
    return `0 ${-a} 0 ${-a} ${1 + 4 * a} ${-a} 0 ${-a} 0`;
  });

  protected readonly imageFilter = computed(() => {
    if (this.originalView()) return 'none';
    const base = `brightness(${this.brightness()}%) contrast(${this.contrast()}%)`;
    const inverted = this.inverted() ? `${base} invert(100%)` : base;
    const grayscale = this.grayscale() ? `${inverted} grayscale(100%)` : inverted;
    return this.sharpen() > 0 ? `${grayscale} url(#kx-sharpen)` : grayscale;
  });
  private objectUrl: string | null = null;
  private selectedFile: Blob | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    });
  }

  protected readonly markedPersonIds = computed(
    () => new Set(this.marks().flatMap((m) => (m.personId ? [m.personId] : []))),
  );
  protected readonly linkedPersons = computed(() =>
    this.personIds()
      .map((id) => this.personService.get(id))
      .filter((p): p is Person => !!p),
  );
  protected readonly availablePersons = computed(() => {
    const chosen = new Set(this.personIds());
    return this.personService.persons().filter((p) => !chosen.has(p.id));
  });

  ngOnInit(): void {
    const img = this.image();
    const file = this.file() ?? img?.file;
    if (file) this.showFile(file);
    if (img) {
      this.fileName.set(img.fileName);
      this.type.set(img.type);
      this.urlField.set(img.url ?? '');
      this.location.set(img.location ?? '');
      this.date.set(img.date ?? '');
      this.note.set(img.note ?? '');
      this.marks.set(img.marks.map((m) => ({ ...m })));
      this.personIds.set([...img.personIds]);
    } else {
      this.fileName.set(this.initialFileName());
      this.personIds.set(this.initialPersonIds() ?? [this.personId()]);
    }
  }

  protected loadFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      this.selectedFile = file;
      this.showFile(file);
    }
    input.value = '';
  }

  protected toggleFocus(personId: string): void {
    this.focusedPersonId.update((id) => id === personId ? null : personId);
  }

  protected addPerson(select: HTMLSelectElement): void {
    if (select.value) this.personIds.update((ids) => [...ids, select.value]);
    select.value = '';
  }

  protected removePerson(id: string): void {
    this.personIds.update((ids) => ids.filter((x) => x !== id));
    this.marks.update((marks) => retainLinkedMarkPeople(marks, this.personIds()));
    if (this.focusedPersonId() === id) {
      this.focusedPersonId.set(null);
    }
  }

  protected resetFilters(): void {
    this.brightness.set(100);
    this.contrast.set(100);
    this.sharpen.set(0);
    this.inverted.set(false);
    this.grayscale.set(false);
    this.originalView.set(false);
  }

  protected async copyUrl(input: HTMLInputElement): Promise<void> {
    try {
      await navigator.clipboard.writeText(input.value);
      this.copyStatus.set('success');
    } catch {
      this.copyStatus.set('error');
      input.focus();
      input.select();
    }
  }

  protected openDatePicker(picker: HTMLInputElement): void {
    if (typeof picker.showPicker === 'function') {
      picker.showPicker();
    } else {
      picker.focus();
      picker.click();
    }
  }

  // A megjelenített fájl: a még nem mentett választás elsőbbséget élvez
  protected downloadableFile(): Blob | undefined {
    return this.selectedFile ?? this.file() ?? this.image()?.file;
  }

  protected download(): void {
    const file = this.downloadableFile();
    if (file) downloadFile(file, this.fileName().trim() || this.image()?.fileName || 'forras');
  }

  protected save(): void {
    this.submitted.set(true);
    if (!this.fileName().trim() || !this.personIds().length) return;
    this.saved.emit({ data: {
      fileName: this.fileName().trim(),
      type: this.type(),
      url: this.urlField().trim(),
      location: this.location().trim(),
      date: this.date().trim(),
      note: this.note().trim(),
      marks: this.marks(),
      personIds: this.personIds(),
    }, file: this.selectedFile });
  }

  private showFile(file: Blob): void {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = URL.createObjectURL(file);
    this.url.set(this.objectUrl);
  }
}

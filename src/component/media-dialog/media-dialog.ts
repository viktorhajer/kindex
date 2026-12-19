import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Media, MediaData, MediaType, mediaTypeForFile } from '../../models/media';
import { Person, fullName, lifeSpanWithDeceased } from '../../models/person';
import { PersonService } from '../../services/person.service';
import { PersonDates } from '../person-dates/person-dates';
import { ConfirmDialog } from '../confirm-dialog/confirm-dialog';
import { fitImage, zoomImage } from '../image-view-transform';

@Component({
  selector: 'app-media-dialog',
  imports: [FormsModule, PersonDates, ConfirmDialog],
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
  protected readonly imageLoaded = signal(false);
  protected readonly imageLoadError = signal(false);
  protected readonly imageTransform = signal({ x: 0, y: 0, scale: 1 });
  private pan: { pointerId: number; x: number; y: number; tx: number; ty: number } | null = null;
  protected readonly fullName = fullName;
  protected readonly lifeSpan = lifeSpanWithDeceased;
  protected readonly linkedPersons = computed(() => this.personIds()
    .map((id) => this.personService.get(id)).filter((person): person is Person => !!person));
  protected readonly availablePersons = computed(() => {
    const ids = new Set(this.personIds());
    return this.personService.persons().filter((person) => !ids.has(person.id));
  });
  protected readonly typeLabel = computed(() =>
    this.type() === 'image' ? 'Kép' : this.type() === 'audio' ? 'Hangfájl' : 'Videófájl');
  protected readonly formattedSize = computed(() => {
    const size = this.size();
    return size < 1024 * 1024
      ? `${(size / 1024).toLocaleString('hu-HU', { maximumFractionDigits: 2 })} kB`
      : `${(size / (1024 * 1024)).toLocaleString('hu-HU', { maximumFractionDigits: 2 })} MB`;
  });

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
    this.url.set(URL.createObjectURL(file));
  }

  protected onImageLoad(image: HTMLImageElement, viewer: HTMLElement): void {
    if (!image.naturalWidth || !image.naturalHeight || !viewer.clientWidth || !viewer.clientHeight) {
      this.imageLoadError.set(true);
      return;
    }
    this.imageTransform.set(fitImage(
      { width: viewer.clientWidth, height: viewer.clientHeight },
      { width: image.naturalWidth, height: image.naturalHeight },
    ));
    this.imageLoaded.set(true);
  }

  protected onWheel(event: WheelEvent, viewer: HTMLElement): void {
    if (this.type() !== 'image' || !this.imageLoaded()) return;
    event.preventDefault();
    const rect = viewer.getBoundingClientRect();
    this.imageTransform.update((view) => zoomImage(
      view, { x: event.clientX - rect.left, y: event.clientY - rect.top }, event.deltaY,
    ));
  }

  protected onPointerDown(event: PointerEvent): void {
    if (this.type() !== 'image' || !this.imageLoaded() || event.button !== 0 || this.pan) return;
    const view = this.imageTransform();
    this.pan = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, tx: view.x, ty: view.y };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  protected onPointerMove(event: PointerEvent): void {
    if (!this.pan || this.pan.pointerId !== event.pointerId) return;
    const pan = this.pan;
    this.imageTransform.update((view) => ({
      ...view, x: pan.tx + event.clientX - pan.x, y: pan.ty + event.clientY - pan.y,
    }));
  }

  protected onPointerEnd(event: PointerEvent): void {
    if (this.pan?.pointerId === event.pointerId) this.pan = null;
  }

  protected addPerson(select: HTMLSelectElement): void {
    if (select.value && !this.personIds().includes(select.value)) this.personIds.update((ids) => [...ids, select.value]);
    select.value = '';
  }

  protected removePerson(id: string): void {
    this.personIds.update((ids) => ids.filter((personId) => personId !== id));
  }

  protected save(): void {
    this.submitted.set(true);
    if (!this.name().trim() || !this.fileName().trim() || !this.personIds().length) return;
    this.saved.emit({
      name: this.name().trim(), fileName: this.fileName().trim(), type: this.type(), size: this.size(),
      description: this.description(), note: this.note(), personIds: [...this.personIds()],
    });
  }
}

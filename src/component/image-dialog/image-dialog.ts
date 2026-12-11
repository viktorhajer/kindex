import { Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Person, fullName, lifeSpan } from '../../models/person';
import { IMAGE_TYPES, ImageMark, ImageType, SourceImage, SourceImageData } from '../../models/source-image';
import { PersonService } from '../../services/person.service';

type Tool = 'hand' | 'mark';

const MIN_SCALE = 0.05;
const MAX_SCALE = 20;
const MIN_MARK_SIZE = 0.003;

@Component({
  selector: 'app-image-dialog',
  imports: [FormsModule],
  templateUrl: './image-dialog.html',
  styleUrl: './image-dialog.scss',
})
export class ImageDialog {
  private readonly personService = inject(PersonService);

  readonly personId = input.required<string>();
  readonly image = input<SourceImage | null>(null);
  readonly imageUrl = input<string | null>(null);
  readonly initialFileName = input('');
  readonly saved = output<SourceImageData>();
  readonly cancelled = output<void>();
  readonly deleted = output<void>();

  protected readonly types = IMAGE_TYPES;
  protected readonly fullName = fullName;
  protected readonly lifeSpan = lifeSpan;

  protected readonly fileName = signal('');
  protected readonly type = signal<ImageType>('other-document');
  protected readonly urlField = signal('');
  protected readonly location = signal('');
  protected readonly note = signal('');
  protected readonly marks = signal<ImageMark[]>([]);
  protected readonly personIds = signal<string[]>([]);
  protected readonly focusedPersonId = signal<string | null>(null);
  protected readonly submitted = signal(false);

  protected readonly url = signal<string | null>(null);
  protected readonly tool = signal<Tool>('hand');
  protected readonly tx = signal(0);
  protected readonly ty = signal(0);
  protected readonly scale = signal(1);
  protected readonly brightness = signal(100);
  protected readonly contrast = signal(100);
  protected readonly sharpen = signal(0);
  protected readonly inverted = signal(false);

  protected readonly sharpenKernel = computed(() => {
    const a = this.sharpen() / 50;
    return `0 ${-a} 0 ${-a} ${1 + 4 * a} ${-a} 0 ${-a} 0`;
  });

  protected readonly imageFilter = computed(() => {
    const base = `brightness(${this.brightness()}%) contrast(${this.contrast()}%)`;
    const inverted = this.inverted() ? `${base} invert(100%)` : base;
    return this.sharpen() > 0 ? `${inverted} url(#kx-sharpen)` : inverted;
  });
  protected readonly naturalSize = signal<{ w: number; h: number } | null>(null);
  protected readonly draft = signal<ImageMark | null>(null);

  private readonly viewer = viewChild<ElementRef<HTMLElement>>('viewer');
  private pan: { x: number; y: number; tx: number; ty: number } | null = null;
  private drawStart: { x: number; y: number } | null = null;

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
    this.url.set(this.imageUrl());
    if (img) {
      this.fileName.set(img.fileName);
      this.type.set(img.type);
      this.urlField.set(img.url ?? '');
      this.location.set(img.location ?? '');
      this.note.set(img.note ?? '');
      this.marks.set(img.marks.map((m) => ({ ...m })));
      this.personIds.set([...img.personIds]);
    } else {
      this.fileName.set(this.initialFileName());
      this.personIds.set([this.personId()]);
    }
  }

  protected loadFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      this.naturalSize.set(null);
      this.url.set(URL.createObjectURL(file));
    }
    input.value = '';
  }

  protected onImageLoad(img: HTMLImageElement): void {
    this.naturalSize.set({ w: img.naturalWidth, h: img.naturalHeight });
    const box = this.viewer()?.nativeElement;
    if (!box) return;
    const k = Math.min(box.clientWidth / img.naturalWidth, box.clientHeight / img.naturalHeight, 1) * 0.95;
    this.scale.set(k);
    this.tx.set((box.clientWidth - img.naturalWidth * k) / 2);
    this.ty.set((box.clientHeight - img.naturalHeight * k) / 2);
  }

  protected onWheel(event: WheelEvent): void {
    event.preventDefault();
    const rect = this.viewer()!.nativeElement.getBoundingClientRect();
    const cx = event.clientX - rect.left;
    const cy = event.clientY - rect.top;
    const k = this.scale();
    const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, k * Math.exp(-event.deltaY * 0.0015)));
    this.tx.set(cx - ((cx - this.tx()) * next) / k);
    this.ty.set(cy - ((cy - this.ty()) * next) / k);
    this.scale.set(next);
  }

  protected onPointerDown(event: PointerEvent): void {
    if (event.button !== 0 || !this.naturalSize()) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    if (this.tool() === 'hand') {
      this.pan = { x: event.clientX, y: event.clientY, tx: this.tx(), ty: this.ty() };
    } else {
      this.drawStart = this.toImagePoint(event);
      this.draft.set({ id: '', ...this.drawStart, width: 0, height: 0 });
    }
  }

  protected onPointerMove(event: PointerEvent): void {
    if (this.pan) {
      this.tx.set(this.pan.tx + event.clientX - this.pan.x);
      this.ty.set(this.pan.ty + event.clientY - this.pan.y);
    } else if (this.drawStart) {
      const p = this.toImagePoint(event);
      this.draft.set({
        id: '',
        x: Math.min(p.x, this.drawStart.x),
        y: Math.min(p.y, this.drawStart.y),
        width: Math.abs(p.x - this.drawStart.x),
        height: Math.abs(p.y - this.drawStart.y),
      });
    }
  }

  protected onPointerUp(): void {
    const d = this.draft();
    if (d && d.width > MIN_MARK_SIZE && d.height > MIN_MARK_SIZE) {
      this.marks.update((list) => [...list, { ...d, id: crypto.randomUUID() }]);
    }
    this.pan = null;
    this.drawStart = null;
    this.draft.set(null);
  }

  protected removeMark(id: string): void {
    this.marks.update((list) => list.filter((m) => m.id !== id));
  }

  protected assignMark(markId: string, personId: string): void {
    this.marks.update((list) => list.map((m) => (m.id === markId ? { ...m, personId: personId || undefined } : m)));
  }

  protected toggleFocus(personId: string): void {
    this.focusedPersonId.update((id) => (id === personId ? null : personId));
  }

  protected addPerson(select: HTMLSelectElement): void {
    if (select.value) this.personIds.update((ids) => [...ids, select.value]);
    select.value = '';
  }

  protected removePerson(id: string): void {
    this.personIds.update((ids) => ids.filter((x) => x !== id));
    this.marks.update((list) => list.map((m) => (m.personId === id ? { ...m, personId: undefined } : m)));
    if (this.focusedPersonId() === id) this.focusedPersonId.set(null);
  }

  protected resetFilters(): void {
    this.brightness.set(100);
    this.contrast.set(100);
    this.sharpen.set(0);
    this.inverted.set(false);
  }

  protected save(): void {
    this.submitted.set(true);
    if (!this.fileName().trim() || !this.personIds().length) return;
    this.saved.emit({
      fileName: this.fileName().trim(),
      type: this.type(),
      url: this.urlField().trim(),
      location: this.location().trim(),
      note: this.note().trim(),
      marks: this.marks(),
      personIds: this.personIds(),
    });
  }

  private toImagePoint(event: PointerEvent): { x: number; y: number } {
    const size = this.naturalSize()!;
    const rect = this.viewer()!.nativeElement.getBoundingClientRect();
    const k = this.scale();
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    return {
      x: clamp((event.clientX - rect.left - this.tx()) / k / size.w),
      y: clamp((event.clientY - rect.top - this.ty()) / k / size.h),
    };
  }
}

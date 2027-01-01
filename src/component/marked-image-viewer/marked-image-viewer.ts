import { Component, DestroyRef, ElementRef, computed, effect, inject, input, model, signal, untracked } from '@angular/core';
import { ImageMark } from '../../models/image-mark';
import { Person, fullName } from '../../models/person';
import { fitImage, zoomImage, MIN_IMAGE_SCALE, MAX_IMAGE_SCALE } from '../image-view-transform';

type Point = { x: number; y: number };
type Gesture =
  | { kind: 'pan'; pointerId: number; start: Point; origin: Point }
  | { kind: 'mark'; pointerId: number; start: Point };

const MIN_MARK_SIZE = 0.003;
const FOCUS_DURATION = 500;

@Component({
  selector: 'app-marked-image-viewer',
  templateUrl: './marked-image-viewer.html',
  styleUrl: './marked-image-viewer.scss',
  host: {
    '[class.mark]': 'tool() === "mark"',
    '[class.hand]': 'tool() === "hand"',
    '(wheel)': 'onWheel($event)',
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'onPointerEnd($event, true)',
    '(pointercancel)': 'onPointerEnd($event)',
    '(lostpointercapture)': 'onPointerEnd($event)',
  },
})
export class MarkedImageViewer {
  private readonly viewer = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly url = input.required<string | null>();
  readonly alt = input('');
  readonly imageFilter = input('none');
  readonly linkedPersons = input.required<Person[]>();
  readonly focusedPersonId = input<string | null>(null);
  readonly marks = model.required<ImageMark[]>();

  protected readonly fullName = fullName;
  protected readonly tool = signal<'hand' | 'mark'>('hand');
  protected readonly hideMarks = signal(false);
  protected readonly view = signal({ x: 0, y: 0, scale: 1 });
  private readonly loadedImage = signal<{ src: string; width: number; height: number } | null>(null);
  private readonly failedUrl = signal<string | null>(null);
  protected readonly naturalSize = computed(() => {
    const image = this.loadedImage();
    return image?.src === this.url() ? image : null;
  });
  protected readonly loadError = computed(() => !!this.url() && this.failedUrl() === this.url());
  protected readonly draft = signal<ImageMark | null>(null);
  private gesture: Gesture | null = null;
  private focusFrame: number | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancelFocusAnimation());
    effect(() => {
      const size = this.naturalSize();
      const personId = this.focusedPersonId();
      this.cancelFocusAnimation();
      if (size && personId) {
        untracked(() => this.focusMarks(personId, size));
      }
    });
  }

  protected onImageLoad(image: HTMLImageElement): void {
    const size = { src: image.src, width: image.naturalWidth, height: image.naturalHeight };
    if (size.src !== this.url()) return;
    this.view.set(fitImage({ width: this.viewer.clientWidth, height: this.viewer.clientHeight }, size));
    this.failedUrl.set(null);
    this.loadedImage.set(size);
  }

  protected onImageError(image: HTMLImageElement): void {
    if (image.src === this.url()) this.failedUrl.set(image.src);
  }

  protected setTool(tool: 'hand' | 'mark'): void {
    this.tool.set(tool);
    if (tool === 'mark') this.hideMarks.set(false);
  }

  protected onWheel(event: WheelEvent): void {
    if (!this.naturalSize()) return;
    event.preventDefault();
    if (this.gesture) return;
    this.cancelFocusAnimation();
    const point = this.viewerPoint(event);
    this.view.update((view) => zoomImage(view, point, event.deltaY));
  }

  protected onPointerDown(event: PointerEvent): void {
    const size = this.naturalSize();
    if (event.button !== 0 || this.gesture || !size) return;
    this.cancelFocusAnimation();
    const start = this.viewerPoint(event);
    this.gesture = this.tool() === 'hand'
      ? { kind: 'pan', pointerId: event.pointerId, start, origin: this.view() }
      : { kind: 'mark', pointerId: event.pointerId, start: this.toImagePoint(start, size) };
    this.viewer.setPointerCapture(event.pointerId);
  }

  protected onPointerMove(event: PointerEvent): void {
    const gesture = this.gesture;
    const size = this.naturalSize();
    if (!gesture || gesture.pointerId !== event.pointerId || !size) return;
    const point = this.viewerPoint(event);
    if (gesture.kind === 'pan') {
      this.view.update((view) => ({
        ...view, x: gesture.origin.x + point.x - gesture.start.x, y: gesture.origin.y + point.y - gesture.start.y,
      }));
    } else {
      const p = this.toImagePoint(point, size);
      this.draft.set({
        id: '',
        x: Math.min(p.x, gesture.start.x),
        y: Math.min(p.y, gesture.start.y),
        width: Math.abs(p.x - gesture.start.x),
        height: Math.abs(p.y - gesture.start.y),
      });
    }
  }

  protected onPointerEnd(event: PointerEvent, commit = false): void {
    if (this.gesture?.pointerId !== event.pointerId) return;
    const draft = this.draft();
    this.gesture = null;
    this.draft.set(null);
    if (commit && draft && draft.width > MIN_MARK_SIZE && draft.height > MIN_MARK_SIZE) {
      this.marks.update((marks) => [...marks, { ...draft, id: crypto.randomUUID() }]);
    }
  }

  protected assignMark(id: string, select: HTMLSelectElement): void {
    this.marks.update((marks) => marks.map((mark) =>
      mark.id === id ? { ...mark, personId: select.value || undefined } : mark));
  }

  protected removeMark(id: string): void {
    this.marks.update((marks) => marks.filter((mark) => mark.id !== id));
  }

  private viewerPoint(event: MouseEvent): Point {
    const rect = this.viewer.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private toImagePoint(point: Point, size: { width: number; height: number }): Point {
    const view = this.view();
    const clamp = (value: number) => Math.min(1, Math.max(0, value));
    return {
      x: clamp((point.x - view.x) / view.scale / size.width),
      y: clamp((point.y - view.y) / view.scale / size.height),
    };
  }

  private focusMarks(personId: string, size: { width: number; height: number }): void {
    const marks = this.marks().filter((mark) => mark.personId === personId && mark.width > 0 && mark.height > 0);
    const { clientWidth: width, clientHeight: height } = this.viewer;
    if (!marks.length || !width || !height) return;

    const left = Math.min(...marks.map((mark) => mark.x)) * size.width;
    const right = Math.max(...marks.map((mark) => mark.x + mark.width)) * size.width;
    const top = Math.min(...marks.map((mark) => mark.y)) * size.height;
    const bottom = Math.max(...marks.map((mark) => mark.y + mark.height)) * size.height;
    const scale = Math.min(MAX_IMAGE_SCALE, Math.max(MIN_IMAGE_SCALE, Math.min(
      width * 0.8 / (right - left), height * 0.8 / (bottom - top),
    )));
    const target = { x: width / 2 - (left + right) / 2 * scale, y: height / 2 - (top + bottom) / 2 * scale, scale };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.view.set(target);
      return;
    }

    const initial = this.view();
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / FOCUS_DURATION);
      const eased = 1 - (1 - progress) ** 3;
      this.view.set({
        x: initial.x + (target.x - initial.x) * eased,
        y: initial.y + (target.y - initial.y) * eased,
        scale: initial.scale + (target.scale - initial.scale) * eased,
      });
      this.focusFrame = progress < 1 ? requestAnimationFrame(step) : null;
    };
    this.focusFrame = requestAnimationFrame(step);
  }

  private cancelFocusAnimation(): void {
    if (this.focusFrame !== null) cancelAnimationFrame(this.focusFrame);
    this.focusFrame = null;
  }
}

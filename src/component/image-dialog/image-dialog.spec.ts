import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ImageDialog } from './image-dialog';

describe('ImageDialog filters', () => {
  it('toggles inversion and resets all filters without changing the source', async () => {
    await TestBed.configureTestingModule({ imports: [ImageDialog] }).compileComponents();
    const fixture = TestBed.createComponent(ImageDialog);
    fixture.componentRef.setInput('personId', 'person-1');
    fixture.componentRef.setInput('imageUrl', 'https://example.com/image.png');
    fixture.componentRef.setInput('initialFileName', 'source.png');
    fixture.detectChanges();
    await fixture.whenStable();

    const root: HTMLElement = fixture.nativeElement;
    const image = root.querySelector<HTMLImageElement>('.world img')!;
    const sliders = root.querySelectorAll<HTMLInputElement>('.adjust input[type="range"]');
    const invert = root.querySelector<HTMLButtonElement>('button[aria-label="Inverz"]')!;
    const reset = root.querySelector<HTMLButtonElement>('button[aria-label="Szűrők visszaállítása"]')!;

    expect(image.style.filter).toBe('brightness(100%) contrast(100%)');
    invert.click();
    fixture.detectChanges();
    expect(invert.getAttribute('aria-pressed')).toBe('true');
    expect(image.style.filter).toContain('invert(100%)');
    invert.click();
    fixture.detectChanges();
    expect(invert.getAttribute('aria-pressed')).toBe('false');
    expect(image.style.filter).not.toContain('invert');

    ['150', '75', '40'].forEach((value, index) => {
      sliders[index].value = value;
      sliders[index].dispatchEvent(new Event('input'));
    });
    invert.click();
    fixture.detectChanges();
    expect(image.style.filter).toBe('brightness(150%) contrast(75%) invert(100%) url(#kx-sharpen)');

    reset.click();
    fixture.detectChanges();
    expect(Array.from(sliders, (slider) => slider.value)).toEqual(['100', '100', '0']);
    expect(image.style.filter).toBe('brightness(100%) contrast(100%)');
    expect(invert.getAttribute('aria-pressed')).toBe('false');
    expect(root.querySelector<HTMLInputElement>('input[name="fileName"]')!.value).toBe('source.png');
  });
});

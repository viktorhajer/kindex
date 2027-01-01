import { SecurityContext, Injectable, inject } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import type { Content } from 'pdfmake/interfaces';

@Injectable({ providedIn: 'root' })
export class DocumentPdfService {
  private readonly sanitizer = inject(DomSanitizer);

  async export(markdown: string, name: string): Promise<void> {
    const [{ marked }, converterModule, pdfModule, fontsModule] = await Promise.all([
      import('marked'),
      import('html-to-pdfmake'),
      import('pdfmake/build/pdfmake'),
      import('pdfmake/build/vfs_fonts'),
    ]);

    const html = marked.parse(markdown, { async: false });
    const safeHtml = this.sanitizer.sanitize(SecurityContext.HTML, html) ?? '';
    const parsed = new DOMParser().parseFromString(safeHtml, 'text/html');
    for (const element of Array.from(parsed.body.querySelectorAll('*'))) {
      element.removeAttribute('style');
      element.removeAttribute('color');
      element.removeAttribute('bgcolor');
      // A html-to-pdfmake az align attribútumot nem ismeri, csak a text-align stílust
      const align = element.getAttribute('align')?.toLowerCase();
      if (align && ['left', 'center', 'right', 'justify'].includes(align)) {
        element.setAttribute('style', `text-align: ${align}`);
      }
      if (element.tagName === 'A' && element.getAttribute('href')?.startsWith('#')) {
        element.removeAttribute('href');
      }
    }
    await Promise.all(Array.from(parsed.images, async (image) => {
      image.src = await this.grayscaleImage(image.src);
      image.removeAttribute('width');
      image.removeAttribute('height');
    }));

    const content = converterModule.default(parsed.body.innerHTML, {
      window,
      defaultStyles: { a: { color: '#000000', decoration: 'underline' }, pre: { alignment: 'left' } },
      customTag: ({ element, ret }) => {
        if (element.tagName === 'IMG') ret['fit'] = [475, 700];
        return ret;
      },
    });
    const pdf = pdfModule.default;
    pdf.addVirtualFileSystem(fontsModule.default);
    const safeName = name.trim().replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/, '') || 'dokumentum';
    await pdf.createPdf({
      pageSize: 'A4',
      pageMargins: [60, 48, 60, 48],
      defaultStyle: { font: 'Roboto', color: '#000000', fontSize: 11, alignment: 'justify' },
      content: content as Content,
    }).download(`${safeName}.pdf`);
  }

  private async grayscaleImage(src: string): Promise<string> {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('A dokumentumban lévő kép nem tölthető be.'));
      image.src = src;
    });
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('A dokumentumban lévő kép nem alakítható át.');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const gray = Math.round(0.299 * pixels.data[i] + 0.587 * pixels.data[i + 1] + 0.114 * pixels.data[i + 2]);
      pixels.data[i] = gray;
      pixels.data[i + 1] = gray;
      pixels.data[i + 2] = gray;
    }
    context.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/png');
  }
}

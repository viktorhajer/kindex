import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DocumentPdfService } from './document-pdf.service';

describe('DocumentPdfService', () => {
  afterEach(() => vi.restoreAllMocks());

  it('creates a multi-page A4 PDF from formatted Markdown with Hungarian text', async () => {
    const pdf = (await import('pdfmake/build/pdfmake')).default;
    const original = pdf.createPdf.bind(pdf);
    let bytes: Uint8Array | undefined;
    let filename = '';
    const create = vi.spyOn(pdf, 'createPdf').mockImplementation((definition, ...args) => {
      const generated = original(definition, ...args);
      vi.spyOn(generated, 'download').mockImplementation(async (name) => {
        filename = name ?? '';
        bytes = await generated.getBuffer();
      });
      return generated;
    });
    const service = TestBed.inject(DocumentPdfService);
    const paragraph = 'Árvíztűrő tükörfúrógép – őseink története. ';
    await service.export(`# Cím\n\n**Félkövér** és *dőlt*.\n\n- Egy\n- Kettő\n\n${paragraph.repeat(600)}`, 'Család: napló');

    expect(filename).toBe('Család_ napló.pdf');
    const definition = create.mock.calls[0][0];
    expect(definition.pageSize).toBe('A4');
    expect(definition.defaultStyle?.color).toBe('#000000');
    expect(JSON.stringify(definition.content)).toContain('Félkövér');
    expect(JSON.stringify(definition.content)).toContain('bold');
    expect(bytes).toBeDefined();
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text.startsWith('%PDF-')).toBe(true);
    expect(text).toMatch(/\/MediaBox\s*\[\s*0\s+0\s+595\.28\s+841\.89\s*\]/);
    const pageTree = text.match(/\/Count\s+(\d+)/);
    expect(Number(pageTree?.[1])).toBeGreaterThan(1);
  });

  it('exports empty documents and removes supplied HTML colors', async () => {
    const pdf = (await import('pdfmake/build/pdfmake')).default;
    const original = pdf.createPdf.bind(pdf);
    const create = vi.spyOn(pdf, 'createPdf').mockImplementation((definition, ...args) => {
      const generated = original(definition, ...args);
      vi.spyOn(generated, 'download').mockImplementation(async () => { await generated.getBuffer(); });
      return generated;
    });
    const service = TestBed.inject(DocumentPdfService);
    await service.export('', '');
    await service.export('<span style="color: red">Piros</span> [link](https://example.com)', 'példa');
    const definition = create.mock.calls[1][0];
    expect(JSON.stringify(definition.content)).not.toMatch(/red|blue|#ff0000/i);
    expect(JSON.stringify(definition.content)).toContain('Piros');
  });
});

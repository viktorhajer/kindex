import { Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Token } from 'marked';
import { Document, DocumentData } from '../../models/document';
import { Person, fullName, lifeSpanWithDeceased } from '../../models/person';
import { PersonService } from '../../services/person.service';
import { DocumentPdfService } from '../../services/document-pdf.service';
import { ConfirmDialog } from '../confirm-dialog/confirm-dialog';
import { PersonDates } from '../person-dates/person-dates';

@Component({
  selector: 'app-document-dialog',
  imports: [FormsModule, ConfirmDialog, PersonDates],
  templateUrl: './document-dialog.html',
  styleUrl: './document-dialog.scss',
})
export class DocumentDialog {
  private readonly personService = inject(PersonService);
  private readonly pdfService = inject(DocumentPdfService);
  readonly personId = input.required<string>();
  readonly document = input<Document | null>(null);
  readonly error = input('');
  readonly saved = output<DocumentData>();
  readonly cancelled = output<void>();
  readonly deleted = output<void>();

  protected readonly name = signal('');
  protected readonly description = signal('');
  protected readonly content = signal('');
  protected readonly preview = signal(false);
  protected readonly previewInverted = signal(true);
  protected readonly previewLoading = signal(false);
  protected readonly previewError = signal('');
  protected readonly renderedContent = signal('');
  protected readonly exporting = signal(false);
  protected readonly exportError = signal('');
  protected readonly copyStatus = signal<'' | 'success' | 'error'>('');
  protected readonly importLoading = signal(false);
  protected readonly importError = signal('');
  private contentRevision = 0;
  private readonly previewElement = viewChild<ElementRef<HTMLElement>>('previewContent');
  protected readonly personIds = signal<string[]>([]);
  protected readonly submitted = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly fullName = fullName;
  protected readonly lifeSpan = lifeSpanWithDeceased;
  protected readonly linkedPersons = computed(() => this.personIds()
    .map((id) => this.personService.get(id)).filter((person): person is Person => !!person));
  protected readonly availablePersons = computed(() => {
    const ids = new Set(this.personIds());
    return this.personService.persons().filter((person) => !ids.has(person.id));
  });

  ngOnInit(): void {
    const doc = this.document();
    this.name.set(doc?.name ?? '');
    this.description.set(doc?.description ?? '');
    this.content.set(doc?.content ?? '');
    this.personIds.set(doc ? [...doc.personIds] : [this.personId()]);
    if (doc) void this.togglePreview();
  }

  protected addPerson(select: HTMLSelectElement): void {
    if (select.value && !this.personIds().includes(select.value)) this.personIds.update((ids) => [...ids, select.value]);
    select.value = '';
  }

  protected removePerson(id: string): void {
    this.personIds.update((ids) => ids.filter((personId) => personId !== id));
  }

  protected updateContent(value: string): void {
    this.contentRevision++;
    this.content.set(value);
    this.copyStatus.set('');
    this.importError.set('');
  }

  protected async importMarkdown(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.importLoading()) return;
    if (!/\.md$/i.test(file.name)) {
      this.importError.set('Csak .md kiterjesztésű Markdown-fájl választható.');
      return;
    }

    const revision = this.contentRevision;
    this.importLoading.set(true);
    this.importError.set('');
    try {
      const content = await file.text();
      let heading = '';
      if (!this.name().trim()) {
        const { marked } = await import('marked');
        marked.walkTokens(marked.lexer(content), (token) => {
          if (!heading && token.type === 'heading' && Array.isArray(token.tokens)) {
            heading = this.plainText(token.tokens).trim();
          }
        });
      }
      if (this.contentRevision !== revision || this.content()) {
        this.importError.set('A tartalom időközben megváltozott, ezért a fájlt nem másoltuk be.');
        return;
      }
      this.content.set(content);
      this.contentRevision++;
      if (!this.name().trim() && heading) this.name.set(heading);
      this.preview.set(false);
      this.copyStatus.set('');
    } catch (error) {
      console.error('A Markdown-fájl beolvasása nem sikerült.', error);
      this.importError.set('A Markdown-fájl beolvasása nem sikerült.');
    } finally {
      this.importLoading.set(false);
    }
  }

  private plainText(tokens: Token[]): string {
    const text = tokens.map((token) => {
      if (token.type === 'html') return '';
      if (token.type === 'br') return ' ';
      if ('tokens' in token && Array.isArray(token.tokens) && token.tokens.length) {
        return this.plainText(token.tokens);
      }
      return 'text' in token && typeof token.text === 'string' ? token.text : '';
    }).join('');
    const textarea = document.createElement('textarea');
    textarea.innerHTML = text;
    return textarea.value;
  }

  protected async togglePreview(): Promise<void> {
    this.copyStatus.set('');
    if (this.preview()) {
      this.preview.set(false);
      return;
    }
    this.previewLoading.set(true);
    this.previewError.set('');
    try {
      const { marked } = await import('marked');
      this.renderedContent.set(marked.parse(this.content(), { async: false }));
      this.preview.set(true);
    } catch (error) {
      console.error('A dokumentum előnézete nem hozható létre.', error);
      this.previewError.set('Az előnézet betöltése nem sikerült.');
    } finally {
      this.previewLoading.set(false);
    }
  }

  protected async exportPdf(): Promise<void> {
    this.exporting.set(true);
    this.exportError.set('');
    try {
      await this.pdfService.export(this.content(), this.name());
    } catch (error) {
      console.error('A PDF exportálása nem sikerült.', error);
      this.exportError.set('A PDF exportálása nem sikerült. Ellenőrizd a dokumentumban szereplő képeket.');
    } finally {
      this.exporting.set(false);
    }
  }

  protected async copyContent(): Promise<void> {
    try {
      if (this.preview()) {
        const element = this.previewElement()?.nativeElement;
        if (!element || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
          throw new Error('A formázott másolás nem támogatott.');
        }
        const item = new ClipboardItem({
          'text/html': new Blob([element.innerHTML], { type: 'text/html' }),
          'text/plain': new Blob([element.innerText ?? element.textContent ?? ''], { type: 'text/plain' }),
        });
        await navigator.clipboard.write([item]);
      } else {
        await navigator.clipboard.writeText(this.content());
      }
      this.copyStatus.set('success');
    } catch {
      this.copyStatus.set('error');
    }
  }

  protected save(): void {
    this.submitted.set(true);
    if (!this.name().trim() || !this.personIds().length) return;
    this.saved.emit({
      name: this.name().trim(),
      description: this.description(),
      content: this.content(),
      personIds: [...this.personIds()],
    });
  }
}

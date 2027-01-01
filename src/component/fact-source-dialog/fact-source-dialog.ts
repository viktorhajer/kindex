import { Component, computed, inject, input, output, signal } from '@angular/core';
import { imageTypeLabel } from '../../models/source-image';
import { ImageService } from '../../services/image.service';

const nameCollator = new Intl.Collator('hu');

@Component({
  selector: 'app-fact-source-dialog',
  templateUrl: './fact-source-dialog.html',
  styleUrl: '../fact-share-dialog/fact-share-dialog.scss',
})
export class FactSourceDialog {
  private readonly imageService = inject(ImageService);

  readonly personId = input.required<string>();
  readonly sourceIds = input.required<string[]>();
  readonly saved = output<string[]>();
  readonly cancelled = output<void>();

  protected readonly query = signal('');
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly typeLabel = imageTypeLabel;
  protected readonly sources = computed(() => {
    const query = this.query().trim().toLocaleLowerCase('hu');
    return this.imageService.forPerson(this.personId())
      .filter((source) => `${source.fileName} ${imageTypeLabel(source.type)}`.toLocaleLowerCase('hu').includes(query))
      .sort((a, b) => nameCollator.compare(a.fileName, b.fileName));
  });

  ngOnInit(): void {
    this.selected.set(new Set(this.sourceIds()));
  }

  protected toggle(id: string, checked: boolean): void {
    this.selected.update((selected) => {
      const next = new Set(selected);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  protected save(): void {
    this.saved.emit([...this.selected()]);
  }
}

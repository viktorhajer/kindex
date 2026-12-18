import { Component, computed, inject, input, output } from '@angular/core';
import { IMAGE_TYPES, SourceImage } from '../../models/source-image';
import { ImageService } from '../../services/image.service';
import { SourceList } from '../source-list/source-list';

@Component({
  selector: 'app-all-sources-dialog',
  imports: [SourceList],
  templateUrl: './all-sources-dialog.html',
  styleUrl: './all-sources-dialog.scss',
})
export class AllSourcesDialog {
  protected readonly imageService = inject(ImageService);

  readonly query = input('');
  readonly type = input('');
  readonly queryChanged = output<string>();
  readonly typeChanged = output<string>();
  readonly imageOpened = output<SourceImage>();
  readonly closed = output<void>();

  protected readonly types = IMAGE_TYPES;
  protected readonly filteredImages = computed(() => {
    const query = this.query().trim().toLocaleLowerCase('hu');
    const type = this.type();
    return this.imageService.images().filter((image) =>
      (!type || image.type === type) && image.fileName.toLocaleLowerCase('hu').includes(query),
    );
  });
}

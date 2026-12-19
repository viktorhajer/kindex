import { Component, computed, inject, input, output } from '@angular/core';
import { Person, fullName } from '../../models/person';
import { SourceImage } from '../../models/source-image';
import { ImageService } from '../../services/image.service';
import { SourceList } from '../source-list/source-list';
import { PersonDates } from '../person-dates/person-dates';

@Component({
  selector: 'app-sources-dialog',
  imports: [SourceList, PersonDates],
  templateUrl: './sources-dialog.html',
  styleUrl: './sources-dialog.scss',
})
export class SourcesDialog {
  private readonly imageService = inject(ImageService);
  readonly first = input.required<Person>();
  readonly second = input.required<Person>();
  readonly imageOpened = output<SourceImage>();
  readonly imageUploaded = output<File>();
  readonly closed = output<void>();
  protected readonly fullName = fullName;
  protected readonly images = computed(() =>
    this.imageService.images().filter((image) =>
      image.personIds.includes(this.first().id) && image.personIds.includes(this.second().id),
    ),
  );

  protected onFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.imageUploaded.emit(file);
    input.value = '';
  }
}

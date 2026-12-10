import { Component, computed, inject, input, output } from '@angular/core';
import { Person, fullName, lifeSpan } from '../../models/person';
import { SourceImage, imageTypeLabel } from '../../models/source-image';
import { ImageService } from '../../services/image.service';
import { Avatar } from '../avatar/avatar';

@Component({
  selector: 'app-person-sidebar',
  imports: [Avatar],
  templateUrl: './person-sidebar.html',
  styleUrl: './person-sidebar.scss',
})
export class PersonSidebar {
  private readonly imageService = inject(ImageService);

  readonly person = input.required<Person>();
  readonly closed = output<void>();
  readonly edit = output<void>();
  readonly remove = output<void>();
  readonly imageUploaded = output<File>();
  readonly imageOpened = output<SourceImage>();
  readonly imageRemoved = output<SourceImage>();

  protected readonly images = computed(() => this.imageService.forPerson(this.person().id));
  protected readonly fullName = fullName;
  protected readonly lifeSpan = lifeSpan;
  protected readonly imageTypeLabel = imageTypeLabel;

  protected onFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.imageUploaded.emit(file);
    input.value = '';
  }
}

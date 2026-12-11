import { Component, computed, inject, input, output } from '@angular/core';
import { Person, fullName, lifeSpan } from '../../models/person';
import { SourceImage, imageTypeLabel } from '../../models/source-image';
import { ImageService } from '../../services/image.service';
import { PersonService } from '../../services/person.service';
import { Avatar } from '../avatar/avatar';

@Component({
  selector: 'app-person-sidebar',
  imports: [Avatar],
  templateUrl: './person-sidebar.html',
  styleUrl: './person-sidebar.scss',
})
export class PersonSidebar {
  private readonly imageService = inject(ImageService);
  private readonly personService = inject(PersonService);

  readonly person = input.required<Person>();
  readonly closed = output<void>();
  readonly edit = output<void>();
  readonly favoriteToggled = output<void>();
  readonly remove = output<void>();
  readonly imageUploaded = output<File>();
  readonly imageOpened = output<SourceImage>();

  protected readonly generation = computed(() => this.personService.generations().get(this.person().id));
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

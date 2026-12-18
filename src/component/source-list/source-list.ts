import { Component, computed, inject, input, output } from '@angular/core';
import { fullName } from '../../models/person';
import { SourceImage, imageTypeLabel } from '../../models/source-image';
import { PersonService } from '../../services/person.service';

@Component({
  selector: 'app-source-list',
  templateUrl: './source-list.html',
  styleUrl: './source-list.scss',
})
export class SourceList {
  private readonly personService = inject(PersonService);

  readonly images = input.required<SourceImage[]>();
  readonly showPeople = input(false);
  readonly imageOpened = output<SourceImage>();
  protected readonly imageTypeLabel = imageTypeLabel;
  protected readonly peopleById = computed(() =>
    new Map(this.personService.persons().map((person) => [person.id, fullName(person)])),
  );

  protected linkedPeople(image: SourceImage): string {
    const people = this.peopleById();
    return image.personIds.map((id) => people.get(id)).filter((name): name is string => !!name).join(', ');
  }
}

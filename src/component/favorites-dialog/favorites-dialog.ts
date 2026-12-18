import { Component, computed, inject, output, signal } from '@angular/core';
import { fullName, lifeSpanWithDeceased } from '../../models/person';
import { PersonService } from '../../services/person.service';

const nameCollator = new Intl.Collator('hu');

@Component({
  selector: 'app-favorites-dialog',
  templateUrl: './favorites-dialog.html',
  styleUrl: './favorites-dialog.scss',
})
export class FavoritesDialog {
  private readonly service = inject(PersonService);

  readonly selected = output<string>();
  readonly closed = output<void>();

  protected readonly query = signal('');
  protected readonly fullName = fullName;
  protected readonly lifeSpanWithDeceased = lifeSpanWithDeceased;
  protected readonly favorites = computed(() => {
    const query = this.query().trim().toLocaleLowerCase('hu');
    return this.service.persons()
      .filter((person) => person.favorite && fullName(person).toLocaleLowerCase('hu').includes(query))
      .sort((a, b) =>
        nameCollator.compare(a.lastName, b.lastName) ||
        nameCollator.compare(a.firstName, b.firstName) ||
        (a.birthDate && b.birthDate ? a.birthDate.localeCompare(b.birthDate, 'hu') : a.birthDate ? -1 : b.birthDate ? 1 : 0),
      );
  });
  protected readonly hasFavorites = computed(() =>
    this.service.persons()
      .some((person) => person.favorite),
  );
}

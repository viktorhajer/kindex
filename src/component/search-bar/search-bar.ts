import { Component, computed, inject, signal } from '@angular/core';
import { Person, fullName } from '../../models/person';
import { PersonService } from '../../services/person.service';
import { PersonDates } from '../person-dates/person-dates';

const MAX_RESULTS = 8;

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

@Component({
  selector: 'app-search-bar',
  imports: [PersonDates],
  templateUrl: './search-bar.html',
  styleUrl: './search-bar.scss',
})
export class SearchBar {
  private readonly service = inject(PersonService);

  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly active = signal(0);

  protected readonly results = computed(() => {
    const tokens = normalize(this.query()).split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];
    return this.service
      .persons()
      .filter((p) => {
        const name = normalize(fullName(p));
        return tokens.every((t) => name.includes(t));
      })
      .slice(0, MAX_RESULTS);
  });

  protected readonly fullName = fullName;

  protected onInput(value: string): void {
    this.query.set(value);
    this.active.set(0);
    this.open.set(true);
  }

  protected onKey(event: KeyboardEvent): void {
    const count = this.results().length;
    if (event.key === 'ArrowDown' && count) {
      event.preventDefault();
      this.active.update((i) => (i + 1) % count);
    } else if (event.key === 'ArrowUp' && count) {
      event.preventDefault();
      this.active.update((i) => (i - 1 + count) % count);
    } else if (event.key === 'Enter') {
      const p = this.results()[this.active()];
      if (p) this.choose(p);
    } else if (event.key === 'Escape') {
      this.open.set(false);
    }
  }

  protected choose(person: Person): void {
    this.query.set('');
    this.open.set(false);
    this.service.reveal(person.id);
  }
}

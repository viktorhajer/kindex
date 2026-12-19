import { Component, computed, input } from '@angular/core';
import { Person, lifeSpanWithDeceased } from '../../models/person';

@Component({
  selector: '[appPersonDates]',
  template: '{{ text() }}',
  host: { '[style.display]': 'text() ? null : "none"' },
})
export class PersonDates {
  readonly person = input.required<Person>();
  readonly parenthesized = input(false);

  protected readonly text = computed(() => {
    const dates = lifeSpanWithDeceased(this.person());
    return dates && this.parenthesized() ? ` (${dates})` : dates;
  });
}

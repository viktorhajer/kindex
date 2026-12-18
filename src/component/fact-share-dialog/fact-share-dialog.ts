import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Person, fullName, lifeSpanWithDeceased } from '../../models/person';
import { PersonService } from '../../services/person.service';

const nameCollator = new Intl.Collator('hu');

@Component({
  selector: 'app-fact-share-dialog',
  templateUrl: './fact-share-dialog.html',
  styleUrl: './fact-share-dialog.scss',
})
export class FactShareDialog {
  private readonly personService = inject(PersonService);

  readonly person = input.required<Person>();
  readonly personIds = input.required<string[]>();
  readonly saved = output<string[]>();
  readonly cancelled = output<void>();

  protected readonly query = signal('');
  protected readonly expanded = signal(false);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly fullName = fullName;
  protected readonly lifeSpanWithDeceased = lifeSpanWithDeceased;
  protected readonly relationships = computed(() => {
    const person = this.person();
    const relationships = new Map<string, string[]>();
    const add = (id: string | undefined, label: string) => {
      if (!id || id === person.id) return;
      const labels = relationships.get(id) ?? [];
      if (!labels.includes(label)) relationships.set(id, [...labels, label]);
    };
    add(person.fatherId, 'szülő');
    add(person.motherId, 'szülő');
    for (const child of this.personService.persons()) {
      if (child.fatherId !== person.id && child.motherId !== person.id) continue;
      add(child.id, 'gyermek');
      const partnerId = child.fatherId === person.id ? child.motherId : child.fatherId;
      const partner = this.personService.get(partnerId);
      if (partner) add(partner.id, partner.gender === 'female' ? 'feleség' : 'férj');
    }
    return relationships;
  });
  protected readonly people = computed(() => {
    const person = this.person();
    const all = this.personService.persons();
    const inTree = this.personService.generations();
    const relatives = this.relationships();
    const query = this.query().trim().toLocaleLowerCase('hu');
    return all.filter((p) => p.id !== person.id && inTree.has(p.id) &&
      (this.expanded() || relatives.has(p.id)) &&
      fullName(p).toLocaleLowerCase('hu').includes(query))
      .sort((a, b) => nameCollator.compare(a.lastName, b.lastName) ||
        nameCollator.compare(a.firstName, b.firstName));
  });

  ngOnInit(): void {
    this.selected.set(new Set(this.personIds().filter((id) => id !== this.person().id)));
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
    this.saved.emit([this.person().id, ...this.selected()]);
  }
}

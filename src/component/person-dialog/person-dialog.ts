import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Gender, Person, PersonData, dateYear } from '../../models/person';
import { Fact } from '../../models/fact';
import { FactShareDialog } from '../fact-share-dialog/fact-share-dialog';

@Component({
  selector: 'app-person-dialog',
  imports: [FormsModule, FactShareDialog],
  templateUrl: './person-dialog.html',
  styleUrl: './person-dialog.scss',
})
export class PersonDialog {
  readonly title = input('Személy létrehozása');
  readonly person = input<Person | null>(null);
  readonly allowedGenders = input<Gender[]>(['male', 'female']);
  readonly facts = input<Fact[]>([]);
  readonly saveError = input('');
  readonly saved = output<PersonData>();
  readonly editSaved = output<{ person: PersonData; facts: Fact[]; detachedFacts: Fact[]; deletedFactIds: string[] }>();
  readonly cancelled = output<void>();

  protected readonly lastName = signal('');
  protected readonly firstName = signal('');
  protected readonly birthDate = signal('');
  protected readonly deathDate = signal('');
  protected readonly birthPlace = signal('');
  protected readonly deathPlace = signal('');
  protected readonly gender = signal<Gender>('male');
  protected readonly deceased = signal(false);
  protected readonly submitted = signal(false);
  protected readonly draftFacts = signal<Fact[]>([]);
  protected readonly sharingFact = signal<Fact | null>(null);
  protected readonly deletingFact = signal<Fact | null>(null);
  private readonly detachedFacts = signal<Fact[]>([]);
  private readonly deletedFactIds = signal<string[]>([]);

  protected readonly yearError = computed(() => {
    const birth = dateYear(this.birthDate());
    const death = dateYear(this.deathDate());
    if ((this.birthDate() && !birth) || (this.deathDate() && !death)) {
      return 'A megadott időpont első 4 karaktere számjegy legyen.';
    }
    if (birth !== undefined && death !== undefined && death < birth) {
      return 'Az elhalálozás éve nem lehet korábbi a születés événél.';
    }
    return '';
  });

  ngOnInit(): void {
    const p = this.person();
    if (p) {
      this.draftFacts.set(this.facts().map((fact) => ({ ...fact, personIds: [...fact.personIds] })));
      this.lastName.set(p.lastName);
      this.firstName.set(p.firstName);
      this.birthDate.set(p.birthDate ?? '');
      this.deathDate.set(p.deathDate ?? '');
      this.birthPlace.set(p.birthPlace ?? '');
      this.deathPlace.set(p.deathPlace ?? '');
      this.gender.set(p.gender);
      this.deceased.set(p.deceased ?? !!(p.deathDate || p.deathPlace));
    } else if (!this.allowedGenders().includes(this.gender())) {
      this.gender.set(this.allowedGenders()[0]);
    }
  }

  protected updateDeathDate(value: string): void {
    this.deathDate.set(value);
    if (value.trim()) this.deceased.set(true);
  }

  protected updateDeathPlace(value: string): void {
    this.deathPlace.set(value);
    if (value.trim()) this.deceased.set(true);
  }

  protected addFact(): void {
    const person = this.person();
    if (!person) return;
    this.draftFacts.update((facts) => [...facts, { id: crypto.randomUUID(), name: '', personIds: [person.id] }]);
  }

  protected updateFact(id: string, field: 'name' | 'date' | 'place', value: string): void {
    this.draftFacts.update((facts) => facts.map((fact) => fact.id === id ? { ...fact, [field]: value } : fact));
  }

  protected saveSharing(personIds: string[]): void {
    const fact = this.sharingFact();
    if (!fact) return;
    this.draftFacts.update((facts) => facts.map((item) => item.id === fact.id ? { ...item, personIds } : item));
    this.sharingFact.set(null);
  }

  protected requestRemoveFact(fact: Fact): void {
    if (fact.personIds.some((id) => id !== this.person()?.id)) this.deletingFact.set(fact);
    else this.removeFact(fact, true);
  }

  protected removeFact(fact: Fact, everywhere: boolean): void {
    const personIds = fact.personIds.filter((id) => id !== this.person()?.id);
    if (!everywhere && personIds.length) {
      if (!fact.name.trim()) {
        this.submitted.set(true);
        this.deletingFact.set(null);
        return;
      }
      this.detachedFacts.update((facts) => [...facts, {
        ...fact, name: fact.name.trim(), date: fact.date?.trim() || undefined,
        place: fact.place?.trim() || undefined, personIds,
      }]);
    } else {
      this.deletedFactIds.update((ids) => [...ids, fact.id]);
    }
    this.draftFacts.update((facts) => facts.filter((item) => item.id !== fact.id));
    this.deletingFact.set(null);
  }

  protected submit(): void {
    this.submitted.set(true);
    if (!this.lastName().trim() || !this.firstName().trim() || this.yearError() ||
        (this.person() && this.draftFacts().some((fact) => !fact.name.trim()))) return;
    const person: PersonData = {
      lastName: this.lastName().trim(),
      firstName: this.firstName().trim(),
      birthDate: this.birthDate() || undefined,
      deathDate: this.deathDate() || undefined,
      birthPlace: this.birthPlace().trim() || undefined,
      deathPlace: this.deathPlace().trim() || undefined,
      gender: this.gender(),
      deceased: this.deceased(),
    };
    if (this.person()) {
      this.editSaved.emit({
        person,
        facts: this.draftFacts().map((fact) => ({
          ...fact,
          name: fact.name.trim(),
          date: fact.date?.trim() || undefined,
          place: fact.place?.trim() || undefined,
        })),
        detachedFacts: this.detachedFacts(),
        deletedFactIds: this.deletedFactIds(),
      });
    } else {
      this.saved.emit(person);
    }
  }
}

import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Gender, Person, PersonData } from '../../models/person';

@Component({
  selector: 'app-person-dialog',
  imports: [FormsModule],
  templateUrl: './person-dialog.html',
  styleUrl: './person-dialog.scss',
})
export class PersonDialog {
  readonly title = input('Személy létrehozása');
  readonly person = input<Person | null>(null);
  readonly allowedGenders = input<Gender[]>(['male', 'female']);
  readonly saved = output<PersonData>();
  readonly cancelled = output<void>();

  protected readonly lastName = signal('');
  protected readonly firstName = signal('');
  protected readonly birthYear = signal('');
  protected readonly deathYear = signal('');
  protected readonly gender = signal<Gender>('male');
  protected readonly submitted = signal(false);

  protected readonly yearError = computed(() => {
    const birth = this.parseYear(this.birthYear());
    const death = this.parseYear(this.deathYear());
    if (birth === null || death === null) return 'Az évszám 1 és 9999 közötti egész szám legyen.';
    if (birth !== undefined && death !== undefined && death < birth) {
      return 'A halálozási év nem lehet korábbi a születési évnél.';
    }
    return '';
  });

  ngOnInit(): void {
    const p = this.person();
    if (p) {
      this.lastName.set(p.lastName);
      this.firstName.set(p.firstName);
      this.birthYear.set(p.birthYear?.toString() ?? '');
      this.deathYear.set(p.deathYear?.toString() ?? '');
      this.gender.set(p.gender);
    } else if (!this.allowedGenders().includes(this.gender())) {
      this.gender.set(this.allowedGenders()[0]);
    }
  }

  protected submit(): void {
    this.submitted.set(true);
    if (!this.lastName().trim() || !this.firstName().trim() || this.yearError()) return;
    this.saved.emit({
      lastName: this.lastName().trim(),
      firstName: this.firstName().trim(),
      birthYear: this.parseYear(this.birthYear()) ?? undefined,
      deathYear: this.parseYear(this.deathYear()) ?? undefined,
      gender: this.gender(),
    });
  }

  // undefined: üres, null: érvénytelen
  private parseYear(value: string): number | null | undefined {
    const v = value.trim();
    if (!v) return undefined;
    if (!/^\d{1,4}$/.test(v) || +v < 1) return null;
    return +v;
  }
}

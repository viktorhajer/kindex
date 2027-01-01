import { Component, computed, inject, output } from '@angular/core';
import { formatNoteDate, newestNoteFirst } from '../../models/person-note';
import { fullName } from '../../models/person';
import { PersonService } from '../../services/person.service';

@Component({
  selector: 'app-notes-dialog',
  templateUrl: './notes-dialog.html',
  styleUrl: './notes-dialog.scss',
})
export class NotesDialog {
  private readonly people = inject(PersonService);

  readonly selected = output<string>();
  readonly closed = output<void>();

  protected readonly formatNoteDate = formatNoteDate;
  protected readonly fullName = fullName;
  protected readonly entries = computed(() =>
    this.people.persons()
      .flatMap((person) => (person.notes ?? []).map((note) => ({ person, note })))
      .sort((a, b) => newestNoteFirst(a.note, b.note)),
  );
}

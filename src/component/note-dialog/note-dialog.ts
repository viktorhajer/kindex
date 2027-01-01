import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PersonNote } from '../../models/person-note';
import { PersonService } from '../../services/person.service';
import { ConfirmDialog } from '../confirm-dialog/confirm-dialog';

@Component({
  selector: 'app-note-dialog',
  imports: [FormsModule, ConfirmDialog],
  templateUrl: './note-dialog.html',
  styleUrl: './note-dialog.scss',
})
export class NoteDialog implements OnInit {
  private readonly people = inject(PersonService);

  readonly personId = input.required<string>();
  readonly note = input<PersonNote>();
  readonly closed = output<void>();

  protected readonly text = signal('');
  protected readonly error = signal('');
  protected readonly confirmingDelete = signal(false);

  ngOnInit(): void {
    this.text.set(this.note()?.text ?? '');
  }

  protected save(): void {
    const text = this.text().trim();
    if (!text) {
      this.error.set('Írj be egy jegyzetet.');
      return;
    }
    try {
      this.people.saveNote(this.personId(), text, this.note()?.id);
      this.closed.emit();
    } catch (error) {
      console.error('A jegyzet mentése nem sikerült.', error);
      this.error.set('A jegyzet mentése nem sikerült.');
    }
  }

  protected remove(note: PersonNote): void {
    this.confirmingDelete.set(false);
    try {
      this.people.removeNote(this.personId(), note.id);
      this.closed.emit();
    } catch (error) {
      console.error('A jegyzet törlése nem sikerült.', error);
      this.error.set('A jegyzet törlése nem sikerült.');
    }
  }
}

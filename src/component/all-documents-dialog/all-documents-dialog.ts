import { Component, computed, inject, input, output } from '@angular/core';
import { Document } from '../../models/document';
import { fullName } from '../../models/person';
import { DocumentService } from '../../services/document.service';
import { PersonService } from '../../services/person.service';

@Component({
  selector: 'app-all-documents-dialog',
  templateUrl: './all-documents-dialog.html',
  styleUrl: './all-documents-dialog.scss',
})
export class AllDocumentsDialog {
  protected readonly documentService = inject(DocumentService);
  private readonly personService = inject(PersonService);

  readonly query = input('');
  readonly queryChanged = output<string>();
  readonly documentOpened = output<Document>();
  readonly closed = output<void>();

  protected readonly documents = computed(() => {
    const query = this.query().trim().toLocaleLowerCase('hu');
    return this.documentService.documents().filter((document) =>
      document.name.toLocaleLowerCase('hu').includes(query),
    );
  });
  private readonly peopleById = computed(() =>
    new Map(this.personService.persons().map((person) => [person.id, fullName(person)])),
  );

  protected linkedPeople(document: Document): string {
    const people = this.peopleById();
    return document.personIds.map((id) => people.get(id)).filter((name): name is string => !!name).join(', ');
  }
}

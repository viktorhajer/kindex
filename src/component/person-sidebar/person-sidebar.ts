import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Person, fullName } from '../../models/person';
import { SourceImage } from '../../models/source-image';
import { Document } from '../../models/document';
import { Media } from '../../models/media';
import { dateSortKey, formatFullDate, isDefinitelyBefore } from '../../models/date';
import { DocumentService } from '../../services/document.service';
import { FactService } from '../../services/fact.service';
import { ImageService } from '../../services/image.service';
import { PersonService } from '../../services/person.service';
import { MediaService } from '../../services/media.service';
import { Avatar } from '../avatar/avatar';
import { SourceList } from '../source-list/source-list';
import { PersonDates } from '../person-dates/person-dates';

@Component({
  selector: 'app-person-sidebar',
  imports: [Avatar, SourceList, PersonDates],
  templateUrl: './person-sidebar.html',
  styleUrl: './person-sidebar.scss',
})
export class PersonSidebar {
  private readonly imageService = inject(ImageService);
  private readonly personService = inject(PersonService);
  private readonly documentService = inject(DocumentService);
  private readonly factService = inject(FactService);
  private readonly mediaService = inject(MediaService);

  readonly person = input.required<Person>();
  readonly closed = output<void>();
  readonly edit = output<void>();
  readonly favoriteToggled = output<void>();
  readonly remove = output<void>();
  readonly addChild = output<void>();
  readonly imageUploaded = output<File>();
  readonly imageOpened = output<SourceImage>();
  readonly documentCreated = output<void>();
  readonly documentOpened = output<Document>();
  readonly mediaUploaded = output<File>();
  readonly mediaOpened = output<Media>();

  protected readonly generation = computed(() => this.personService.generations().get(this.person().id));
  protected readonly images = computed(() => this.imageService.forPerson(this.person().id));
  protected readonly documents = computed(() => this.documentService.forPerson(this.person().id));
  protected readonly media = computed(() => this.mediaService.forPerson(this.person().id));
  protected readonly details = computed(() => {
    const person = this.person();
    const people = this.personService.persons();
    const children = people.filter((child) => child.fatherId === person.id || child.motherId === person.id);
    const partnerIds = new Set(children.map((child) =>
      child.fatherId === person.id ? child.motherId : child.fatherId,
    ).filter((id): id is string => !!id && id !== person.id));
    const partners = people.filter((candidate) => partnerIds.has(candidate.id));
    const entries = [
      { key: 'birth', name: 'Születés', date: person.birthDate, place: person.birthPlace, deceased: false },
      ...(person.deceased || person.deathDate || person.deathPlace ? [{
        key: 'death', name: 'Elhalálozás', date: person.deathDate, place: person.deathPlace,
        deceased: !!person.deceased && !person.deathDate && !person.deathPlace,
      }] : []),
      ...this.factService.forPerson(person.id).map((fact) => ({
        key: `fact:${fact.id}`, name: fact.name, date: fact.date, place: fact.place, deceased: false,
      })),
      ...children.filter((child) => child.birthDate?.trim()).map((child) => ({
        key: `child-birth:${child.id}`, name: 'Gyermek születése', date: child.birthDate,
        place: child.birthPlace, deceased: false,
      })),
      ...children.filter((child) => child.deathDate?.trim() &&
        (person.deathDate
          ? isDefinitelyBefore(child.deathDate, person.deathDate)
          : !person.deceased && !person.deathPlace)).map((child) => ({
        key: `child-death:${child.id}`, name: 'Gyermek halála', date: child.deathDate,
        place: child.deathPlace, deceased: false,
      })),
      ...partners.filter((partner) => partner.deathDate?.trim() &&
        (person.deathDate
          ? isDefinitelyBefore(partner.deathDate, person.deathDate)
          : !person.deceased && !person.deathPlace)).map((partner) => ({
        key: `partner-death:${partner.id}`, name: 'Házastárs halála', date: partner.deathDate,
        place: partner.deathPlace, deceased: false,
      })),
    ];
    return entries.sort((a, b) => dateSortKey(a.date) - dateSortKey(b.date));
  });
  private readonly sourceOverrides = signal<ReadonlyMap<string, boolean>>(new Map());
  private readonly documentOverrides = signal<ReadonlyMap<string, boolean>>(new Map());
  protected readonly sourcesOpen = computed(() =>
    this.sourceOverrides().get(this.person().id) ?? this.images().length <= 3,
  );
  protected readonly documentsOpen = computed(() =>
    this.documentOverrides().get(this.person().id) ?? this.documents().length <= 3,
  );

  protected setSectionOpen(section: 'sources' | 'documents', open: boolean): void {
    const overrides = section === 'sources' ? this.sourceOverrides : this.documentOverrides;
    const current = section === 'sources' ? this.sourcesOpen() : this.documentsOpen();
    if (open === current) return;
    overrides.update((values) => new Map(values).set(this.person().id, open));
  }
  protected readonly canAddChild = computed(() =>
    this.personService.rootId() === this.person().id &&
    !this.personService.persons().some((p) => p.fatherId === this.person().id || p.motherId === this.person().id),
  );
  protected readonly fullName = fullName;
  protected readonly formatFullDate = formatFullDate;
  protected onFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.imageUploaded.emit(file);
    input.value = '';
  }

  protected onMediaChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.mediaUploaded.emit(file);
    input.value = '';
  }
}

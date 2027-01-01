import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Person, dateYear, fullName } from '../../models/person';
import { SourceImage } from '../../models/source-image';
import { Document } from '../../models/document';
import { Media, formatMediaSize, mediaTypeLabel } from '../../models/media';
import { PersonNote, formatNoteDate, newestNoteFirst } from '../../models/person-note';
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
  readonly addChild = output<void>();
  readonly imageUploaded = output<File>();
  readonly imageOpened = output<SourceImage>();
  readonly documentCreated = output<void>();
  readonly documentOpened = output<Document>();
  readonly mediaUploaded = output<File>();
  readonly mediaOpened = output<Media>();
  readonly noteCreated = output<void>();
  readonly noteOpened = output<PersonNote>();

  protected readonly generation = computed(() => this.personService.generations().get(this.person().id));
  protected readonly images = computed(() => this.imageService.forPerson(this.person().id));
  protected readonly documents = computed(() => this.documentService.forPerson(this.person().id));
  protected readonly media = computed(() => this.mediaService.forPerson(this.person().id));
  protected readonly notes = computed(() => [...(this.person().notes ?? [])].sort(newestNoteFirst));
  protected readonly formatNoteDate = formatNoteDate;
  protected readonly details = computed(() => {
    const person = this.person();
    const people = this.personService.persons();
    const children = people.filter((child) => child.fatherId === person.id || child.motherId === person.id);
    const partnerIds = new Set(children.map((child) =>
      child.fatherId === person.id ? child.motherId : child.fatherId,
    ).filter((id): id is string => !!id && id !== person.id));
    const partners = people.filter((candidate) => partnerIds.has(candidate.id));
    // A szülővel megosztott házasság is a gyermek házasságaként jelenik meg nála.
    // A gyermek születése előtti tény a szülők saját házassága, ezért az nem számít ide.
    const childMarriages = new Map(children.flatMap((child) => this.factService.forPerson(child.id)
      .filter((fact) => fact.type === 'marriage' &&
        !(child.birthDate && fact.date && isDefinitelyBefore(fact.date, child.birthDate)) &&
        (fact.personIds.includes(person.id) ||
          !(person.deathDate && fact.date && isDefinitelyBefore(person.deathDate, fact.date))))
      .map((fact) => [fact.id, fact] as const)));
    const entries = [
      ...(person.birthDate?.trim() ? [{
        key: 'birth', name: 'Születés', date: person.birthDate, place: person.birthPlace, deceased: false,
      }] : []),
      ...(person.deceased || person.deathDate || person.deathPlace ? [{
        key: 'death', name: 'Elhalálozás', date: person.deathDate, place: person.deathPlace,
        deceased: !!person.deceased && !person.deathDate && !person.deathPlace,
      }] : []),
      ...this.factService.forPerson(person.id).filter((fact) => !childMarriages.has(fact.id)).map((fact) => ({
        key: `fact:${fact.id}`, name: fact.name, date: fact.date, place: fact.place, deceased: false,
      })),
      ...children.filter((child) => child.birthDate?.trim()).map((child) => ({
        key: `child-birth:${child.id}`, name: 'Gyermek születése', date: child.birthDate,
        place: child.birthPlace, deceased: false,
      })),
      ...[...childMarriages.values()].map((fact) => ({
        key: `child-marriage:${fact.id}`, name: 'Gyermek házassága', date: fact.date,
        place: fact.place, deceased: false,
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
  protected readonly formatMediaSize = formatMediaSize;
  protected readonly mediaTypeLabel = mediaTypeLabel;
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

  protected searchFamilySearch(): void {
    const person = this.person();
    const marriage = this.factService.forPerson(person.id).find((fact) => fact.type === 'marriage');
    const dateRange = (value?: string) => {
      const year = dateYear(value?.trim());
      return year
        ? { from: String(Number(year) - 2), to: String(Number(year) + 2) }
        : { from: '', to: '' };
    };
    const birthRange = dateRange(person.birthDate);
    const deathRange = dateRange(person.deathDate);
    const marriageRange = dateRange(marriage?.date);
    const params = new URLSearchParams();
    params.set('q.givenName', person.firstName.trim());
    params.set('q.surname', person.lastName.trim());
    params.set('q.birthLikePlace', person.birthPlace?.trim() ?? '');
    params.set('q.birthLikeDate.from', birthRange.from);
    params.set('q.birthLikeDate.to', birthRange.to);
    params.set('q.deathLikePlace', person.deathPlace?.trim() ?? '');
    params.set('q.deathLikeDate.from', deathRange.from);
    params.set('q.deathLikeDate.to', deathRange.to);
    params.set('q.marriageLikePlace', marriage?.place?.trim() ?? '');
    params.set('q.marriageLikeDate.from', marriageRange.from);
    params.set('q.marriageLikeDate.to', marriageRange.to);
    window.open(
      `https://www.familysearch.org/hu/search/record/results?${params.toString()}`,
      '_blank',
      'noopener,noreferrer',
    );
  }
}

import { Component, computed, inject, input, output } from '@angular/core';
import { formatMediaSize, Media, MediaType, mediaTypeLabel } from '../../models/media';
import { fullName } from '../../models/person';
import { MediaService } from '../../services/media.service';
import { PersonService } from '../../services/person.service';

@Component({
  selector: 'app-all-media-dialog',
  templateUrl: './all-media-dialog.html',
  styleUrls: ['../all-sources-dialog/all-sources-dialog.scss', '../source-list/source-list.scss'],
})
export class AllMediaDialog {
  protected readonly mediaService = inject(MediaService);
  private readonly personService = inject(PersonService);

  readonly query = input('');
  readonly type = input('');
  readonly queryChanged = output<string>();
  readonly typeChanged = output<string>();
  readonly mediaOpened = output<Media>();
  readonly closed = output<void>();

  protected readonly types: { value: MediaType; label: string }[] = (['image', 'audio', 'video'] as const)
    .map((value) => ({ value, label: mediaTypeLabel(value) }));
  protected readonly mediaTypeLabel = mediaTypeLabel;
  protected readonly formatMediaSize = formatMediaSize;
  protected readonly filteredMedia = computed(() => {
    const query = this.query().trim().toLocaleLowerCase('hu');
    const type = this.type();
    return this.mediaService.media().filter((item) =>
      (!type || item.type === type) &&
      (item.name.toLocaleLowerCase('hu').includes(query) || item.fileName.toLocaleLowerCase('hu').includes(query)),
    );
  });
  private readonly peopleById = computed(() =>
    new Map(this.personService.persons().map((person) => [person.id, fullName(person)])),
  );

  protected linkedPeople(item: Media): string {
    const people = this.peopleById();
    return item.personIds.map((id) => people.get(id)).filter((name): name is string => !!name).join(', ');
  }
}

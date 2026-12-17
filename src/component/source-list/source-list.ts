import { Component, input, output } from '@angular/core';
import { SourceImage, imageTypeLabel } from '../../models/source-image';

@Component({
  selector: 'app-source-list',
  templateUrl: './source-list.html',
  styleUrl: './source-list.scss',
})
export class SourceList {
  readonly images = input.required<SourceImage[]>();
  readonly imageOpened = output<SourceImage>();
  protected readonly imageTypeLabel = imageTypeLabel;
}

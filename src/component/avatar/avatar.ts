import { Component, input } from '@angular/core';
import { Gender } from '../../models/person';

@Component({
  selector: 'svg[app-avatar]',
  templateUrl: './avatar.html',
  styleUrl: './avatar.scss',
  host: { viewBox: '0 0 100 100' },
})
export class Avatar {
  readonly gender = input.required<Gender>();
}

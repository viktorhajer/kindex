import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-confirm-dialog',
  templateUrl: './confirm-dialog.html',
  styleUrl: './confirm-dialog.scss',
})
export class ConfirmDialog {
  readonly title = input('Megerősítés');
  readonly message = input.required<string>();
  readonly confirmLabel = input('Törlés');
  readonly showCancel = input(true);
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();
}

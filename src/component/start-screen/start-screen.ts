import { Component, output } from '@angular/core';
import { Logo } from '../logo/logo';

@Component({
  selector: 'app-start-screen',
  imports: [Logo],
  templateUrl: './start-screen.html',
  styleUrl: './start-screen.scss',
})
export class StartScreen {
  readonly create = output<void>();
  readonly importFile = output<File>();

  protected onFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.importFile.emit(file);
    input.value = '';
  }
}

import { Component, computed, inject, output, signal } from '@angular/core';
import { ConfirmDialog } from '../confirm-dialog/confirm-dialog';
import { FamilyBranch } from '../../models/family-branch';
import { fullName } from '../../models/person';
import { BranchService } from '../../services/branch.service';
import { PersonService } from '../../services/person.service';

const nameCollator = new Intl.Collator('hu');

@Component({
  selector: 'app-branch-list-dialog',
  imports: [ConfirmDialog],
  templateUrl: './branch-list-dialog.html',
  styleUrl: './branch-list-dialog.scss',
})
export class BranchListDialog {
  private readonly branchService = inject(BranchService);
  protected readonly personService = inject(PersonService);

  readonly edited = output<FamilyBranch>();
  readonly closed = output<void>();

  protected readonly pendingDelete = signal<FamilyBranch | null>(null);
  protected readonly deleteError = signal('');

  // A diagramon elöl (az alapszemélyhez közelebb) lévő kiinduló személy kerül előre
  protected readonly branches = computed(() => {
    const generations = this.personService.generations();
    const generation = (branch: FamilyBranch) => generations.get(branch.personId) ?? Number.MAX_SAFE_INTEGER;
    return [...this.branchService.branches()].sort((a, b) =>
      generation(a) - generation(b) || nameCollator.compare(a.name, b.name));
  });

  protected details(branch: FamilyBranch): string {
    const person = this.personService.get(branch.personId);
    const generations = branch.generations ? `${branch.generations} felmenő generáció` : 'összes felmenő';
    return `${person ? fullName(person) : ''} · ${generations}`;
  }

  protected remove(branch: FamilyBranch): void {
    this.pendingDelete.set(null);
    this.deleteError.set('');
    try {
      this.branchService.remove(branch.id);
    } catch (error) {
      console.error('A családfa-részlet törlése nem sikerült.', error);
      this.deleteError.set('A törlés nem sikerült. Ellenőrizd a tárhelyet.');
    }
  }

  protected show(branch: FamilyBranch | null): void {
    this.personService.showBranch(branch);
    this.closed.emit();
  }
}

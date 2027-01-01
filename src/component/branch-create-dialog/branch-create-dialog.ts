import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FamilyBranch } from '../../models/family-branch';
import { fullName } from '../../models/person';
import { BranchService } from '../../services/branch.service';
import { PersonService } from '../../services/person.service';

@Component({
  selector: 'app-branch-create-dialog',
  imports: [FormsModule],
  templateUrl: './branch-create-dialog.html',
  styleUrl: './branch-create-dialog.scss',
})
export class BranchCreateDialog implements OnInit {
  private readonly branchService = inject(BranchService);
  private readonly personService = inject(PersonService);

  readonly personId = input.required<string>();
  readonly branch = input<FamilyBranch>();
  readonly closed = output<void>();

  protected readonly generationOptions = [1, 2, 3, 4, 5];
  protected readonly name = signal('');
  protected readonly description = signal('');
  protected readonly generations = signal<number | null>(null);
  protected readonly submitted = signal(false);
  protected readonly saveError = signal('');
  protected readonly personName = computed(() => {
    const person = this.personService.get(this.personId());
    return person ? fullName(person) : '';
  });

  ngOnInit(): void {
    const branch = this.branch();
    if (!branch) return;
    this.name.set(branch.name);
    this.description.set(branch.description ?? '');
    this.generations.set(branch.generations ?? null);
    // Importált adatban 5-nél nagyobb érték is lehet, ezt szerkesztéskor megtartjuk
    if (branch.generations && !this.generationOptions.includes(branch.generations)) {
      this.generationOptions.push(branch.generations);
    }
  }

  protected save(): void {
    this.submitted.set(true);
    if (!this.name().trim()) return;
    try {
      const data = {
        name: this.name().trim(),
        description: this.description().trim() || undefined,
        personId: this.personId(),
        generations: this.generations() ?? undefined,
      };
      const branch = this.branch();
      if (branch) this.branchService.update({ ...data, id: branch.id });
      else this.branchService.add(data);
    } catch (error) {
      console.error('A családfa-részlet mentése nem sikerült.', error);
      this.saveError.set('A mentés nem sikerült. Ellenőrizd a tárhelyet.');
      return;
    }
    this.closed.emit();
  }
}

export interface FamilyBranch {
  id: string;
  name: string;
  description?: string;
  personId: string;
  // Felmenő generációk száma; ha hiányzik, minden ismert felmenő látszik
  generations?: number;
}

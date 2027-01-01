export const FACT_TYPES = [
  { value: 'baptism', label: 'Keresztelő' },
  { value: 'marriage', label: 'Házasságkötés' },
  { value: 'divorce', label: 'Válás' },
  { value: 'child-birth', label: 'Gyermek születése' },
  { value: 'child-death', label: 'Gyermek halála' },
  { value: 'burial', label: 'Temetés' },
  { value: 'other', label: 'Egyéb' },
] as const;

export type FactType = (typeof FACT_TYPES)[number]['value'];

export interface Fact {
  id: string;
  type?: FactType;
  name: string;
  date?: string;
  place?: string;
  personIds: string[];
  sourceIds?: string[];
}

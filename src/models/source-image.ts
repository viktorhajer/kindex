export type ImageType =
  | 'birth-record'
  | 'baptism-record'
  | 'marriage-record'
  | 'death-record'
  | 'photo'
  | 'other-church-record'
  | 'other-document';

export const IMAGE_TYPES: { value: ImageType; label: string }[] = [
  { value: 'birth-record', label: 'Születési anyakönyvi bejegyzés' },
  { value: 'baptism-record', label: 'Keresztelési anyakönyvi bejegyzés' },
  { value: 'marriage-record', label: 'Házassági anyakönyvi bejegyzés' },
  { value: 'death-record', label: 'Halotti anyakönyvi bejegyzés' },
  { value: 'photo', label: 'Fénykép' },
  { value: 'other-church-record', label: 'Egyéb egyházi bejegyzés' },
  { value: 'other-document', label: 'Egyéb dokumentum' },
];

export function imageTypeLabel(type: ImageType): string {
  return IMAGE_TYPES.find((t) => t.value === type)?.label ?? type;
}

// Értékek a kép méretéhez viszonyítva (0-1)
export interface ImageMark {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  personId?: string;
}

export interface SourceImage {
  id: string;
  fileName: string;
  type: ImageType;
  url?: string;
  location?: string;
  date?: string;
  note: string;
  marks: ImageMark[];
  personIds: string[];
}

export type SourceImageData = Omit<SourceImage, 'id'>;

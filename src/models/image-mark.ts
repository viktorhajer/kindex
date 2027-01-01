// Értékek a kép méretéhez viszonyítva (0-1)
export interface ImageMark {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  personId?: string;
}

export function retainLinkedMarkPeople(marks: ImageMark[], personIds: readonly string[]): ImageMark[] {
  const linked = new Set(personIds);
  return marks.map((mark) => mark.personId && !linked.has(mark.personId)
    ? { ...mark, personId: undefined }
    : mark);
}

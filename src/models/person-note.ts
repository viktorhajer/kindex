export interface PersonNote {
  id: string;
  text: string;
  createdAt: string;
}

export function newestNoteFirst(a: PersonNote, b: PersonNote): number {
  return Date.parse(b.createdAt) - Date.parse(a.createdAt);
}

const noteDateFormat = new Intl.DateTimeFormat('hu-HU', { dateStyle: 'medium', timeStyle: 'short' });

export function formatNoteDate(createdAt: string): string {
  return noteDateFormat.format(new Date(createdAt));
}

export interface Document {
  id: string;
  name: string;
  description: string;
  content: string;
  personIds: string[];
}

export type DocumentData = Omit<Document, 'id'>;

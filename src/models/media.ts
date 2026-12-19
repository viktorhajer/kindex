export type MediaType = 'image' | 'audio' | 'video';

export interface MediaData {
  name: string;
  fileName: string;
  type: MediaType;
  size: number;
  description: string;
  note: string;
  personIds: string[];
}

export interface Media extends MediaData {
  id: string;
  file: Blob;
}

const MEDIA_FORMATS: Record<string, { type: MediaType; mime: string }> = {
  jpg: { type: 'image', mime: 'image/jpeg' },
  png: { type: 'image', mime: 'image/png' },
  webp: { type: 'image', mime: 'image/webp' },
  ogg: { type: 'audio', mime: 'audio/ogg' },
  wav: { type: 'audio', mime: 'audio/wav' },
  mp3: { type: 'audio', mime: 'audio/mpeg' },
  mp4: { type: 'video', mime: 'video/mp4' },
  m4v: { type: 'video', mime: 'video/mp4' },
  webm: { type: 'video', mime: 'video/webm' },
};

export function mediaFormatForFile(fileName: string): { type: MediaType; mime: string } | null {
  const dot = fileName.lastIndexOf('.');
  return dot >= 0 ? MEDIA_FORMATS[fileName.slice(dot + 1).toLowerCase()] ?? null : null;
}

export function mediaTypeForFile(fileName: string): MediaType | null {
  return mediaFormatForFile(fileName)?.type ?? null;
}

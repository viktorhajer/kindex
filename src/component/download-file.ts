export function downloadFile(file: Blob, fileName: string): void {
  // A forrás fájlneve szerkeszthető, ezért hiányozhat belőle a kiterjesztés
  const missingExtension =
    (file.type === 'image/jpeg' && !/\.jpe?g$/i.test(fileName) && '.jpg') ||
    (file.type === 'image/png' && !/\.png$/i.test(fileName) && '.png') || '';
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName + missingExtension;
  link.click();
  URL.revokeObjectURL(url);
}

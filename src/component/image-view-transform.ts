export interface ImageViewTransform {
  x: number;
  y: number;
  scale: number;
}

export const MIN_IMAGE_SCALE = 0.05;
export const MAX_IMAGE_SCALE = 20;

export function fitImage(box: { width: number; height: number }, image: { width: number; height: number }): ImageViewTransform {
  const scale = Math.min(box.width / image.width, box.height / image.height, 1) * 0.95;
  return {
    x: (box.width - image.width * scale) / 2,
    y: (box.height - image.height * scale) / 2,
    scale,
  };
}

export function zoomImage(view: ImageViewTransform, point: { x: number; y: number }, delta: number): ImageViewTransform {
  const scale = Math.min(MAX_IMAGE_SCALE, Math.max(MIN_IMAGE_SCALE, view.scale * Math.exp(-delta * 0.0015)));
  return {
    x: point.x - ((point.x - view.x) * scale) / view.scale,
    y: point.y - ((point.y - view.y) * scale) / view.scale,
    scale,
  };
}

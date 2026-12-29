import { toCanvas } from 'html-to-image';
import { ExportError } from './exporter';
import type { ExportImageResult } from './exporter';

const MAX_EXPORT_WIDTH = 1080;
const MAX_CANVAS_DIMENSION = 8192;
const MAX_CANVAS_AREA = 14_000_000;

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

function waitForImages(root: HTMLElement): Promise<void> {
  const images = Array.from(root.querySelectorAll('img'));
  return Promise.all(
    images.map(
      (image) =>
        new Promise<void>((resolve) => {
          if (image.complete) {
            resolve();
            return;
          }
          const finish = () => resolve();
          image.addEventListener('load', finish, { once: true });
          image.addEventListener('error', finish, { once: true });
        }),
    ),
  ).then(() => undefined);
}

export async function exportAlbumPreview(node: HTMLElement): Promise<ExportImageResult> {
  if (!node || node.offsetWidth <= 0 || node.offsetHeight <= 0) {
    throw new ExportError('纪念册预览还没有准备好，请稍后再试一次。');
  }

  if (document.fonts?.ready) await document.fonts.ready;
  await waitForImages(node);
  await nextFrame();

  const width = node.offsetWidth;
  const height = node.offsetHeight;
  const scale = Math.min(
    MAX_EXPORT_WIDTH / width,
    MAX_CANVAS_DIMENSION / height,
    Math.sqrt(MAX_CANVAS_AREA / (width * height)),
  );

  let canvas: HTMLCanvasElement;
  try {
    canvas = await toCanvas(node, {
      pixelRatio: scale,
      skipAutoScale: true,
      skipFonts: true,
      backgroundColor: getComputedStyle(node).backgroundColor || '#fbf8f1',
      cacheBust: false,
      timeout: 120000,
    });
  } catch {
    throw new ExportError('纪念册长图生成失败了，请稍后再试一次。');
  }

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', 0.94);
  });
  if (!blob) {
    throw new ExportError('纪念册长图生成失败了，请重试一次。');
  }

  return {
    blob,
    width: canvas.width,
    height: canvas.height,
  };
}

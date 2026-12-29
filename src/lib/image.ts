import { LIMITS, PHOTO_JPEG_QUALITY, PHOTO_MAX_EDGE } from '../data/options';

export interface ProcessedImage {
  blob: Blob;
  width: number;
  height: number;
}

export class ImageProcessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageProcessError';
  }
}

const IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/avif',
  'image/heic',
  'image/heif',
]);

const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;

export function isHeicFile(file: File): boolean {
  const type = (file.type || '').toLowerCase();
  return type === 'image/heic' || type === 'image/heif' || /\.(heic|heif)$/i.test(file.name);
}

export function validateImageFile(file: File): string | null {
  const type = (file.type || '').toLowerCase();
  if (!IMAGE_MIME_TYPES.has(type) && !IMAGE_EXTENSIONS.test(file.name)) {
    return `「${file.name}」不是支持的图片格式，请选择 JPG、PNG、WebP、HEIC 等常见格式。`;
  }
  if (file.size > LIMITS.maxFileBytes) {
    return `「${file.name}」太大了（超过 25MB），请压缩后再上传。`;
  }
  return null;
}

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

function decodeWithElement(blob: Blob): Promise<DecodedImage> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        URL.revokeObjectURL(url);
        reject(new Error('empty image'));
        return;
      }
      resolve({
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        cleanup: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image decode failed'));
    };
    img.src = url;
  });
}

async function decodeImageBlob(blob: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob, {
        imageOrientation: 'from-image',
      } as ImageBitmapOptions);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close?.(),
      };
    } catch {
      // Fall through to an <img> element; Safari may decode formats createImageBitmap rejects.
    }
  }
  return decodeWithElement(blob);
}

async function convertHeicToJpeg(file: File): Promise<Blob> {
  try {
    const mod = (await import('heic2any')) as unknown as {
      default?: unknown;
    };
    const maybeNested = mod as { default?: { default?: unknown } };
    const convert =
      (maybeNested.default as { default?: unknown } | undefined)?.default ??
      maybeNested.default ??
      mod;
    if (typeof convert !== 'function') throw new Error('heic2any missing');
    const result = await (convert as (options: {
      blob: Blob;
      toType: string;
      quality: number;
    }) => Promise<Blob | Blob[]>)({
      blob: file,
      toType: 'image/jpeg',
      quality: 0.92,
    });
    const blob = Array.isArray(result) ? result[0] : result;
    if (!(blob instanceof Blob)) throw new Error('heic2any returned no blob');
    return blob;
  } catch {
    throw new ImageProcessError('这张 HEIC 照片暂时无法读取，请先在相册中导出为 JPG 再上传。');
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new ImageProcessError('照片压缩失败，请换一张图片试试。'));
      },
      'image/jpeg',
      quality,
    );
  });
}

/**
 * All photo processing happens in the browser: decode → optionally convert HEIC →
 * scale to a sane edge length → re-encode as JPEG. The original file never leaves the device.
 */
export async function processImageFile(file: File): Promise<ProcessedImage> {
  const validation = validateImageFile(file);
  if (validation) throw new ImageProcessError(validation);

  let decoded: DecodedImage;
  try {
    decoded = await decodeImageBlob(file);
  } catch {
    if (isHeicFile(file)) {
      const converted = await convertHeicToJpeg(file);
      try {
        decoded = await decodeImageBlob(converted);
      } catch {
        throw new ImageProcessError('这张 HEIC 照片暂时无法读取，请先在相册中导出为 JPG 再上传。');
      }
    } else {
      throw new ImageProcessError('这张图片无法读取，请换一张 JPG、PNG 或 WebP 图片试试。');
    }
  }

  const scale = Math.min(1, PHOTO_MAX_EDGE / Math.max(decoded.width, decoded.height));
  const width = Math.max(1, Math.round(decoded.width * scale));
  const height = Math.max(1, Math.round(decoded.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    decoded.cleanup();
    throw new ImageProcessError('当前浏览器无法处理图片，请换一个浏览器试试。');
  }
  ctx.fillStyle = '#fffdf8';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  try {
    ctx.drawImage(decoded.source, 0, 0, width, height);
  } catch {
    decoded.cleanup();
    throw new ImageProcessError('这张图片处理失败，请换一张试试。');
  }
  decoded.cleanup();

  let quality = PHOTO_JPEG_QUALITY;
  let blob = await canvasToBlob(canvas, quality);
  while (blob.size > 1_600_000 && quality > 0.7) {
    quality -= 0.06;
    blob = await canvasToBlob(canvas, quality);
  }

  return { blob, width, height };
}

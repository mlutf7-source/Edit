import cvReadyPromise from '@techstark/opencv-js';
import type { Point } from './types';

export interface RasterLineExtraction {
  sourceWidth: number;
  sourceHeight: number;
  paths: Point[][];
}

export interface RasterLineExtractionOptions {
  suppressHatches?: boolean;
}

const MAX_SIDE = 1500; 

export async function extractRasterLinePaths(
  url: string,
  options: RasterLineExtractionOptions = {}
): Promise<RasterLineExtraction> {
  
  // ✅ 1. انتظار تحميل OpenCV بالكامل
  const cv: any = await cvReadyPromise;

  // 2. تحميل الصورة
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('تعذر قراءة الصورة لاستخراج خطوطها.'));
    image.src = url;
  });

  const sourceWidth = image.naturalWidth;
  const sourceHeight = image.naturalHeight;
  
  const scale = Math.min(1, MAX_SIDE / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('تعذر تجهيز الصورة للتحليل.');
  
  ctx.drawImage(image, 0, 0, width, height);

  // ✅ 3. استخدام matFromImageData بدلاً من imread
  const imgData = ctx.getImageData(0, 0, width, height);
  const src = cv.matFromImageData(imgData);
  
  const gray = new cv.Mat();
  const edges = new cv.Mat();
  const lines = new cv.Mat();

  try {
    // تحويل إلى تدرج رمادي
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY, 0);
    
    // تحسين التباين (Adaptive Threshold)
    const thresh = new cv.Mat();
    cv.adaptiveThreshold(gray, thresh, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY_INV, 11, 2);
    
    // استخراج الحواف (Canny Edge Detection)
    cv.Canny(thresh, edges, 50, 150, 3, false);

    // إغلاق الفجوات
    const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));
    cv.dilate(edges, edges, kernel);

    // 4. استخراج الخطوط المستقيمة
    cv.HoughLinesP(edges, lines, 1, Math.PI / 180, 50, Math.max(30, width * 0.03), 15);

    thresh.delete();
    kernel.delete();
  } catch (error) {
    src.delete(); gray.delete(); edges.delete(); lines.delete();
    throw error;
  }

  // 5. تحويل النتائج
  const output: Point[][] = [];
  const sourceScaleX = sourceWidth / width;
  const sourceScaleY = sourceHeight / height;

  for (let i = 0; i < lines.rows; ++i) {
    const x1 = lines.data32S[i * 4];
    const y1 = lines.data32S[i * 4 + 1];
    const x2 = lines.data32S[i * 4 + 2];
    const y2 = lines.data32S[i * 4 + 3];

    output.push([
      { x: x1 * sourceScaleX, y: y1 * sourceScaleY },
      { x: x2 * sourceScaleX, y: y2 * sourceScaleY }
    ]);
  }

  // تنظيف الذاكرة
  src.delete(); gray.delete(); edges.delete(); lines.delete();

  return { sourceWidth, sourceHeight, paths: output };
}

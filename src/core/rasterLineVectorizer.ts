import type { Point } from './types';

/**
 * وضع معاينة StackBlitz المؤقت:
 * هذا الملف يعطّل استخراج حدود الصور فقط، ولا يستورد OpenCV،
 * لتجنب خطأ WebAssembly الذي يمنع تشغيل المعاينة.
 *
 * احتفظ بالملف الأصلي في مكان آمن، واستعده بعد الانتهاء من اختبار
 * بقية ميزات التطبيق.
 */

export type RasterExtractionRegion = any;

export interface RasterLineExtractionOptions {
  suppressHatches?: boolean;
  region?: RasterExtractionRegion;
  maxSide?: number;
  minAreaRatio?: number;
  approximationTolerance?: number;
  maxVertices?: number;
  [key: string]: unknown;
}

export interface RasterLineExtraction {
  sourceWidth: number;
  sourceHeight: number;
  paths: Point[][];
}

/**
 * لا ينفذ أي معالجة OpenCV في نسخة المعاينة.
 * يعيد أبعاد الصورة مع قائمة مسارات فارغة حتى تبقى بقية أجزاء
 * التطبيق قادرة على تحميل الصورة والعمل دون تشغيل WebAssembly.
 */
export async function extractRasterLinePaths(
  url: string,
  _options: RasterLineExtractionOptions = {},
): Promise<RasterLineExtraction> {
  const dimensions = await new Promise<{ width: number; height: number }>((resolve) => {
    const image = new Image();

    image.onload = () => {
      resolve({
        width: image.naturalWidth || image.width || 0,
        height: image.naturalHeight || image.height || 0,
      });
    };

    image.onerror = () => resolve({ width: 0, height: 0 });
    image.src = url;
  });

  return {
    sourceWidth: dimensions.width,
    sourceHeight: dimensions.height,
    paths: [],
  };
}

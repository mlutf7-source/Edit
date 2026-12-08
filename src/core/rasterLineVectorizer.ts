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

// 1. تحويل الصورة إلى مصفوفة نقاط (Black Pixels)
function buildMask(data: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const mask = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
    const r = data[p], g = data[p + 1], b = data[p + 2];
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    // نلتقط الخطوط الداكنة والزرقاء (المسح الضوئي)
    mask[i] = luma < 130 ? 1 : 0; 
  }
  return mask;
}

// 2. خوارزمية RANSAC لاستخراج الخطوط الرياضية
function ransacLines(points: Point[], threshold: number, minInliers: number): Point[][] {
  const lines: Point[][] = [];
  let remaining = [...points];

  // حماية من الحلقات اللانهائية
  let iterations = 0;
  const maxIterations = 2000;

  while (remaining.length > minInliers && iterations++ < maxIterations) {
    // اختيار نقطتين عشوائياً
    const i1 = Math.floor(Math.random() * remaining.length);
    let i2 = Math.floor(Math.random() * remaining.length);
    while (i2 === i1) i2 = Math.floor(Math.random() * remaining.length);

    const p1 = remaining[i1];
    const p2 = remaining[i2];

    // إذا كانت المسافة بين النقطتين صغيرة، نتجاهلهما
    if (Math.hypot(p2.x - p1.x, p2.y - p1.y) < minInliers * 0.5) continue;

    // معادلة الخط: ax + by + c = 0
    const a = p2.y - p1.y;
    const b = p1.x - p2.x;
    const c = -(a * p1.x + b * p1.y);
    const len = Math.hypot(a, b);

    const inliers: Point[] = [];
    const outliers: Point[] = [];

    // تصنيف النقاط (هل تقع على الخط أم لا؟)
    for (const p of remaining) {
      const dist = Math.abs(a * p.x + b * p.y + c) / len;
      if (dist <= threshold) {
        inliers.push(p);
      } else {
        outliers.push(p);
      }
    }

    // إذا كان الخط يحتوي على نقاط كافية (يعني هذا أنه جدار حقيقي وليس تهشير)
    if (inliers.length >= minInliers) {
      // إيجاد أطول مسافة بين النقاط (بداية ونهاية الخط)
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const dirLen = Math.hypot(dx, dy);
      const ux = dx / dirLen;
      const uy = dy / dirLen;

      let minT = Infinity, maxT = -Infinity;
      for (const p of inliers) {
        const t = (p.x - p1.x) * ux + (p.y - p1.y) * uy;
        if (t < minT) minT = t;
        if (t > maxT) maxT = t;
      }

      // إنشاء خط مستقيم 100%
      lines.push([
        { x: p1.x + ux * minT, y: p1.y + uy * minT },
        { x: p1.x + ux * maxT, y: p1.y + uy * maxT }
      ]);
      
      // إزالة النقاط التي تم استخدامها
      remaining = outliers;
    } else {
      // إذا لم يجد خطاً، نكسر الحلقة لتجنب البطء
      break;
    }
  }

  return lines;
}

// 3. دمج الخطوط المقطوعة (مثل التي يقطعها النص)
function mergeLines(lines: Point[][], maxDimension: number): Point[][] {
  if (lines.length < 2) return lines;
  
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < lines.length; i++) {
      for (let j = i + 1; j < lines.length; j++) {
        const l1 = lines[i];
        const l2 = lines[j];
        
        const dx1 = l1[1].x - l1[0].x;
        const dy1 = l1[1].y - l1[0].y;
        const ang1 = Math.atan2(dy1, dx1);
        
        const dx2 = l2[1].x - l2[0].x;
        const dy2 = l2[1].y - l2[0].y;
        const ang2 = Math.atan2(dy2, dx2);

        let angleDiff = Math.abs(ang1 - ang2);
        if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;
        
        // إذا كانا على نفس الزاوية تقريباً (فرق أقل من 3 درجات)
        if (Math.min(angleDiff, Math.PI - angleDiff) < 0.05) {
          const dist = (p1: Point, p2: Point) => Math.hypot(p2.x - p1.x, p2.y - p1.y);
          
          // إيجاد أقرب نقطتين بين الخطين
          const d1 = dist(l1[1], l2[0]); // نهاية الأول مع بداية الثاني
          const d2 = dist(l1[1], l2[1]); // نهاية الأول مع نهاية الثاني
          const d3 = dist(l1[0], l2[0]); // بداية الأول مع بداية الثاني
          const d4 = dist(l1[0], l2[1]); // بداية الأول مع نهاية الثاني
          
          const minDist = Math.min(d1, d2, d3, d4);
          
          // إذا كانت المسافة بينهما صغيرة (أقل من 10% من حجم الصورة)
          if (minDist < maxDimension * 0.1) {
            const newLine = [...l1, ...l2];
            // ترتيب النقاط حسب المحور الأكبر لتشكيل خط واحد
            newLine.sort((a, b) => Math.abs(dx1) > Math.abs(dy1) ? a.x - b.x : a.y - b.y);
            
            lines[i] = [newLine[0], newLine[newLine.length - 1]];
            lines.splice(j, 1);
            merged = true;
            break;
          }
        }
      }
      if (merged) break;
    }
  }
  return lines;
}

export async function extractRasterLinePaths(url: string, options: RasterLineExtractionOptions = {}): Promise<RasterLineExtraction> {
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('تعذر قراءة الصورة لاستخراج خطوطها.'));
    image.src = url;
  });

  const sourceWidth = image.naturalWidth;
  const sourceHeight = image.naturalHeight;
  if (!sourceWidth || !sourceHeight) throw new Error('أبعاد الصورة غير صالحة.');

  const scale = Math.min(1, MAX_SIDE / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('تعذر تجهيز الصورة للتحليل.');
  
  context.drawImage(image, 0, 0, width, height);
  const data = context.getImageData(0, 0, width, height).data;
  const mask = buildMask(data, width, height);

  // تحويل الماسك إلى قائمة نقاط (Pixels) في الإحداثيات الأصلية للصورة
  const points: Point[] = [];
  const sourceScaleX = sourceWidth / width;
  const sourceScaleY = sourceHeight / height;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]) {
        points.push({ x: x * sourceScaleX, y: y * sourceScaleY });
      }
    }
  }

  // إعدادات RANSAC:
  // 1. tolerance: المسافة المسموحة للبكسل ليعتبر على الخط (1.5 بكسل)
  // 2. minInliers: الحد الأدنى لطول الخط ليُعتبر جداراً (3% من عرض الصورة). هذا يتجاهل التهشير والنصوص.
  const tolerance = Math.max(1.5, Math.max(sourceWidth, sourceHeight) * 0.002);
  const minInliers = Math.max(20, Math.max(sourceWidth, sourceHeight) * 0.03);

  const rawLines = ransacLines(points, tolerance, minInliers);
  
  // دمج الخطوط المقطوعة
  const finalLines = mergeLines(rawLines, Math.max(sourceWidth, sourceHeight));

  return { sourceWidth, sourceHeight, paths: finalLines };
}

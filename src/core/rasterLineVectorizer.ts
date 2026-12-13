import cvReadyPromise from '@techstark/opencv-js';
import type { Point } from './types';

export interface RasterLineExtraction {
  sourceWidth: number;
  sourceHeight: number;
  paths: Point[][];
}

/** Region is expressed in coordinates of the original image. */
export interface RasterExtractionRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RasterLineExtractionOptions {
  /**
   * Enables the adaptive-threshold pass in addition to Otsu thresholding.
   * It does not blindly erase pixels: it helps find a closed parcel boundary
   * when the scan has uneven illumination.
   */
  suppressHatches?: boolean;
  /** Optional user-selected crop around the parcel, in original-image pixels. */
  region?: RasterExtractionRegion;
  /** Maximum processed image side. The original coordinates are restored. */
  maxSide?: number;
  /** Minimum contour area as a fraction of the processed image area. */
  minAreaRatio?: number;
  /** Approximation tolerance as a fraction of contour perimeter. */
  approximationTolerance?: number;
  /** Maximum number of vertices allowed in the simplified polygon. */
  maxVertices?: number;
}

interface Candidate {
  points: Point[];
  area: number;
  perimeter: number;
  score: number;
  centerX: number;
  centerY: number;
  source: 'otsu' | 'adaptive';
}

const DEFAULT_MAX_SIDE = 2400;
const DEFAULT_MIN_AREA_RATIO = 0.001;
const DEFAULT_APPROXIMATION_TOLERANCE = 0.006;
const DEFAULT_MAX_VERTICES = 80;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function validateRegion(
  region: RasterExtractionRegion | undefined,
  sourceWidth: number,
  sourceHeight: number,
): RasterExtractionRegion {
  if (!region) {
    return { x: 0, y: 0, width: sourceWidth, height: sourceHeight };
  }

  const x = clamp(Math.floor(region.x), 0, sourceWidth - 1);
  const y = clamp(Math.floor(region.y), 0, sourceHeight - 1);
  const right = clamp(Math.ceil(region.x + region.width), x + 1, sourceWidth);
  const bottom = clamp(Math.ceil(region.y + region.height), y + 1, sourceHeight);

  if (
    !Number.isFinite(region.x) ||
    !Number.isFinite(region.y) ||
    !Number.isFinite(region.width) ||
    !Number.isFinite(region.height) ||
    region.width <= 0 ||
    region.height <= 0
  ) {
    throw new Error('منطقة التحديد اليدوي غير صحيحة.');
  }

  return { x, y, width: right - x, height: bottom - y };
}

function simplifyContour(
  cv: any,
  contour: any,
  perimeter: number,
  tolerance: number,
  maxVertices: number,
): Point[] {
  let epsilon = Math.max(1, perimeter * tolerance);
  let approximation = new cv.Mat();

  try {
    // Increase epsilon gradually only when the contour is excessively dense.
    for (let attempt = 0; attempt < 7; attempt += 1) {
      cv.approxPolyDP(contour, approximation, epsilon, true);
      if (approximation.rows <= maxVertices || attempt === 6) break;
      epsilon *= 1.45;
    }

    const points: Point[] = [];
    for (let i = 0; i < approximation.rows; i += 1) {
      const x = approximation.data32S[i * 2];
      const y = approximation.data32S[i * 2 + 1];
      const previous = points[points.length - 1];
      if (!previous || Math.hypot(previous.x - x, previous.y - y) > 0.5) {
        points.push({ x, y });
      }
    }

    // A polygon must have at least three distinct vertices.
    if (points.length > 2) {
      const first = points[0];
      const last = points[points.length - 1];
      if (Math.hypot(first.x - last.x, first.y - last.y) < 0.5) {
        points.pop();
      }
    }

    return points;
  } finally {
    approximation.delete();
  }
}

function polygonArea(points: Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

function scoreCandidate(
  points: Point[],
  area: number,
  perimeter: number,
  imageArea: number,
): number {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  const boxArea = Math.max(1, width * height);
  const areaRatio = area / imageArea;
  const fillRatio = area / boxArea;

  // Prefer substantial closed shapes with a plausible polygon outline.
  // This is a ranking heuristic, not semantic proof that the shape is a parcel.
  const vertexCount = points.length;
  const vertexPenalty = vertexCount <= 24
    ? 1
    : Math.max(0.35, 24 / vertexCount);
  const fillPenalty = fillRatio < 0.08
    ? fillRatio / 0.08
    : 1;
  const perimeterPenalty = perimeter > 0
    ? Math.min(1, (Math.sqrt(area) * 12) / perimeter)
    : 0;

  return Math.pow(areaRatio, 0.72) * vertexPenalty * fillPenalty * perimeterPenalty;
}

function collectCandidates(
  cv: any,
  binary: any,
  imageWidth: number,
  imageHeight: number,
  minAreaRatio: number,
  tolerance: number,
  maxVertices: number,
  source: 'otsu' | 'adaptive',
): Candidate[] {
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  const candidates: Candidate[] = [];
  const imageArea = imageWidth * imageHeight;

  try {
    // RETR_LIST retains both sides of a thick closed boundary. Ranking then
    // chooses the larger outer outline instead of assuming every contour is a parcel.
    cv.findContours(binary, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_NONE);

    for (let i = 0; i < contours.size(); i += 1) {
      const contour = contours.get(i);
      try {
        const area = Math.abs(cv.contourArea(contour));
        if (area < imageArea * minAreaRatio || area > imageArea * 0.98) continue;

        const perimeter = cv.arcLength(contour, true);
        if (!Number.isFinite(perimeter) || perimeter < 20) continue;

        const points = simplifyContour(cv, contour, perimeter, tolerance, maxVertices);
        if (points.length < 3 || points.length > maxVertices) continue;

        const xs = points.map((p) => p.x);
        const ys = points.map((p) => p.y);
        const width = Math.max(...xs) - Math.min(...xs);
        const height = Math.max(...ys) - Math.min(...ys);
        if (width < 8 || height < 8) continue;

        const simplifiedArea = polygonArea(points);
        if (simplifiedArea < imageArea * minAreaRatio) continue;

        candidates.push({
          points,
          area: simplifiedArea,
          perimeter,
          score: scoreCandidate(points, simplifiedArea, perimeter, imageArea),
          centerX: (Math.min(...xs) + Math.max(...xs)) / 2,
          centerY: (Math.min(...ys) + Math.max(...ys)) / 2,
          source,
        });
      } finally {
        contour.delete();
      }
    }
  } finally {
    contours.delete();
    hierarchy.delete();
  }

  return candidates;
}

function removeDuplicateCandidates(candidates: Candidate[]): Candidate[] {
  const sorted = [...candidates].sort((a, b) => b.score - a.score);
  const unique: Candidate[] = [];

  for (const candidate of sorted) {
    const duplicate = unique.some((existing) => {
      const areaDifference = Math.abs(existing.area - candidate.area) /
        Math.max(existing.area, candidate.area, 1);
      const centerDistance = Math.hypot(
        existing.centerX - candidate.centerX,
        existing.centerY - candidate.centerY,
      );
      return areaDifference < 0.035 && centerDistance < 8;
    });
    if (!duplicate) unique.push(candidate);
  }

  return unique;
}

/**
 * Extracts a likely closed land-parcel outline from a raster image.
 *
 * Important: because boundary and hatch strokes can have identical thickness,
 * this function does not classify lines by thickness. It searches for large,
 * closed polygon contours and ranks them. For drawings containing several
 * adjacent parcels or a larger closed drawing frame, pass `options.region` to
 * limit the search to the parcel of interest.
 */
export async function extractRasterLinePaths(
  url: string,
  options: RasterLineExtractionOptions = {},
): Promise<RasterLineExtraction> {
  const cv: any = await cvReadyPromise;
  const image = new Image();

  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('تعذر قراءة الصورة لاستخراج حدود الأرض.'));
    // Set before src so remote images can be read when their server permits CORS.
    image.crossOrigin = 'anonymous';
    image.src = url;
  });

  const sourceWidth = image.naturalWidth;
  const sourceHeight = image.naturalHeight;
  if (!sourceWidth || !sourceHeight) {
    throw new Error('أبعاد الصورة غير صالحة.');
  }

  const region = validateRegion(options.region, sourceWidth, sourceHeight);
  const maxSide = Math.max(600, Math.floor(options.maxSide ?? DEFAULT_MAX_SIDE));
  const scale = Math.min(1, maxSide / Math.max(region.width, region.height));
  const width = Math.max(1, Math.round(region.width * scale));
  const height = Math.max(1, Math.round(region.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('تعذر تجهيز الصورة للتحليل.');

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    image,
    region.x,
    region.y,
    region.width,
    region.height,
    0,
    0,
    width,
    height,
  );

  const imageData = context.getImageData(0, 0, width, height);
  const src = cv.matFromImageData(imageData);
  const gray = new cv.Mat();
  const blurred = new cv.Mat();
  const otsu = new cv.Mat();
  const adaptive = new cv.Mat();
  const closedOtsu = new cv.Mat();
  const closedAdaptive = new cv.Mat();
  const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));

  try {
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    // A very light blur removes isolated scan noise without intentionally
    // erasing thin parcel boundaries or the hatch texture.
    cv.GaussianBlur(gray, blurred, new cv.Size(3, 3), 0, 0, cv.BORDER_DEFAULT);

    cv.threshold(
      blurred,
      otsu,
      0,
      255,
      cv.THRESH_BINARY_INV + cv.THRESH_OTSU,
    );

    // Adaptive threshold is useful for photographed or unevenly lit plans.
    // Keep it optional because dense embossed/diamond patterns can become noisy.
    if (options.suppressHatches !== false) {
      const blockSize = Math.max(21, Math.floor(Math.min(width, height) / 35) | 1);
      cv.adaptiveThreshold(
        blurred,
        adaptive,
        255,
        cv.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv.THRESH_BINARY_INV,
        blockSize,
        5,
      );
    }

    // Close only tiny breaks in a continuous boundary. No dilation is applied
    // to the full image, avoiding unnecessary thickening of all hatch strokes.
    cv.morphologyEx(otsu, closedOtsu, cv.MORPH_CLOSE, kernel);
    if (options.suppressHatches !== false) {
      cv.morphologyEx(adaptive, closedAdaptive, cv.MORPH_CLOSE, kernel);
    }

    const minAreaRatio = Math.max(
      0.00005,
      Math.min(0.25, options.minAreaRatio ?? DEFAULT_MIN_AREA_RATIO),
    );
    const tolerance = Math.max(
      0.001,
      Math.min(0.04, options.approximationTolerance ?? DEFAULT_APPROXIMATION_TOLERANCE),
    );
    const maxVertices = Math.max(4, Math.min(300, Math.floor(options.maxVertices ?? DEFAULT_MAX_VERTICES)));

    const candidates = collectCandidates(
      cv,
      closedOtsu,
      width,
      height,
      minAreaRatio,
      tolerance,
      maxVertices,
      'otsu',
    );

    if (options.suppressHatches !== false) {
      candidates.push(...collectCandidates(
        cv,
        closedAdaptive,
        width,
        height,
        minAreaRatio,
        tolerance,
        maxVertices,
        'adaptive',
      ));
    }

    const ranked = removeDuplicateCandidates(candidates);
    if (ranked.length === 0) {
      throw new Error(
        'لم يتم العثور على حدود مغلقة مناسبة. جرّب تحديد منطقة الأرض يدوياً أو تحسين وضوح الصورة.',
      );
    }

    // Return the strongest candidate only. The optional region parameter is
    // the disambiguation mechanism when a page contains multiple parcels/text.
    const best = ranked[0];
    const sourceScaleX = region.width / width;
    const sourceScaleY = region.height / height;

    const path: Point[] = best.points.map((point) => ({
      x: region.x + point.x * sourceScaleX,
      y: region.y + point.y * sourceScaleY,
    }));

    return {
      sourceWidth,
      sourceHeight,
      paths: [path],
    };
  } finally {
    src.delete();
    gray.delete();
    blurred.delete();
    otsu.delete();
    adaptive.delete();
    closedOtsu.delete();
    closedAdaptive.delete();
    kernel.delete();
    canvas.width = 0;
    canvas.height = 0;
  }
}

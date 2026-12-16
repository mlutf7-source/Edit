
import type { Point } from './types';

export type RasterJunctionKind =
  | 'intersection'
  | 'endpoint'
  | 'bend';

export interface RasterJunction extends Point {
  kind: RasterJunctionKind;
  confidence: number;
}

export interface RasterLineExtraction {
  sourceWidth: number;
  sourceHeight: number;
  /** المسارات بإحداثيات الصورة الأصلية */
  paths: Point[][];
  /** نقاط التقاطع والنهايات والانحناءات */
  junctions: RasterJunction[];
}

export interface RasterExtractionRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RasterLineExtractionOptions {
  region?: RasterExtractionRegion;
  maxSide?: number;
  gapClosingPx?: number;
  minBendAngle?: number;
  bendWindow?: number;
  minComponentPixels?: number;
  sensitivity?: number;
  minStrokeLengthPx?: number;
}

const DEFAULT_MAX_SIDE = 1500;

const clamp = (
  value: number,
  min: number,
  max: number,
) => Math.max(min, Math.min(max, value));

function validateRegion(
  region: RasterExtractionRegion | undefined,
  width: number,
  height: number,
): RasterExtractionRegion {
  if (!region) {
    return { x: 0, y: 0, width, height };
  }

  if (
    !Number.isFinite(region.x) ||
    !Number.isFinite(region.y) ||
    !Number.isFinite(region.width) ||
    !Number.isFinite(region.height) ||
    region.width <= 0 ||
    region.height <= 0
  ) {
    throw new Error('منطقة التحليل المحددة غير صحيحة.');
  }

  const x = clamp(Math.floor(region.x), 0, width - 1);
  const y = clamp(Math.floor(region.y), 0, height - 1);

  const right = clamp(
    Math.ceil(region.x + region.width),
    x + 1,
    width,
  );

  const bottom = clamp(
    Math.ceil(region.y + region.height),
    y + 1,
    height,
  );

  return {
    x,
    y,
    width: right - x,
    height: bottom - y,
  };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = () => resolve(image);

    image.onerror = () => {
      reject(
        new Error('تعذر فتح صورة المخطط وتحليلها.'),
      );
    };

    image.src = url;
  });
}

function otsuThreshold(gray: Uint8Array): number {
  const histogram = new Uint32Array(256);

  for (let i = 0; i < gray.length; i++) {
    histogram[gray[i]]++;
  }

  let totalSum = 0;

  for (let i = 0; i < 256; i++) {
    totalSum += i * histogram[i];
  }

  let backgroundWeight = 0;
  let backgroundSum = 0;
  let bestVariance = -1;
  let threshold = 150;

  const total = gray.length;

  for (let t = 0; t < 256; t++) {
    backgroundWeight += histogram[t];

    if (!backgroundWeight) continue;

    const foregroundWeight =
      total - backgroundWeight;

    if (!foregroundWeight) break;

    backgroundSum += t * histogram[t];

    const meanBackground =
      backgroundSum / backgroundWeight;

    const meanForeground =
      (totalSum - backgroundSum) / foregroundWeight;

    const variance =
      backgroundWeight *
      foregroundWeight *
      Math.pow(meanBackground - meanForeground, 2);

    if (variance > bestVariance) {
      bestVariance = variance;
      threshold = t;
    }
  }

  return threshold;
}

/**
 * فلترة المكونات المنفصلة:
 * - الاحتفاظ بالخطوط الطويلة الرفيعة.
 * - الاحتفاظ بالمكونات الكبيرة ذات الامتداد الهندسي.
 * - استبعاد أغلب العلامات والحروف والتهشيرات القصيرة.
 *
 * لا يعتمد على لون الخط.
 */
function filterRasterComponents(
  input: Uint8Array,
  width: number,
  height: number,
  minStrokeLength: number,
): Uint8Array {
  const output = new Uint8Array(input.length);
  const visited = new Uint8Array(input.length);

  const neighbors = [
    [-1, -1], [0, -1], [1, -1],
    [-1, 0], [1, 0],
    [-1, 1], [0, 1], [1, 1],
  ];

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const start = y * width + x;

      if (!input[start] || visited[start]) continue;

      const stack = [start];
      const component: number[] = [];

      visited[start] = 1;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;

      let sumX = 0;
      let sumY = 0;
      let sumXX = 0;
      let sumYY = 0;
      let sumXY = 0;

      while (stack.length) {
        const index = stack.pop()!;
        const px = index % width;
        const py = Math.floor(index / width);

        component.push(index);

        minX = Math.min(minX, px);
        maxX = Math.max(maxX, px);
        minY = Math.min(minY, py);
        maxY = Math.max(maxY, py);

        sumX += px;
        sumY += py;
        sumXX += px * px;
        sumYY += py * py;
        sumXY += px * py;

        for (const [dx, dy] of neighbors) {
          const nx = px + dx;
          const ny = py + dy;

          if (
            nx <= 0 || ny <= 0 ||
            nx >= width - 1 || ny >= height - 1
          ) continue;

          const next = ny * width + nx;

          if (input[next] && !visited[next]) {
            visited[next] = 1;
            stack.push(next);
          }
        }
      }

      const count = component.length;
      const spanX = maxX - minX + 1;
      const spanY = maxY - minY + 1;
      const span = Math.max(spanX, spanY);

      if (count < 8) continue;

      const meanX = sumX / count;
      const meanY = sumY / count;

      const vx = Math.max(
        0,
        sumXX / count - meanX * meanX,
      );

      const vy = Math.max(
        0,
        sumYY / count - meanY * meanY,
      );

      const covariance =
        sumXY / count - meanX * meanY;

      const discriminant = Math.sqrt(
        Math.max(
          0,
          (vx - vy) ** 2 + 4 * covariance ** 2,
        ),
      );

      const major =
        (vx + vy + discriminant) / 2;

      const minor =
        (vx + vy - discriminant) / 2;

      const elongation = Math.sqrt(
        major / Math.max(minor, 0.25),
      );

      // خط طويل ورفيع، مهما كان اتجاهه.
      const isLongLine =
        span >= minStrokeLength &&
        elongation >= 2.5 &&
        count >= 12;

      // محيط كبير: عدد بكسلاته يتناسب مع امتداده.
      const isLargeOutline =
        span >= minStrokeLength * 2 &&
        count >= span * 3.2;

      if (!isLongLine && !isLargeOutline) continue;

      for (const index of component) {
        output[index] = 1;
      }
    }
  }

  return output;
        }

function closeTinyGaps(
  input: Uint8Array,
  width: number,
  height: number,
  radius: number,
): Uint8Array {
  if (radius <= 0) return input;

  const dilated = new Uint8Array(input.length);
  const output = new Uint8Array(input.length);

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      let found = false;

      for (
        let dy = -radius;
        dy <= radius && !found;
        dy++
      ) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (input[(y + dy) * width + x + dx]) {
            found = true;
            break;
          }
        }
      }

      if (found) {
        dilated[y * width + x] = 1;
      }
    }
  }

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      let all = true;

      for (
        let dy = -radius;
        dy <= radius && all;
        dy++
      ) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (!dilated[(y + dy) * width + x + dx]) {
            all = false;
            break;
          }
        }
      }

      if (all) {
        output[y * width + x] = 1;
      }
    }
  }

  return output;
}

/** تحويل الخطوط السميكة إلى خطوط مركزية رفيعة */
function skeletonize(
  binary: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  const pixels = binary.slice();
  const remove: number[] = [];

  const at = (x: number, y: number) =>
    pixels[y * width + x];

  for (let iteration = 0; iteration < 48; iteration++) {
    let changed = false;

    for (let phase = 0; phase < 2; phase++) {
      remove.length = 0;

      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          const index = y * width + x;

          if (!pixels[index]) continue;

          const p2 = at(x, y - 1);
          const p3 = at(x + 1, y - 1);
          const p4 = at(x + 1, y);
          const p5 = at(x + 1, y + 1);
          const p6 = at(x, y + 1);
          const p7 = at(x - 1, y + 1);
          const p8 = at(x - 1, y);
          const p9 = at(x - 1, y - 1);

          const neighbors = [
            p2, p3, p4, p5,
            p6, p7, p8, p9,
          ];

          const count = neighbors.reduce(
            (sum, value) => sum + value,
            0,
          );

          if (count < 2 || count > 6) continue;

          let transitions = 0;

          for (let i = 0; i < 8; i++) {
            if (
              !neighbors[i] &&
              neighbors[(i + 1) % 8]
            ) {
              transitions++;
            }
          }

          if (transitions !== 1) continue;

          const keep = phase === 0
            ? (
                p2 * p4 * p6 === 0 &&
                p4 * p6 * p8 === 0
              )
            : (
                p2 * p4 * p8 === 0 &&
                p2 * p6 * p8 === 0
              );

          if (keep) {
            remove.push(index);
          }
        }
      }

      if (remove.length) {
        changed = true;

        for (const index of remove) {
          pixels[index] = 0;
        }
      }
    }

    if (!changed) break;
  }

  return pixels;
}

const NEIGHBORS = [
  [-1, -1], [0, -1], [1, -1],
  [-1, 0],             [1, 0],
  [-1, 1],  [0, 1],   [1, 1],
] as const;

function neighborIndices(
  index: number,
  pixels: Uint8Array,
  width: number,
  height: number,
): number[] {
  const x = index % width;
  const y = Math.floor(index / width);

  const result: number[] = [];

  for (const [dx, dy] of NEIGHBORS) {
    const nx = x + dx;
    const ny = y + dy;

    if (
      nx <= 0 ||
      ny <= 0 ||
      nx >= width - 1 ||
      ny >= height - 1
    ) {
      continue;
    }

    const next = ny * width + nx;

    if (!pixels[next]) continue;

    if (dx !== 0 && dy !== 0) {
      const horizontal =
        pixels[y * width + nx] !== 0;

      const vertical =
        pixels[ny * width + x] !== 0;

      if (horizontal || vertical) continue;
    }

    result.push(next);
  }

  return result;
}

/**
 * إزالة فروع التهشير القصيرة المتكررة والمتصلة بالشبكة.
 *
 * لا يحذف الفرع القصير منفرداً.
 * يشترط وجود مجموعة فروع متقاربة في:
 * - الطول
 * - الاتجاه
 * - الموقع المكاني
 *
 * يُبقي نقطة اتصال الفرع بالشبكة حتى لا يقطع الخط الرئيسي.
 */
function pruneRepeatedShortBranches(
  skeleton: Uint8Array,
  width: number,
  height: number,
  maxBranchLength: number,
): Uint8Array {
  const degree = new Uint8Array(skeleton.length);

  // حساب درجات اتصال كل نقطة في الهيكل العظمي.
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const index = y * width + x;

      if (!skeleton[index]) continue;

      degree[index] = neighborIndices(
        index,
        skeleton,
        width,
        height,
      ).length;
    }
  }

  type BranchCandidate = {
    pixels: number[];
    length: number;
    angle: number;
    centerX: number;
    centerY: number;
  };

  const candidates: BranchCandidate[] = [];

  // الفروع المرشحة تبدأ من نقطة نهاية وتنتهي عند تقاطع.
  for (let start = 0; start < skeleton.length; start++) {
    if (!skeleton[start] || degree[start] !== 1) {
      continue;
    }

    const branchPixels = [start];

    let previous = -1;
    let current = start;
    let length = 0;
    let terminalJunction = false;

    for (let guard = 0; guard < maxBranchLength + 3; guard++) {
      const nexts = neighborIndices(
        current,
        skeleton,
        width,
        height,
      ).filter(next => next !== previous);

      if (nexts.length !== 1) break;

      const next = nexts[0];

      const dx = (next % width) - (current % width);
      const dy =
        Math.floor(next / width) -
        Math.floor(current / width);

      length += Math.hypot(dx, dy);

      if (degree[next] >= 3) {
        terminalJunction = true;

        const startX = start % width;
        const startY = Math.floor(start / width);
        const endX = next % width;
        const endY = Math.floor(next / width);

        const rawAngle = Math.atan2(
          endY - startY,
          endX - startX,
        );

        // توحيد الاتجاه لأن الخط غير موجه.
        const angle =
          ((rawAngle % Math.PI) + Math.PI) % Math.PI;

        candidates.push({
          pixels: branchPixels,
          length,
          angle,
          centerX: (startX + endX) / 2,
          centerY: (startY + endY) / 2,
        });

        break;
      }

      if (degree[next] !== 2) break;

      branchPixels.push(next);
      previous = current;
      current = next;

      if (length > maxBranchLength) break;
    }

    // لا نعتمد الفروع التي لا تنتهي عند تقاطع.
    if (!terminalJunction) continue;
  }

  if (candidates.length < 4) {
    return skeleton;
  }

  const removePixels = new Set<number>();
  const clusterRadius = Math.max(
    70,
    Math.round(Math.min(width, height) * 0.10),
  );

  const angleTolerance = 18 * Math.PI / 180;
  const lengthTolerance = Math.max(
    3,
    maxBranchLength * 0.35,
  );

  for (let i = 0; i < candidates.length; i++) {
    const current = candidates[i];
    let similarCount = 0;

    for (let j = 0; j < candidates.length; j++) {
      const other = candidates[j];

      if (
        Math.hypot(
          current.centerX - other.centerX,
          current.centerY - other.centerY,
        ) > clusterRadius
      ) {
        continue;
      }

      const angleDifference = Math.abs(
        current.angle - other.angle,
      );

      const normalizedAngleDifference = Math.min(
        angleDifference,
        Math.PI - angleDifference,
      );

      if (
        normalizedAngleDifference > angleTolerance
      ) {
        continue;
      }

      if (
        Math.abs(current.length - other.length) >
        lengthTolerance
      ) {
        continue;
      }

      similarCount++;
    }

    // لا نحذف إلا الفروع التي تنتمي إلى نمط متكرر.
    if (similarCount >= 4) {
      for (const pixel of current.pixels) {
        removePixels.add(pixel);
      }
    }
  }

  if (!removePixels.size) {
    return skeleton;
  }

  const output = skeleton.slice();

  for (const index of removePixels) {
    output[index] = 0;
  }

  return output;
        }

function angleChange(
  a: Point,
  b: Point,
  c: Point,
): number {
  const ux = a.x - b.x;
  const uy = a.y - b.y;

  const vx = c.x - b.x;
  const vy = c.y - b.y;

  const denominator =
    Math.hypot(ux, uy) * Math.hypot(vx, vy);

  if (!denominator) return 0;

  const cosine = clamp(
    (ux * vx + uy * vy) / denominator,
    -1,
    1,
  );

  return (
    180 - Math.acos(cosine) * 180 / Math.PI
  );
}

function findBendVertices(
  chain: Point[],
  minAngle: number,
  windowSize: number,
): Array<{ point: Point; confidence: number }> {
  if (chain.length < windowSize * 2 + 3) {
    return [];
  }

  const candidates: Array<{
    index: number;
    angle: number;
  }> = [];

  for (
    let i = windowSize;
    i < chain.length - windowSize;
    i++
  ) {
    const deviation = angleChange(
      chain[i - windowSize],
      chain[i],
      chain[i + windowSize],
    );

    if (deviation >= minAngle) {
      candidates.push({
        index: i,
        angle: deviation,
      });
    }
  }

  const grouped: Array<{
    index: number;
    angle: number;
  }> = [];

  for (let i = 0; i < candidates.length;) {
    let best = candidates[i];
    let j = i + 1;

    while (
      j < candidates.length &&
      candidates[j].index -
        candidates[j - 1].index <= 3
    ) {
      if (candidates[j].angle > best.angle) {
        best = candidates[j];
      }

      j++;
    }

    if (
      j - i >= 2 ||
      best.angle >= minAngle * 2.2
    ) {
      grouped.push(best);
    }

    i = j;
  }

  return grouped.map(({ index, angle }) => ({
    point: chain[index],
    confidence: clamp(
      angle / Math.max(minAngle * 4, 1),
      0.25,
      1,
    ),
  }));
}

function keyForEdge(a: number, b: number): string {
  return a < b
    ? `${a}:${b}`
    : `${b}:${a}`;
}

function dedupeJunctions(
  items: RasterJunction[],
  tolerance: number,
): RasterJunction[] {
  const cellSize = Math.max(1, tolerance);

  const buckets = new Map<
    string,
    RasterJunction[]
  >();

  const result: RasterJunction[] = [];

  for (const item of items) {
    const cx = Math.floor(item.x / cellSize);
    const cy = Math.floor(item.y / cellSize);

    let duplicate: RasterJunction | undefined;

    for (
      let dx = -1;
      dx <= 1 && !duplicate;
      dx++
    ) {
      for (
        let dy = -1;
        dy <= 1 && !duplicate;
        dy++
      ) {
        const candidates =
          buckets.get(`${cx + dx},${cy + dy}`) ?? [];

        for (const candidate of candidates) {
          if (
            Math.hypot(
              candidate.x - item.x,
              candidate.y - item.y,
            ) <= tolerance
          ) {
            duplicate = candidate;
            break;
          }
        }
      }
    }

    if (duplicate) {
      if (item.confidence > duplicate.confidence) {
        duplicate.x = (duplicate.x + item.x) / 2;
        duplicate.y = (duplicate.y + item.y) / 2;
        duplicate.confidence = item.confidence;
      }

      if (item.kind === 'intersection') {
        duplicate.kind = 'intersection';
      } else if (
        item.kind === 'bend' &&
        duplicate.kind === 'endpoint'
      ) {
        duplicate.kind = 'bend';
      }

      continue;
    }

    const bucket =
      buckets.get(`${cx},${cy}`) ?? [];

    bucket.push(item);
    buckets.set(`${cx},${cy}`, bucket);

    result.push(item);
  }

  return result;
}

/**
 * تنقية مكونات الصورة قبل تحويلها إلى خطوط مركزية.
 *
 * يحتفظ بالخطوط الطويلة والمتصلة، ويستبعد غالباً:
 * - علامات التهشير القصيرة والمتكررة.
 * - الحروف والأرقام الصغيرة المنفصلة.
 * - العلامات والنقاط الصغيرة.
 *
 * لا يعتمد على لون الخط.
 */
function filterTextAndHatchComponents(
  input: Uint8Array,
  width: number,
  height: number,
  minStrokeLength: number,
): Uint8Array {
  const output = new Uint8Array(input.length);
  const visited = new Uint8Array(input.length);

  const largeStructureSpan = Math.max(
    70,
    Math.round(Math.max(width, height) * 0.07),
  );

  const largeStructurePixels = Math.max(
    120,
    Math.round(Math.max(width, height) * 0.08),
  );

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const start = y * width + x;

      if (!input[start] || visited[start]) continue;

      const stack = [start];
      const component: number[] = [];

      visited[start] = 1;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;

      let sumX = 0;
      let sumY = 0;
      let sumXX = 0;
      let sumYY = 0;
      let sumXY = 0;

      while (stack.length) {
        const current = stack.pop()!;
        const px = current % width;
        const py = Math.floor(current / width);

        component.push(current);

        minX = Math.min(minX, px);
        maxX = Math.max(maxX, px);
        minY = Math.min(minY, py);
        maxY = Math.max(maxY, py);

        sumX += px;
        sumY += py;
        sumXX += px * px;
        sumYY += py * py;
        sumXY += px * py;

        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;

            const nx = px + dx;
            const ny = py + dy;

            if (
              nx <= 0 ||
              ny <= 0 ||
              nx >= width - 1 ||
              ny >= height - 1
            ) {
              continue;
            }

            const next = ny * width + nx;

            if (input[next] && !visited[next]) {
              visited[next] = 1;
              stack.push(next);
            }
          }
        }
      }

      const count = component.length;

      if (count < 8) continue;

      const spanX = maxX - minX + 1;
      const spanY = maxY - minY + 1;
      const span = Math.max(spanX, spanY);

      const meanX = sumX / count;
      const meanY = sumY / count;

      const varianceX = Math.max(
        0,
        sumXX / count - meanX * meanX,
      );

      const varianceY = Math.max(
        0,
        sumYY / count - meanY * meanY,
      );

      const covariance =
        sumXY / count - meanX * meanY;

      const discriminant = Math.sqrt(
        Math.max(
          0,
          Math.pow(varianceX - varianceY, 2) +
          4 * covariance * covariance,
        ),
      );

      const majorVariance =
        (varianceX + varianceY + discriminant) / 2;

      const minorVariance =
        (varianceX + varianceY - discriminant) / 2;

      const elongation = Math.sqrt(
        majorVariance / Math.max(minorVariance, 0.25),
      );

      // الخط الطويل الرفيع، حتى لو كان مائلاً.
      const isLongStroke =
        span >= minStrokeLength &&
        elongation >= 2.3 &&
        count >= 12;

      // المكونات الكبيرة قد تمثل محيطاً مغلقاً.
      const isLargeStructure =
        span >= largeStructureSpan &&
        count >= largeStructurePixels;

      if (!isLongStroke && !isLargeStructure) {
        continue;
      }

      for (const index of component) {
        output[index] = 1;
      }
    }
  }

  return output;
                }

export async function extractRasterLinePaths(
  url: string,
  options: RasterLineExtractionOptions = {},
): Promise<RasterLineExtraction> {
  const image = await loadImage(url);

  const sourceWidth =
    image.naturalWidth || image.width;

  const sourceHeight =
    image.naturalHeight || image.height;

  if (!sourceWidth || !sourceHeight) {
    throw new Error(
      'أبعاد صورة المخطط غير صالحة.',
    );
  }

  const region = validateRegion(
    options.region,
    sourceWidth,
    sourceHeight,
  );

  const maxSide = Math.max(
    500,
    Math.floor(options.maxSide ?? DEFAULT_MAX_SIDE),
  );

  const scale = Math.min(
    1,
    maxSide / Math.max(region.width, region.height),
  );

  const width = Math.max(
    3,
    Math.round(region.width * scale),
  );

  const height = Math.max(
    3,
    Math.round(region.height * scale),
  );

  const canvas = document.createElement('canvas');

  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext(
    '2d',
    { willReadFrequently: true },
  );

  if (!context) {
    throw new Error(
      'تعذر تجهيز صورة المخطط للتحليل.',
    );
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
context.fillStyle = '#ffffff';
context.fillRect(0, 0, width, height);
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

  const rgba = context.getImageData(
    0,
    0,
    width,
    height,
  ).data;

  
  // استخراج قوة الحبر دون افتراض لون محدد.
  // يلتقط الأسود والأزرق والأحمر والأخضر وغيرها.
  const inkStrength = new Uint8Array(width * height);

  for (
    let i = 0, p = 0;
    i < inkStrength.length;
    i++, p += 4
  ) {
    inkStrength[i] = 255 - Math.min(
      rgba[p],
      rgba[p + 1],
      rgba[p + 2],
    );
  }

  const threshold = otsuThreshold(inkStrength);

  const binary = new Uint8Array(inkStrength.length);

  for (let i = 0; i < inkStrength.length; i++) {
    binary[i] =
      inkStrength[i] >= threshold ? 1 : 0;
  }

  // الحد الأدنى لطول الخط المستخدم في مرحلة التنقية.
const minStrokeLength =
  options.minStrokeLengthPx ??
  Math.max(24, Math.round(Math.max(width, height) * 0.022));

// إزالة المكونات النصية والتهشيرات المنفصلة.
const filtered = filterTextAndHatchComponents(
  binary,
  width,
  height,
  minStrokeLength,
);

const closed = closeTinyGaps(
  filtered,
  width,
  height,
  clamp(
    Math.floor(options.gapClosingPx ?? 1),
    0,
    2,
  ),
);

const initialSkeleton = skeletonize(
  closed,
  width,
  height,
);

// تنقية فروع التهشير المتكررة بعد استخراج الخطوط المركزية.
const skeleton = pruneRepeatedShortBranches(
  initialSkeleton,
  width,
  height,
  clamp(
    Math.round(minStrokeLength * 0.65),
    8,
    24,
  ),
);
  
  const minComponentPixels = Math.max(
    8,
    Math.floor(options.minComponentPixels ?? 12),
  );

  const sensitivity = clamp(
    options.sensitivity ?? 65,
    0,
    100,
  );

  const minBendAngle = clamp(
    options.minBendAngle ??
      (4.2 - sensitivity * 0.025),
    1.2,
    8,
  );

  const bendWindow = clamp(
    Math.floor(options.bendWindow ?? 10),
    5,
    24,
  );

  const degree = new Uint8Array(skeleton.length);

  const activePixels: number[] = [];

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const index = y * width + x;

      if (!skeleton[index]) continue;

      const neighbors = neighborIndices(
        index,
        skeleton,
        width,
        height,
      );

      degree[index] = Math.min(
        8,
        neighbors.length,
      );

      activePixels.push(index);
    }
  }

  const visitedPixels =
    new Uint8Array(skeleton.length);

  const junctions: RasterJunction[] = [];
  const paths: Point[][] = [];

  const visitedEdges = new Set<string>();

  // تحويل إحداثيات لوحة التحليل إلى إحداثيات الصورة الأصلية.
// نستخدم النسب الفعلية بعد تقريب أبعاد لوحة التحليل.
const toOriginal = (index: number): Point => {
  const x = index % width;
  const y = Math.floor(index / width);

  return {
    x: region.x + (x * region.width) / width,
    y: region.y + (y * region.height) / height,
  };
};

  // اكتشاف المكونات الصغيرة ونقاط التقاطع والنهايات
  for (const seed of activePixels) {
    if (visitedPixels[seed]) continue;

    const component: number[] = [];
    const stack = [seed];

    visitedPixels[seed] = 1;

    while (stack.length) {
      const current = stack.pop()!;

      component.push(current);

      for (const next of neighborIndices(
        current,
        skeleton,
        width,
        height,
      )) {
        if (!visitedPixels[next]) {
          visitedPixels[next] = 1;
          stack.push(next);
        }
      }
    }

    if (component.length < minComponentPixels) {
      for (const index of component) {
        skeleton[index] = 0;
      }

      continue;
    }

    for (const index of component) {
      if (degree[index] === 1) {
        junctions.push({
          ...toOriginal(index),
          kind: 'endpoint',
          confidence: 0.8,
        });
      } else if (degree[index] >= 3) {
        junctions.push({
          ...toOriginal(index),
          kind: 'intersection',
          confidence: 1,
        });
      }
    }
  }

  // إعادة حساب درجات الاتصال بعد إزالة المكونات الصغيرة
  degree.fill(0);

  for (const index of activePixels) {
    if (!skeleton[index]) continue;

    degree[index] = Math.min(
      8,
      neighborIndices(
        index,
        skeleton,
        width,
        height,
      ).length,
    );
  }

  const trace = (
    start: number,
    first: number,
  ): number[] => {
    const chain = [start, first];

    visitedEdges.add(
      keyForEdge(start, first),
    );

    let previous = start;
    let current = first;
    let guard = 0;

    while (guard++ < activePixels.length + 4) {
      if (degree[current] !== 2) break;

      const nexts = neighborIndices(
        current,
        skeleton,
        width,
        height,
      ).filter(
        next =>
          next !== previous &&
          !visitedEdges.has(
            keyForEdge(current, next),
          ),
      );

      if (!nexts.length) break;

      const next = nexts[0];

      visitedEdges.add(
        keyForEdge(current, next),
      );

      previous = current;
      current = next;

      chain.push(current);
    }

    return chain;
  };

  // تتبع المسارات من النهايات والتقاطعات
  for (const start of activePixels) {
    if (
      !skeleton[start] ||
      degree[start] === 2 ||
      degree[start] === 0
    ) {
      continue;
    }

    for (const next of neighborIndices(
      start,
      skeleton,
      width,
      height,
    )) {
      if (
        visitedEdges.has(
          keyForEdge(start, next),
        )
      ) {
        continue;
      }

      const indices = trace(start, next);

      if (indices.length < 2) continue;

      const chain = indices.map(toOriginal);

      const bends = findBendVertices(
        chain,
        minBendAngle,
        bendWindow,
      );

      for (const bend of bends) {
        junctions.push({
          ...bend.point,
          kind: 'bend',
          confidence: bend.confidence,
        });
      }

      const selected = [
        chain[0],
        ...bends.map(item => item.point),
        chain[chain.length - 1],
      ];

      if (selected.length >= 2) {
        paths.push(selected);
      }
    }
  }

  // معالجة المسارات المغلقة التي لا تحتوي على نهايات
  for (const start of activePixels) {
    if (
      !skeleton[start] ||
      degree[start] !== 2
    ) {
      continue;
    }

    const neighbors = neighborIndices(
      start,
      skeleton,
      width,
      height,
    );

    const first = neighbors.find(
      next =>
        !visitedEdges.has(
          keyForEdge(start, next),
        ),
    );

    if (first === undefined) continue;

    const indices = [start];

    let previous = start;
    let current = first;

    visitedEdges.add(
      keyForEdge(start, first),
    );

    let guard = 0;

    while (
      current !== start &&
      guard++ < activePixels.length + 4
    ) {
      indices.push(current);

      const next = neighborIndices(
        current,
        skeleton,
        width,
        height,
      ).find(
        candidate =>
          candidate !== previous &&
          !visitedEdges.has(
            keyForEdge(current, candidate),
          ),
      );

      if (next === undefined) break;

      visitedEdges.add(
        keyForEdge(current, next),
      );

      previous = current;
      current = next;
    }

    if (indices.length >= minComponentPixels) {
      const chain = indices.map(toOriginal);

      const bends = findBendVertices(
        chain,
        minBendAngle,
        bendWindow,
      );

      for (const bend of bends) {
        junctions.push({
          ...bend.point,
          kind: 'bend',
          confidence: bend.confidence,
        });
      }

      const selected = [
        chain[0],
        ...bends.map(item => item.point),
        chain[chain.length - 1],
        chain[0],
      ];

      if (selected.length >= 3) {
        paths.push(selected);
      }
    }
  }

  const deduped = dedupeJunctions(
    junctions,
    3 / scale,
  );

  canvas.width = 0;
  canvas.height = 0;

  if (!paths.length && !deduped.length) {
    throw new Error(
      'لم يتم اكتشاف خطوط واضحة. جرّب صورة أوضح أو ارفع حساسية التحليل.',
    );
  }

  return {
    sourceWidth,
    sourceHeight,
    paths,
    junctions: deduped,
  };
  }
    

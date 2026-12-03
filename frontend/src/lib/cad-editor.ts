/**
 * LEKALOZHIYDE — Interactive 2D CAD Editor Engine (STAGE 20)
 * Pure TypeScript 2D metric CAD geometry, Bezier curves, snapping, seam offset,
 * edge-bound notches, self-intersection checks, and Undo/Redo history.
 * All coordinates are strictly in millimeters (mm).
 */

export type CadTool =
  | "select"
  | "move"
  | "pan"
  | "point"
  | "line"
  | "curve"
  | "seam"
  | "allowance"
  | "notch"
  | "grainline"
  | "measure"
  | "delete";

export interface Handle2D {
  x: number;
  y: number;
}

export interface CadPoint2D {
  id?: string;
  x: number;
  y: number;
  type?: "CORNER" | "SMOOTH" | "CONTROL";
  cpIn?: Handle2D;
  cpOut?: Handle2D;
}

export interface CadNotch2D {
  id?: string;
  x: number;
  y: number;
  type?: "SINGLE" | "DOUBLE" | "T_NOTCH" | string;
  name?: string;
  angleRad?: number;
}

export interface CadGrainline2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface CadInternalLine2D {
  id?: string;
  name?: string;
  role?: "STYLE_LINE" | "SEW_LINE" | "DART" | "FOLD" | "INTERNAL_CUTOUT";
  points: CadPoint2D[];
}

export interface CadRevisionSnapshot {
  revisionIndex: number;
  timestamp: string;
  changeReason?: string;
  checksumSha256?: string;
  areaMm2?: number;
  perimeterMm?: number;
}

export interface CadPieceGeometry {
  points: CadPoint2D[];
  seamAllowanceMm: number;
  grainline?: CadGrainline2D | null;
  notches?: CadNotch2D[];
  seamPoints?: CadPoint2D[];
  internalLines?: CadInternalLine2D[];
  revisionHistory?: CadRevisionSnapshot[];
  metadata?: any;
}

export interface CadHistoryEntry {
  id: string;
  timestamp: string;
  label: string;
  pieceId: string;
  geometry: CadPieceGeometry;
}

export interface CadGeometryValidation {
  isValid: boolean;
  isClosed: boolean;
  hasSelfIntersections: boolean;
  areaMm2: number;
  perimeterMm: number;
  errors: string[];
  warnings: string[];
}

export type CadSelection =
  | { kind: "piece" }
  | { kind: "point"; index: number }
  | { kind: "notch"; index: number }
  | { kind: "internalLine"; index: number }
  | { kind: "grainline" };

/**
 * Round millimeter value to 0.01 mm precision (avoid floating point noise)
 */
export function roundMm(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Snap coordinate to millimeter grid step (0 = free)
 */
export function snapMm(val: number, gridStepMm: number): number {
  if (!gridStepMm || gridStepMm <= 0) return roundMm(val);
  return roundMm(Math.round(val / gridStepMm) * gridStepMm);
}

/**
 * Euclidean distance between two 2D points (mm)
 */
export function distMm(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Deep clone piece geometry for immutable Undo/Redo snapshots
 */
export function cloneGeometry(geom: CadPieceGeometry): CadPieceGeometry {
  return JSON.parse(JSON.stringify(geom));
}

/**
 * Compute polygon area via Shoelace formula (mm^2)
 */
export function computeAreaMm2(points: CadPoint2D[]): number {
  if (!points || points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    sum += p1.x * p2.y - p2.x * p1.y;
  }
  return Math.abs(sum) / 2;
}

/**
 * Compute polygon perimeter (mm)
 */
export function computePerimeterMm(points: CadPoint2D[]): number {
  if (!points || points.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < points.length; i++) {
    total += distMm(points[i], points[(i + 1) % points.length]);
  }
  return roundMm(total);
}

function segmentsIntersect(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number },
  p4: { x: number; y: number }
): boolean {
  const ccw = (A: { x: number; y: number }, B: { x: number; y: number }, C: { x: number; y: number }) =>
    (C.y - A.y) * (B.x - A.x) > (B.y - A.y) * (C.x - A.x);
  return ccw(p1, p3, p4) !== ccw(p2, p3, p4) && ccw(p1, p2, p3) !== ccw(p1, p2, p4);
}

/**
 * Detect self-intersections in closed polygon contour
 */
export function hasSelfIntersections(points: CadPoint2D[]): boolean {
  const n = points.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // adjacent closing edge
      const p3 = points[j];
      const p4 = points[(j + 1) % n];
      if (segmentsIntersect(p1, p2, p3, p4)) return true;
    }
  }
  return false;
}

/**
 * Validate contour geometry in real time during 2D editing
 */
export function validatePieceGeometry(geom: CadPieceGeometry): CadGeometryValidation {
  const pts = geom?.points || [];
  const errors: string[] = [];
  const warnings: string[] = [];

  const isClosed = pts.length >= 3;
  if (!isClosed) {
    errors.push("Контур должен содержать минимум 3 точки");
  }

  const selfIntersect = hasSelfIntersections(pts);
  if (selfIntersect) {
    errors.push("Обнаружено самопересечение контура — исправьте положение точек перед сохранением");
  }

  const areaMm2 = computeAreaMm2(pts);
  const perimeterMm = computePerimeterMm(pts);
  if (isClosed && areaMm2 < 100) {
    warnings.push("Площадь детали слишком мала (< 1 см²)");
  }

  if (!geom.grainline) {
    warnings.push("Не задана долевая нить (Grainline)");
  }

  return {
    isValid: errors.length === 0,
    isClosed,
    hasSelfIntersections: selfIntersect,
    areaMm2,
    perimeterMm,
    errors,
    warnings,
  };
}

/**
 * Compute outward seam allowance contour (parallel edge offset)
 */
export function computeSeamAllowanceContour(
  points: CadPoint2D[],
  allowanceMm: number
): CadPoint2D[] {
  if (!points || points.length < 3 || allowanceMm <= 0) {
    return points.map((p) => ({ ...p }));
  }

  // Signed area to determine winding (CW vs CCW)
  let signedArea = 0;
  for (let i = 0; i < points.length; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    signedArea += p1.x * p2.y - p2.x * p1.y;
  }
  const sign = signedArea >= 0 ? 1 : -1;

  const n = points.length;
  const result: CadPoint2D[] = [];

  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const len1 = Math.hypot(dx1, dy1) || 1;
    const nx1 = (sign * dy1) / len1;
    const ny1 = (-sign * dx1) / len1;

    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const len2 = Math.hypot(dx2, dy2) || 1;
    const nx2 = (sign * dy2) / len2;
    const ny2 = (-sign * dx2) / len2;

    let bx = nx1 + nx2;
    let by = ny1 + ny2;
    const bLen = Math.hypot(bx, by);
    if (bLen < 1e-4) {
      bx = nx1;
      by = ny1;
    } else {
      bx /= bLen;
      by /= bLen;
    }

    const dot = Math.max(0.25, bx * nx1 + by * ny1);
    const miter = Math.min(allowanceMm * 2.5, allowanceMm / dot);

    result.push({
      id: curr.id,
      x: roundMm(curr.x + bx * miter),
      y: roundMm(curr.y + by * miter),
      type: curr.type,
    });
  }
  return result;
}

/**
 * Build SVG path supporting both straight lines and cubic Bezier handles (cpOut / cpIn)
 */
export function buildContourSvgPath(points: CadPoint2D[], offsetX: number): string {
  if (!points || points.length < 2) return "";
  const parts: string[] = [];
  const n = points.length;
  parts.push(`M ${points[0].x + offsetX} ${points[0].y}`);

  for (let i = 0; i < n; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    if (p1.cpOut || p2.cpIn) {
      const c1 = p1.cpOut || p1;
      const c2 = p2.cpIn || p2;
      parts.push(
        `C ${c1.x + offsetX} ${c1.y}, ${c2.x + offsetX} ${c2.y}, ${p2.x + offsetX} ${p2.y}`
      );
    } else {
      parts.push(`L ${p2.x + offsetX} ${p2.y}`);
    }
  }
  parts.push("Z");
  return parts.join(" ");
}

/**
 * Find closest point on any contour edge for inserting points or placing edge-bound notches
 */
export function projectPointOntoContour(
  points: CadPoint2D[],
  target: { x: number; y: number }
): {
  segmentIndex: number;
  projected: { x: number; y: number };
  distanceMm: number;
  normalAngleRad: number;
} | null {
  if (!points || points.length < 2) return null;
  let bestDist = Infinity;
  let bestSeg = 0;
  let bestPt = { x: target.x, y: target.y };
  let bestAngle = 0;

  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const lenSq = vx * vx + vy * vy;
    let t = lenSq > 1e-6 ? ((target.x - a.x) * vx + (target.y - a.y) * vy) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const px = a.x + t * vx;
    const py = a.y + t * vy;
    const d = Math.hypot(target.x - px, target.y - py);
    if (d < bestDist) {
      bestDist = d;
      bestSeg = i;
      bestPt = { x: roundMm(px), y: roundMm(py) };
      bestAngle = Math.atan2(vy, vx) + Math.PI / 2;
    }
  }

  return {
    segmentIndex: bestSeg,
    projected: bestPt,
    distanceMm: roundMm(bestDist),
    normalAngleRad: bestAngle,
  };
}

/**
 * Toggle vertex between CORNER and SMOOTH (auto-generates collinear Bezier handles)
 */
export function toggleVertexSmooth(points: CadPoint2D[], index: number): CadPoint2D[] {
  const n = points.length;
  if (index < 0 || index >= n) return points;
  const nextPts = points.map((p) => ({
    ...p,
    cpIn: p.cpIn ? { ...p.cpIn } : undefined,
    cpOut: p.cpOut ? { ...p.cpOut } : undefined,
  }));
  const curr = nextPts[index];

  if (curr.type === "SMOOTH" && (curr.cpIn || curr.cpOut)) {
    curr.type = "CORNER";
    delete curr.cpIn;
    delete curr.cpOut;
  } else {
    const prev = nextPts[(index - 1 + n) % n];
    const next = nextPts[(index + 1) % n];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty) || 1;
    const ux = tx / tLen;
    const uy = ty / tLen;
    const dPrev = Math.min(35, distMm(prev, curr) * 0.3);
    const dNext = Math.min(35, distMm(curr, next) * 0.3);

    curr.type = "SMOOTH";
    curr.cpIn = { x: roundMm(curr.x - ux * dPrev), y: roundMm(curr.y - uy * dPrev) };
    curr.cpOut = { x: roundMm(curr.x + ux * dNext), y: roundMm(curr.y + uy * dNext) };
  }
  return nextPts;
}

/**
 * Translate entire piece geometry by (dx, dy) in mm
 */
export function translatePieceGeometry(
  geom: CadPieceGeometry,
  dx: number,
  dy: number
): CadPieceGeometry {
  const next = cloneGeometry(geom);
  const shiftPt = (p: CadPoint2D): CadPoint2D => ({
    ...p,
    x: roundMm(p.x + dx),
    y: roundMm(p.y + dy),
    cpIn: p.cpIn ? { x: roundMm(p.cpIn.x + dx), y: roundMm(p.cpIn.y + dy) } : undefined,
    cpOut: p.cpOut ? { x: roundMm(p.cpOut.x + dx), y: roundMm(p.cpOut.y + dy) } : undefined,
  });

  next.points = (next.points || []).map(shiftPt);
  if (next.seamPoints) {
    next.seamPoints = next.seamPoints.map(shiftPt);
  }
  if (next.notches) {
    next.notches = next.notches.map((n) => ({
      ...n,
      x: roundMm(n.x + dx),
      y: roundMm(n.y + dy),
    }));
  }
  if (next.grainline) {
    next.grainline = {
      x1: roundMm(next.grainline.x1 + dx),
      y1: roundMm(next.grainline.y1 + dy),
      x2: roundMm(next.grainline.x2 + dx),
      y2: roundMm(next.grainline.y2 + dy),
    };
  }
  if (next.internalLines) {
    next.internalLines = next.internalLines.map((il) => ({
      ...il,
      points: (il.points || []).map(shiftPt),
    }));
  }
  return next;
}

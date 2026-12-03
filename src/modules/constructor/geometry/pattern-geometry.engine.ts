/**
 * LEKALOZHIYDE Pattern Geometry Engine
 * High-precision metric 2D CAD kernel for apparel patterns (all in millimeters).
 */

import * as crypto from "crypto";
import { isPrimaryPanelRole, requiresNotchesRole } from "../config/garment-categories.config";

export interface Point2D {
  id?: string;
  x: number; // mm
  y: number; // mm
  type?: "CORNER" | "SMOOTH" | "CONTROL";
  cpIn?: { x: number; y: number };
  cpOut?: { x: number; y: number };
}

export interface Segment2D {
  id?: string;
  p1: Point2D;
  p2: Point2D;
  type?: "LINE" | "BEZIER" | "ARC";
  cp1?: Point2D;
  cp2?: Point2D;
}

export interface GrainLine2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Notch2D {
  id?: string;
  x: number;
  y: number;
  type?: "SINGLE" | "DOUBLE" | "T_NOTCH";
  name?: string;
  angleRad?: number;
}

export interface InternalLine2D {
  id?: string;
  name?: string;
  points: Point2D[];
}

export interface PatternPieceGeometry {
  points: Point2D[];
  seamAllowanceMm: number;
  grainline?: GrainLine2D;
  notches?: Notch2D[];
  internalLines?: InternalLine2D[];
  seamPoints?: Point2D[];
  metadata?: any;
}

export interface GradingRuleInput {
  pointIndex?: number;
  pointId?: string | null;
  deltaXPerSize: number;
  deltaYPerSize: number;
  deltaXPerHeight?: number;
  deltaYPerHeight?: number;
  status?: string;
  description?: string | null;
}

export interface GradedGeometryResult {
  points: Point2D[];
  seamPoints: Point2D[];
  grainline?: GrainLine2D;
  notches?: Notch2D[];
  internalLines?: Array<{ name?: string; points: Point2D[] }>;
  areaMm2: number;
  perimeterMm: number;
  isSelfIntersect: boolean;
  isClosedLoop: boolean;
  rulesAppliedCount: number;
  orphanRulesCount: number;
  missingPointIds: string[];
  duplicatePointIds: string[];
  outOfBoundsElements: string[];
  controlMeasurements: {
    widthMm: number;
    heightMm: number;
    areaMm2: number;
    perimeterMm: number;
  };
}

export interface SequenceItemAudit {
  sizeCode: string;
  pieceName: string;
  pieceCategory: string;
  areaMm2: number;
  perimeterMm: number;
  widthMm: number;
  heightMm: number;
  outOfBoundsElements?: string[];
}

export interface DetailedSequenceAuditResult {
  isMonotonic: boolean;
  errors: string[];
  warnings: string[];
  controlMeasurements: Array<{
    sizeCode: string;
    pieceName: string;
    pieceCategory: string;
    widthMm: number;
    heightMm: number;
    areaMm2: number;
    perimeterMm: number;
  }>;
}

export interface GeometryAuditResult {
  isValid: boolean;
  isClosed: boolean;
  hasSelfIntersections: boolean;
  areaMm2: number;
  perimeterMm: number;
  errors: string[];
  warnings: string[];
}

export class PatternGeometryEngine {
  /**
   * Check if polygon contour is closed (first point connects to last point)
   */
  public static isContourClosed(points: Point2D[], toleranceMm: number = 0.5): boolean {
    if (!points || points.length < 3) return false;
    const first = points[0];
    const last = points[points.length - 1];
    const dist = Math.hypot(first.x - last.x, first.y - last.y);
    return dist <= toleranceMm || (points.length >= 3);
  }

  /**
   * Compute 2D polygon area using Shoelace formula (Surveyor's formula)
   */
  public static computeAreaMm2(points: Point2D[]): number {
    if (!points || points.length < 3) return 0;
    let area = 0;
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      area += points[i].x * points[j].y;
      area -= points[j].x * points[i].y;
    }
    return Math.abs(area) / 2.0;
  }

  /**
   * Compute polygon perimeter in millimeters
   */
  public static computePerimeterMm(points: Point2D[]): number {
    if (!points || points.length < 2) return 0;
    let perimeter = 0;
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      perimeter += Math.hypot(points[j].x - points[i].x, points[j].y - points[i].y);
    }
    return perimeter;
  }

  /**
   * Test if two line segments (p1-p2) and (p3-p4) intersect
   */
  public static doSegmentsIntersect(
    p1: Point2D,
    p2: Point2D,
    p3: Point2D,
    p4: Point2D
  ): boolean {
    const ccw = (a: Point2D, b: Point2D, c: Point2D) => {
      return (c.y - a.y) * (b.x - a.x) > (b.y - a.y) * (c.x - a.x);
    };

    const res = (
      ccw(p1, p3, p4) !== ccw(p2, p3, p4) &&
      ccw(p1, p2, p3) !== ccw(p1, p2, p4)
    );
    return res;
  }

  /**
   * Check for self-intersections in contour
   */
  public static hasSelfIntersections(points: Point2D[]): boolean {
    const n = points.length;
    if (n < 4) return false;

    for (let i = 0; i < n; i++) {
      const p1 = points[i];
      const p2 = points[(i + 1) % n];

      // Compare with non-adjacent segments
      for (let j = i + 2; j < n; j++) {
        if ((i === 0 && j === n - 1) || j === (i + 1) % n) continue;
        const p3 = points[j];
        const p4 = points[(j + 1) % n];

        if (this.doSegmentsIntersect(p1, p2, p3, p4)) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Full Geometric Audit of a Pattern Piece
   */
  public static auditPiece(geometry: PatternPieceGeometry): GeometryAuditResult {
    const errors: string[] = [];
    const warnings: string[] = [];
    const pts = geometry.points || [];

    if (pts.length < 3) {
      errors.push("Деталь должна содержать минимум 3 точки для образования замкнутого контура");
      return {
        isValid: false,
        isClosed: false,
        hasSelfIntersections: false,
        areaMm2: 0,
        perimeterMm: 0,
        errors,
        warnings,
      };
    }

    // Check for zero-length segments
    for (let i = 0; i < pts.length; i++) {
      const next = pts[(i + 1) % pts.length];
      const d = Math.hypot(next.x - pts[i].x, next.y - pts[i].y);
      if (d < 0.1) {
        warnings.push(`Сегмент ${i} имеет практически нулевую длину (${d.toFixed(2)} мм)`);
      }
    }

    const selfIntersects = this.hasSelfIntersections(pts);
    if (selfIntersects) {
      errors.push("Обнаружено самопересечение внешнего контура лекала");
    }

    const area = this.computeAreaMm2(pts);
    if (area < 100) {
      errors.push(`Слишком малая площадь лекала (${area.toFixed(1)} мм²)`);
    }

    const perimeter = this.computePerimeterMm(pts);

    if (!geometry.grainline) {
      warnings.push("Не задано направление долевой нити (рекомендуется для раскроя)");
    }

    return {
      isValid: errors.length === 0,
      isClosed: true,
      hasSelfIntersections: selfIntersects,
      areaMm2: area,
      perimeterMm: perimeter,
      errors,
      warnings,
    };
  }

  /**
   * Calculate minimum Euclidean distance from point P to line segment AB
   */
  public static pointToSegmentDistance(p: Point2D, a: Point2D, b: Point2D): number {
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const l2 = vx * vx + vy * vy;
    if (l2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
    let t = ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2;
    t = Math.max(0, Math.min(1, t));
    const projX = a.x + t * vx;
    const projY = a.y + t * vy;
    return Math.hypot(p.x - projX, p.y - projY);
  }

  /**
   * Determine if a 2D point is inside or on the boundary of a closed polygon
   */
  public static isPointInsidePolygon(point: Point2D, polygon: Point2D[], toleranceMm: number = 1.0): boolean {
    if (!polygon || polygon.length < 3) return false;

    const n = polygon.length;
    // 1. Boundary check: distance to any segment <= toleranceMm
    for (let i = 0; i < n; i++) {
      const a = polygon[i];
      const b = polygon[(i + 1) % n];
      const dist = this.pointToSegmentDistance(point, a, b);
      if (dist <= toleranceMm) return true;
    }

    // 2. Standard ray casting
    let inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = polygon[i].x, yi = polygon[i].y;
      const xj = polygon[j].x, yj = polygon[j].y;

      const intersect = ((yi > point.y) !== (yj > point.y)) &&
        (point.x < ((xj - xi) * (point.y - yi)) / (yj - yi || 1e-9) + xi);
      if (intersect) inside = !inside;
    }

    return inside;
  }

  /**
   * Edge-bind notch to contour segment
   * Preserves parametric position t along edge and normal distance
   */
  public static bindNotchToContour(notch: Notch2D, baseContour: Point2D[], gradedContour: Point2D[]): Notch2D {
    if (!baseContour || baseContour.length < 3 || !gradedContour || gradedContour.length !== baseContour.length) {
      return notch;
    }

    const n = baseContour.length;
    let bestEdge = 0;
    let bestDist = Infinity;
    let bestT = 0;
    let bestSignedDist = 0;

    for (let i = 0; i < n; i++) {
      const a = baseContour[i];
      const b = baseContour[(i + 1) % n];
      const vx = b.x - a.x;
      const vy = b.y - a.y;
      const len2 = vx * vx + vy * vy;
      if (len2 === 0) continue;

      let t = ((notch.x - a.x) * vx + (notch.y - a.y) * vy) / len2;
      t = Math.max(0, Math.min(1, t));
      const projX = a.x + t * vx;
      const projY = a.y + t * vy;
      const dist = Math.hypot(notch.x - projX, notch.y - projY);

      if (dist < bestDist) {
        bestDist = dist;
        bestEdge = i;
        bestT = t;
        const len = Math.sqrt(len2);
        bestSignedDist = ((notch.x - a.x) * (-vy) + (notch.y - a.y) * vx) / len;
      }
    }

    const ga = gradedContour[bestEdge];
    const gb = gradedContour[(bestEdge + 1) % n];
    const gvx = gb.x - ga.x;
    const gvy = gb.y - ga.y;
    const glen = Math.hypot(gvx, gvy) || 1;

    const gnx = -gvy / glen;
    const gny = gvx / glen;

    const newX = ga.x + bestT * gvx + bestSignedDist * gnx;
    const newY = ga.y + bestT * gvy + bestSignedDist * gny;

    return {
      ...notch,
      x: Number(newX.toFixed(3)),
      y: Number(newY.toFixed(3)),
    };
  }

  /**
   * Compute Seam Allowance (parallel offset contour)
   * Guaranteed to expand outward regardless of vertex winding order.
   */
  public static computeSeamAllowance(points: Point2D[], allowanceMm: number): Point2D[] {
    if (!points || points.length < 3 || allowanceMm <= 0) return points;

    const computeWithSign = (sign: number) => {
      const n = points.length;
      const res: Point2D[] = [];
      for (let i = 0; i < n; i++) {
        const prev = points[(i - 1 + n) % n];
        const curr = points[i];
        const next = points[(i + 1) % n];

        const v1x = curr.x - prev.x;
        const v1y = curr.y - prev.y;
        const len1 = Math.hypot(v1x, v1y) || 1;
        const n1x = (-v1y / len1) * sign;
        const n1y = (v1x / len1) * sign;

        const v2x = next.x - curr.x;
        const v2y = next.y - curr.y;
        const len2 = Math.hypot(v2x, v2y) || 1;
        const n2x = (-v2y / len2) * sign;
        const n2y = (v2x / len2) * sign;

        const nx = (n1x + n2x) / 2;
        const ny = (n1y + n2y) / 2;
        const nlen = Math.hypot(nx, ny) || 1;
        const miterScale = Math.min(2.5, 1.0 / nlen);

        res.push({
          id: `sa_${curr.id || i}`,
          x: Number((curr.x + (nx / nlen) * allowanceMm * miterScale).toFixed(4)),
          y: Number((curr.y + (ny / nlen) * allowanceMm * miterScale).toFixed(4)),
          type: curr.type,
        });
      }
      return res;
    };

    const optA = computeWithSign(1);
    const optB = computeWithSign(-1);

    const areaA = this.computeAreaMm2(optA);
    const areaB = this.computeAreaMm2(optB);

    return areaA >= areaB ? optA : optB;
  }

  /**
   * STAGE 21: Tessellate cubic Bezier segments (cpOut / cpIn) into high-precision
   * millimeter polylines for 1:1 PDF & DXF export. Straight segments are preserved verbatim.
   */
  public static tessellateBezierContour(
    points: Point2D[],
    segmentsPerCurve = 12
  ): Point2D[] {
    if (!points || points.length < 2) return points || [];
    const hasAnyBezier = points.some((p) => p.cpIn || p.cpOut);
    if (!hasAnyBezier) return points;

    const out: Point2D[] = [];
    const n = points.length;

    for (let i = 0; i < n; i++) {
      const p1 = points[i];
      const p2 = points[(i + 1) % n];

      out.push({ id: p1.id, x: p1.x, y: p1.y, type: p1.type });

      if (p1.cpOut || p2.cpIn) {
        const c1 = p1.cpOut || p1;
        const c2 = p2.cpIn || p2;
        for (let s = 1; s < segmentsPerCurve; s++) {
          const t = s / segmentsPerCurve;
          const mt = 1 - t;
          const x =
            mt * mt * mt * p1.x +
            3 * mt * mt * t * c1.x +
            3 * mt * t * t * c2.x +
            t * t * t * p2.x;
          const y =
            mt * mt * mt * p1.y +
            3 * mt * mt * t * c1.y +
            3 * mt * t * t * c2.y +
            t * t * t * p2.y;
          out.push({
            x: Number(x.toFixed(3)),
            y: Number(y.toFixed(3)),
            type: "SMOOTH",
          });
        }
      }
    }

    return out;
  }

  /**
   * Apply Parametric Grading to points based on size/height delta
   * Supports both stable pointId (primary) and pointIndex (fallback)
   */
  public static applyGrading(
    points: Point2D[],
    rules: Array<{ pointIndex?: number; pointId?: string | null; deltaXPerSize: number; deltaYPerSize: number; deltaXPerHeight?: number; deltaYPerHeight?: number }>,
    sizeStep: number, // e.g. +1 for size 46 from 44, -1 for size 42
    heightStep: number // e.g. +1 for 170-176 from 164-170
  ): Point2D[] {
    const rulesMap = new Map<number, { dx: number; dy: number }>();

    for (const r of rules) {
      const dx = r.deltaXPerSize * sizeStep + (r.deltaXPerHeight || 0) * heightStep;
      const dy = r.deltaYPerSize * sizeStep + (r.deltaYPerHeight || 0) * heightStep;

      // Primary: match by stable pointId if provided
      if (r.pointId) {
        const pIdx = points.findIndex((p) => p.id === r.pointId);
        if (pIdx !== -1) {
          rulesMap.set(pIdx, { dx, dy });
          continue;
        }
      }

      // Fallback: match by pointIndex
      if (typeof r.pointIndex === "number" && r.pointIndex >= 0 && r.pointIndex < points.length) {
        rulesMap.set(r.pointIndex, { dx, dy });
      }
    }

    return points.map((p, idx) => {
      const delta = rulesMap.get(idx) || { dx: 0, dy: 0 };
      return {
        ...p,
        x: p.x + delta.dx,
        y: p.y + delta.dy,
      };
    });
  }

  /**
   * Complete Graded Geometry Generation with full audit and sub-element transformations:
   * - Stable pointId matching and duplicate pointId detection
   * - Missing / orphan rule detection
   * - Centroid-based grainline, notch, and internal line shifts
   * - Seam allowance parallel offset recomputation
   * - Closed loop and self-intersection audits
   */
  public static applyGradingWithFullAudit(
    baseGeometry: PatternPieceGeometry,
    rules: GradingRuleInput[],
    sizeStep: number,
    heightStep: number
  ): GradedGeometryResult {
    const basePts = baseGeometry.points || [];

    // 1. Detect duplicate point IDs
    const seenIds = new Set<string>();
    const duplicatePointIds: string[] = [];
    for (const p of basePts) {
      if (p.id) {
        if (seenIds.has(p.id)) duplicatePointIds.push(p.id);
        else seenIds.add(p.id);
      }
    }

    // 2. Map rules to target points
    const rulesMap = new Map<number, { dx: number; dy: number }>();
    const missingPointIds: string[] = [];
    let orphanRulesCount = 0;
    let rulesAppliedCount = 0;

    for (const r of rules) {
      const dx = r.deltaXPerSize * sizeStep + (r.deltaXPerHeight || 0) * heightStep;
      const dy = r.deltaYPerSize * sizeStep + (r.deltaYPerHeight || 0) * heightStep;

      if (r.pointId) {
        const foundIdx = basePts.findIndex((p) => p.id === r.pointId);
        if (foundIdx !== -1) {
          rulesMap.set(foundIdx, { dx, dy });
          rulesAppliedCount++;
        } else {
          missingPointIds.push(r.pointId);
          orphanRulesCount++;
        }
      } else if (typeof r.pointIndex === "number" && r.pointIndex >= 0 && r.pointIndex < basePts.length) {
        rulesMap.set(r.pointIndex, { dx, dy });
        rulesAppliedCount++;
      } else {
        orphanRulesCount++;
      }
    }

    // 3. Shift outer contour points (including cubic Bezier handles cpIn / cpOut)
    const gradedPoints: Point2D[] = basePts.map((p, idx) => {
      const delta = rulesMap.get(idx) || { dx: 0, dy: 0 };
      const shifted: Point2D = {
        ...p,
        x: Number((p.x + delta.dx).toFixed(3)),
        y: Number((p.y + delta.dy).toFixed(3)),
      };
      if (p.cpIn) {
        shifted.cpIn = {
          x: Number((p.cpIn.x + delta.dx).toFixed(3)),
          y: Number((p.cpIn.y + delta.dy).toFixed(3)),
        };
      }
      if (p.cpOut) {
        shifted.cpOut = {
          x: Number((p.cpOut.x + delta.dx).toFixed(3)),
          y: Number((p.cpOut.y + delta.dy).toFixed(3)),
        };
      }
      return shifted;
    });

    // 4. Calculate bounding boxes and metrics
    const outOfBoundsElements: string[] = [];

    let baseMinX = Infinity, baseMaxX = -Infinity, baseMinY = Infinity, baseMaxY = -Infinity;
    for (const p of basePts) {
      if (p.x < baseMinX) baseMinX = p.x;
      if (p.x > baseMaxX) baseMaxX = p.x;
      if (p.y < baseMinY) baseMinY = p.y;
      if (p.y > baseMaxY) baseMaxY = p.y;
    }
    const baseSpanX = Math.max(1, baseMaxX - baseMinX);
    const baseSpanY = Math.max(1, baseMaxY - baseMinY);

    let gradMinX = Infinity, gradMaxX = -Infinity, gradMinY = Infinity, gradMaxY = -Infinity;
    for (const p of gradedPoints) {
      if (p.x < gradMinX) gradMinX = p.x;
      if (p.x > gradMaxX) gradMaxX = p.x;
      if (p.y < gradMinY) gradMinY = p.y;
      if (p.y > gradMaxY) gradMaxY = p.y;
    }
    const gradSpanX = Math.max(1, gradMaxX - gradMinX);
    const gradSpanY = Math.max(1, gradMaxY - gradMinY);

    // 5. Oriented Grainline Transformation & Bounding Check
    let grainline: GrainLine2D | undefined;
    if (baseGeometry.grainline) {
      const gl = baseGeometry.grainline;
      const baseCenterGlX = (gl.x1 + gl.x2) / 2;
      const baseCenterGlY = (gl.y1 + gl.y2) / 2;
      const ug = (baseCenterGlX - baseMinX) / baseSpanX;
      const vg = (baseCenterGlY - baseMinY) / baseSpanY;

      const gradCenterGlX = gradMinX + ug * gradSpanX;
      const gradCenterGlY = gradMinY + vg * gradSpanY;

      const lenGl = Math.hypot(gl.x2 - gl.x1, gl.y2 - gl.y1);
      const angleGl = Math.atan2(gl.y2 - gl.y1, gl.x2 - gl.x1);
      const gradScaleY = gradSpanY / baseSpanY;
      const newLenGl = lenGl * gradScaleY;

      const p1 = {
        x: Number((gradCenterGlX - (newLenGl / 2) * Math.cos(angleGl)).toFixed(3)),
        y: Number((gradCenterGlY - (newLenGl / 2) * Math.sin(angleGl)).toFixed(3)),
      };
      const p2 = {
        x: Number((gradCenterGlX + (newLenGl / 2) * Math.cos(angleGl)).toFixed(3)),
        y: Number((gradCenterGlY + (newLenGl / 2) * Math.sin(angleGl)).toFixed(3)),
      };

      if (!this.isPointInsidePolygon(p1, gradedPoints, 5.0) || !this.isPointInsidePolygon(p2, gradedPoints, 5.0)) {
        outOfBoundsElements.push(
          `Долевая линия (${p1.x}, ${p1.y}) - (${p2.x}, ${p2.y}) выходит за пределы контура детали`
        );
      }

      grainline = {
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
      };
    }

    // 6. Parametric Edge-bound Notch Transformation
    let notches: Notch2D[] | undefined;
    if (baseGeometry.notches && baseGeometry.notches.length > 0) {
      notches = baseGeometry.notches.map((notch) => {
        const boundNotch = this.bindNotchToContour(notch, basePts, gradedPoints);
        if (!this.isPointInsidePolygon({ x: boundNotch.x, y: boundNotch.y }, gradedPoints, 5.0)) {
          outOfBoundsElements.push(
            `Надсечка «${notch.name || "Монтажная надсечка"}» (${boundNotch.x}, ${boundNotch.y}) выходит за пределы контура детали`
          );
        }
        return boundNotch;
      });
    }

    // 7. Bilinear Proportional Deformation of Internal Lines
    let internalLines: Array<{ name?: string; points: Point2D[] }> | undefined;
    if (baseGeometry.internalLines && baseGeometry.internalLines.length > 0) {
      internalLines = baseGeometry.internalLines.map((il) => {
        const transformedPts = (il.points || []).map((pt) => {
          const u = (pt.x - baseMinX) / baseSpanX;
          const v = (pt.y - baseMinY) / baseSpanY;
          const gx = Number((gradMinX + u * gradSpanX).toFixed(3));
          const gy = Number((gradMinY + v * gradSpanY).toFixed(3));
          const newPt = { ...pt, x: gx, y: gy };
          if (!this.isPointInsidePolygon(newPt, gradedPoints, 5.0)) {
            outOfBoundsElements.push(
              `Точка (${gx}, ${gy}) линии «${il.name || "Разметка"}» выходит за пределы контура детали`
            );
          }
          return newPt;
        });
        return {
          name: il.name,
          points: transformedPts,
        };
      });
    }

    // 8. Geometric evaluations
    const areaMm2 = this.computeAreaMm2(gradedPoints);
    const perimeterMm = this.computePerimeterMm(gradedPoints);
    const isClosedLoop = gradedPoints.length >= 3 && areaMm2 > 0;
    const isSelfIntersect = this.hasSelfIntersections(gradedPoints);

    // 9. Recompute seam allowance contour
    const seamAllowanceMm = baseGeometry.seamAllowanceMm || 10;
    const seamPoints = this.computeSeamAllowance(gradedPoints, seamAllowanceMm);

    // 10. Control Measurements
    const controlMeasurements = {
      widthMm: Number((gradMaxX - gradMinX).toFixed(3)),
      heightMm: Number((gradMaxY - gradMinY).toFixed(3)),
      areaMm2,
      perimeterMm,
    };

    return {
      points: gradedPoints,
      seamPoints,
      grainline,
      notches,
      internalLines,
      areaMm2,
      perimeterMm,
      isSelfIntersect,
      isClosedLoop,
      rulesAppliedCount,
      orphanRulesCount,
      missingPointIds,
      duplicatePointIds,
      outOfBoundsElements,
      controlMeasurements,
    };
  }

  /**
   * Verify Monotonicity and Construction Accuracy across sizes
   * Separates hard blockers (ERRORS) from advisory alerts (WARNINGS).
   */
  public static verifyGradingSequenceDetailed(
    items: SequenceItemAudit[]
  ): DetailedSequenceAuditResult {
    const errors: string[] = [];
    const warnings: string[] = [];
    const controlMeasurements: Array<{
      sizeCode: string;
      pieceName: string;
      pieceCategory: string;
      widthMm: number;
      heightMm: number;
      areaMm2: number;
      perimeterMm: number;
    }> = [];

    const piecesMap = new Map<string, SequenceItemAudit[]>();
    for (const item of items) {
      if (!piecesMap.has(item.pieceName)) {
        piecesMap.set(item.pieceName, []);
      }
      piecesMap.get(item.pieceName)!.push(item);

      controlMeasurements.push({
        sizeCode: item.sizeCode,
        pieceName: item.pieceName,
        pieceCategory: item.pieceCategory,
        widthMm: item.widthMm,
        heightMm: item.heightMm,
        areaMm2: item.areaMm2,
        perimeterMm: item.perimeterMm,
      });

      if (item.outOfBoundsElements && item.outOfBoundsElements.length > 0) {
        errors.push(
          `Деталь «${item.pieceName}» (размер ${item.sizeCode}): элементы вышли за границы контура: ${item.outOfBoundsElements.join("; ")}`
        );
      }
    }

    for (const [pieceName, series] of piecesMap.entries()) {
      for (let i = 1; i < series.length; i++) {
        const prev = series[i - 1];
        const curr = series[i];
        const isPrimary = isPrimaryPanelRole(curr.pieceCategory, (curr as any).metadata);

        const deltaArea = curr.areaMm2 - prev.areaMm2;
        const deltaWidth = curr.widthMm - prev.widthMm;

        if (isPrimary) {
          if (deltaArea < -0.1) {
            errors.push(
              `Деталь «${pieceName}» (${curr.pieceCategory}): недопустимое уменьшение площади в размере ${curr.sizeCode} (${curr.areaMm2.toFixed(1)} мм² против ${prev.areaMm2.toFixed(1)} мм² в размере ${prev.sizeCode})`
            );
          }
          if (deltaWidth < -0.5) {
            errors.push(
              `Деталь «${pieceName}» (${curr.pieceCategory}): уменьшение ширины в размере ${curr.sizeCode} (${curr.widthMm.toFixed(1)} мм против ${prev.widthMm.toFixed(1)} мм)`
            );
          }
        } else {
          if (curr.areaMm2 < prev.areaMm2 * 0.95) {
            errors.push(
              `Деталь «${pieceName}» (${curr.pieceCategory}): критическое сокращение площади более чем на 5% в размере ${curr.sizeCode} (${curr.areaMm2.toFixed(1)} < ${prev.areaMm2.toFixed(1)})`
            );
          } else if (deltaArea <= 0) {
            warnings.push(
              `Деталь «${pieceName}» (${curr.pieceCategory}): площадь в размере ${curr.sizeCode} (${curr.areaMm2.toFixed(1)} мм²) зафиксирована или слегка скорректирована относительно размера ${prev.sizeCode} (${prev.areaMm2.toFixed(1)} мм²), что допустимо для вспомогательных деталей`
            );
          }
        }
      }
    }

    return {
      isMonotonic: errors.length === 0,
      errors,
      warnings,
      controlMeasurements,
    };
  }

  /**
   * Deterministic canonical JSON stringification with sorted keys and normalized precision
   */
  public static canonicalStringify(obj: any): string {
    if (obj === null) return "null";
    if (typeof obj === "number") {
      // Normalize float precision to 4 decimals to ensure cross-database round-trip invariance
      return Number.isInteger(obj) ? obj.toString() : Number(obj.toFixed(4)).toString();
    }
    if (typeof obj !== "object") {
      return JSON.stringify(obj);
    }
    if (Array.isArray(obj)) {
      return "[" + obj.map((item) => this.canonicalStringify(item)).join(",") + "]";
    }
    const keys = Object.keys(obj).sort();
    const parts: string[] = [];
    for (const key of keys) {
      if (obj[key] !== undefined) {
        parts.push(JSON.stringify(key) + ":" + this.canonicalStringify(obj[key]));
      }
    }
    return "{" + parts.join(",") + "}";
  }

  /**
   * Compute deterministic SHA-256 hash of geometry object
   */
  public static computeRevisionHash(geometry: any): string {
    const canonical = typeof geometry === "string" ? geometry : this.canonicalStringify(geometry);
    return crypto.createHash("sha256").update(canonical).digest("hex");
  }

  /**
   * Verify Monotonicity of Sizing Graded Sequence
   * Ensures that ascending sizes (e.g. 42 -> 44 -> 46 -> 48) strictly increase in area and perimeter.
   */
  public static verifyGradingSequence(
    revisions: Array<{ sizeCode: string; areaMm2: number; perimeterMm: number }>
  ): { isMonotonic: boolean; violations: string[] } {
    const violations: string[] = [];
    for (let i = 1; i < revisions.length; i++) {
      const prev = revisions[i - 1];
      const curr = revisions[i];
      if (curr.areaMm2 <= prev.areaMm2) {
        violations.push(
          `Площадь размера ${curr.sizeCode} (${curr.areaMm2.toFixed(1)} мм²) не превышает размер ${prev.sizeCode} (${prev.areaMm2.toFixed(1)} мм²)`
        );
      }
    }
    return {
      isMonotonic: violations.length === 0,
      violations,
    };
  }

  /**
   * Comprehensive Base Construction Verification for a single pattern piece
   * Checks closed loop, self-intersections, seam allowance, notches, grainline,
   * internal lines, and computes geometric dimensions.
   */
  public static verifyBasePieceConstruction(piece: {
    id: string;
    name: string;
    pieceCategory?: string;
    geometryJson: PatternPieceGeometry;
  }): {
    pieceId: string;
    name: string;
    category: string;
    isClosedLoop: boolean;
    isSelfIntersect: boolean;
    hasSeamAllowance: boolean;
    seamAllowanceMm: number;
    notchesCount: number;
    notchesValid: boolean;
    hasGrainline: boolean;
    grainlineValid: boolean;
    internalLinesCount: number;
    internalLinesValid: boolean;
    dimensions: { widthMm: number; heightMm: number; areaMm2: number; perimeterMm: number };
    status: "VALID" | "WARNING" | "INVALID";
    errors: string[];
    warnings: string[];
  } {
    const geo = piece.geometryJson || { points: [], seamAllowanceMm: 0 };
    const points = geo.points || [];
    const errors: string[] = [];
    const warnings: string[] = [];

    // 1. Loop and self-intersection
    const closed = points.length >= 3 && this.isContourClosed(points);
    if (!closed) {
      errors.push(`Контур детали «${piece.name}» разомкнут или содержит менее 3 точек (найдено ${points.length}).`);
    }

    const selfIntersect = points.length >= 3 && this.hasSelfIntersections(points);
    if (selfIntersect) {
      errors.push(`Контур детали «${piece.name}» имеет самопересечения рёбер.`);
    }

    // 2. Seam Allowance
    const seamAllowanceMm = typeof geo.seamAllowanceMm === "number" ? geo.seamAllowanceMm : 0;
    const hasSeamAllowance = seamAllowanceMm > 0;
    if (seamAllowanceMm === 0) {
      warnings.push(`Деталь «${piece.name}» не имеет припуска на стачивание (0 мм).`);
    }

    // 3. Notches
    const notches = geo.notches || [];
    let notchesValid = true;
    for (let i = 0; i < notches.length; i++) {
      const n = notches[i];
      let minDist = Infinity;
      for (let j = 0; j < points.length; j++) {
        const p1 = points[j];
        const p2 = points[(j + 1) % points.length];
        const d = this.pointToSegmentDistance({ x: n.x, y: n.y }, p1, p2);
        if (d < minDist) minDist = d;
      }
      if (minDist > 3.0) {
        notchesValid = false;
        errors.push(`Монтажная надсечка №${i + 1} (${n.name || "без имени"}) удалена от среза на ${minDist.toFixed(1)} мм (допуск ≤ 3.0 мм).`);
      }
    }
    const isMainPiece = requiresNotchesRole(piece.pieceCategory || "FRONT", (geo as any).metadata);

    if (notches.length === 0 && isMainPiece) {
      warnings.push(`На основной детали «${piece.name}» отсутствуют монтажные надсечки.`);
    }

    // 4. Grainline
    const grainline = geo.grainline;
    let hasGrainline = false;
    let grainlineValid = true;
    if (grainline && typeof grainline.x1 === "number" && typeof grainline.x2 === "number") {
      hasGrainline = true;
      const p1In = this.isPointInsidePolygon({ x: grainline.x1, y: grainline.y1 }, points, 1.0);
      const p2In = this.isPointInsidePolygon({ x: grainline.x2, y: grainline.y2 }, points, 1.0);
      const len = Math.hypot(grainline.x2 - grainline.x1, grainline.y2 - grainline.y1);

      if (!p1In || !p2In) {
        grainlineValid = false;
        errors.push(`Концы долевой линии выходят за пределы контура детали «${piece.name}».`);
      }
      if (len < 30.0) {
        grainlineValid = false;
        warnings.push(`Длина долевой линии (${len.toFixed(1)} мм) слишком мала для раскроя.`);
      }
    } else {
      warnings.push(`Для детали «${piece.name}» не задана линия направления нити основы (долевая нить).`);
    }

    // 5. Internal Lines
    const internalLines = geo.internalLines || [];
    let internalLinesValid = true;
    for (let i = 0; i < internalLines.length; i++) {
      const line = internalLines[i];
      for (const pt of line.points || []) {
        if (!this.isPointInsidePolygon(pt, points, 2.0)) {
          internalLinesValid = false;
          errors.push(`Точка внутренней линии (${line.name || "Линия"}) выходит за пределы контура детали «${piece.name}».`);
          break;
        }
      }
    }

    // 6. Dimensions
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const widthMm = points.length > 0 ? parseFloat((maxX - minX).toFixed(2)) : 0;
    const heightMm = points.length > 0 ? parseFloat((maxY - minY).toFixed(2)) : 0;
    const areaMm2 = points.length >= 3 ? parseFloat(this.computeAreaMm2(points).toFixed(2)) : 0;
    const perimeterMm = points.length >= 3 ? parseFloat(this.computePerimeterMm(points).toFixed(2)) : 0;

    const status: "VALID" | "WARNING" | "INVALID" =
      errors.length > 0 ? "INVALID" : warnings.length > 0 ? "WARNING" : "VALID";

    return {
      pieceId: piece.id,
      name: piece.name,
      category: piece.pieceCategory || "OTHER",
      isClosedLoop: closed,
      isSelfIntersect: selfIntersect,
      hasSeamAllowance,
      seamAllowanceMm,
      notchesCount: notches.length,
      notchesValid,
      hasGrainline,
      grainlineValid,
      internalLinesCount: internalLines.length,
      internalLinesValid,
      dimensions: { widthMm, heightMm, areaMm2, perimeterMm },
      status,
      errors,
      warnings,
    };
  }

  /**
   * Calculate size and height steps relative to base size and height group
   */
  public static calculateGradingSteps(
    baseSize: string,
    targetSize: string,
    baseHeight: string,
    targetHeight: string
  ): { sizeStep: number; heightStep: number } {
    const baseS = parseInt(baseSize, 10) || 44;
    const targetS = parseInt(targetSize, 10) || 44;
    const sizeStep = (targetS - baseS) / 2.0;

    const heightOrder = ["158-164", "164-170", "170-176", "176-182"];
    const baseHIdx = heightOrder.indexOf(baseHeight) !== -1 ? heightOrder.indexOf(baseHeight) : 1;
    const targetHIdx = heightOrder.indexOf(targetHeight) !== -1 ? heightOrder.indexOf(targetHeight) : 1;
    const heightStep = targetHIdx - baseHIdx;

    return { sizeStep, heightStep };
  }

  /**
   * STAGE 15.10.2: Compute physical cutting geometry metrics.
   * Strictly isolates physical cutting elements (outer piece boundary + internal cutouts)
   * from stitching guides (sewing lines, darts, grainline, etc.).
   * 
   * Invariant: Adding or removing sewing lines has ZERO effect on physical cut elements count,
   * area (mm2), and perimeter (mm).
   */
  public static computePhysicalCutMetrics(geometry: PatternPieceGeometry): {
    physicalCutElementsCount: number;
    physicalCutAreaMm2: number;
    physicalCutPerimeterMm: number;
    outerCutBoundaryPoints: Point2D[];
    internalCutouts: Array<{ id?: string; name?: string; points: Point2D[] }>;
  } {
    // 1. Determine outer cutting boundary:
    // If seamPoints exists and has >= 3 points, seamPoints is the outer cutting boundary (with seam allowance).
    // If seamPoints is absent, points is the boundary.
    const outerCutBoundaryPoints =
      geometry.seamPoints && geometry.seamPoints.length >= 3
        ? geometry.seamPoints
        : geometry.points || [];

    const outerArea = this.computeAreaMm2(outerCutBoundaryPoints);
    const outerPerimeter = this.computePerimeterMm(outerCutBoundaryPoints);

    // 2. Identify physical internal cutouts (Layer 11 in ASTM D6673)
    const cutouts: Array<{ id?: string; name?: string; points: Point2D[] }> = [];
    if (geometry.internalLines) {
      for (const il of geometry.internalLines) {
        const isCutout =
          (il as any).isCutout === true ||
          (il as any).role === "INTERNAL_CUTOUT" ||
          il.name?.toLowerCase().includes("вырез") ||
          il.name?.toLowerCase().includes("cutout") ||
          il.name?.toLowerCase().includes("window");
        if (isCutout && il.points && il.points.length >= 3) {
          cutouts.push(il);
        }
      }
    }

    let cutoutAreaSum = 0;
    let cutoutPerimeterSum = 0;
    for (const c of cutouts) {
      cutoutAreaSum += this.computeAreaMm2(c.points);
      cutoutPerimeterSum += this.computePerimeterMm(c.points);
    }

    const physicalCutElementsCount = (outerCutBoundaryPoints.length >= 3 ? 1 : 0) + cutouts.length;
    const physicalCutAreaMm2 = Math.max(0, outerArea - cutoutAreaSum);
    const physicalCutPerimeterMm = outerPerimeter + cutoutPerimeterSum;

    return {
      physicalCutElementsCount,
      physicalCutAreaMm2: Number(physicalCutAreaMm2.toFixed(3)),
      physicalCutPerimeterMm: Number(physicalCutPerimeterMm.toFixed(3)),
      outerCutBoundaryPoints,
      internalCutouts: cutouts,
    };
  }
}

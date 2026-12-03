/**
 * Stage 23 — 2D Pattern -> 3D Cloth Mesh Builder
 * Converts 2D PatternPiece contours (mm) into a triangulated 3D cloth simulation mesh
 * with exact 2D rest lengths (meters), anatomical cylindrical placement around the
 * ParametricAvatarModel, structural stretch/shear/bending constraints, and seam stitching pairs.
 */

import { ParametricAvatarModel } from "./parametric-avatar.engine";

export type SimulationQuality = "LOW" | "MEDIUM" | "HIGH";

export interface InputPatternPiece {
  id: string;
  name: string;
  pieceCategory: string; // FRONT, BACK, WAISTBAND, SLEEVE, COLLAR, FACING, OTHER
  quantity?: number;
  isMirrored?: boolean;
  geometryJson: {
    points?: Array<{
      id?: string;
      x: number;
      y: number;
      type?: string;
      handleIn?: { x: number; y: number } | null;
      handleOut?: { x: number; y: number } | null;
    }>;
  };
}

export interface ClothVertexMetadata {
  pieceId: string;
  pieceName: string;
  pieceCategory: string;
  uMm: number;       // 2D pattern X (mm)
  vMm: number;       // 2D pattern Y (mm)
  normU: number;     // [0..1] across piece width
  normV: number;     // [0..1] top (0) to bottom (1)
  isTopEdge: boolean;
  isBottomEdge: boolean;
  isLeftEdge: boolean;
  isRightEdge: boolean;
  isPinnedInitially: boolean;
}

export interface DistanceConstraint {
  i: number;
  j: number;
  restLength: number; // meters, from true 2D pattern geometry
}

export interface SeamConstraint {
  i: number;
  j: number;
  initialDist: number;
  seamName: string;
}

export interface ClothMeshBuildResult {
  positions: Float64Array;       // length = vertexCount * 3 (meters)
  initialPositions: Float64Array;
  uvs: Float32Array;             // length = vertexCount * 2
  indices: number[];             // triangle indices
  vertexCount: number;
  triangleCount: number;
  vertexMeta: ClothVertexMetadata[];
  stretchConstraints: DistanceConstraint[];
  shearConstraints: DistanceConstraint[];
  bendConstraints: DistanceConstraint[];
  seamConstraints: SeamConstraint[];
  pieceSummaries: Array<{
    pieceId: string;
    pieceName: string;
    pieceCategory: string;
    vertexCount: number;
    triangleCount: number;
    widthMm: number;
    heightMm: number;
  }>;
  garmentWidthAtWaistMm: number;
  garmentWidthAtHipMm: number;
}

interface Pt2D {
  x: number;
  y: number;
}

const QUALITY_GRID_SPACING_MM: Record<SimulationQuality, number> = {
  LOW: 34,
  MEDIUM: 24,
  HIGH: 16,
};

const MAX_TOTAL_VERTICES = 3200;

export class ClothMeshBuilder {
  /**
   * Build a 3D triangulated cloth mesh from 2D pattern pieces and wrap it around the avatar.
   */
  public static build(
    pieces: InputPatternPiece[],
    avatar: ParametricAvatarModel,
    garmentCategory: string,
    quality: SimulationQuality = "MEDIUM"
  ): ClothMeshBuildResult {
    const validPieces = pieces.filter((p) => {
      const pts = p.geometryJson?.points || [];
      return pts.length >= 3;
    });

    if (validPieces.length === 0) {
      throw new Error("Нет валидных 2D-деталей с геометрией для построения 3D-сетки ткани");
    }

    // Filter out tiny auxiliary facings/pockets if we already have primary panels, to keep vertex budget focused
    const primaryPieces = validPieces.filter(
      (p) => !["FACING", "POCKET", "LINING"].includes((p.pieceCategory || "").toUpperCase())
    );
    const activePieces = primaryPieces.length > 0 ? primaryPieces : validPieces;

    // Estimate total area to ensure we stay under MAX_TOTAL_VERTICES
    let gridSpacingMm = QUALITY_GRID_SPACING_MM[quality] || 24;
    let totalEstimatedVerts = 0;
    for (const p of activePieces) {
      const poly = this.tessellateContour(p.geometryJson.points || []);
      const bbox = this.computeBBox(poly);
      const cols = Math.max(3, Math.ceil((bbox.maxX - bbox.minX) / gridSpacingMm) + 1);
      const rows = Math.max(3, Math.ceil((bbox.maxY - bbox.minY) / gridSpacingMm) + 1);
      totalEstimatedVerts += cols * rows;
    }
    if (totalEstimatedVerts > MAX_TOTAL_VERTICES) {
      const scaleUp = Math.sqrt(totalEstimatedVerts / MAX_TOTAL_VERTICES);
      gridSpacingMm = Math.ceil(gridSpacingMm * scaleUp);
    }

    const posList: number[] = [];
    const uvList: number[] = [];
    const indices: number[] = [];
    const vertexMeta: ClothVertexMetadata[] = [];
    const stretchMap = new Map<string, DistanceConstraint>();
    const shearMap = new Map<string, DistanceConstraint>();
    const pieceSummaries: ClothMeshBuildResult["pieceSummaries"] = [];

    // Track boundary edges per piece for automatic seam stitching
    interface PieceEdgeBuckets {
      pieceId: string;
      pieceName: string;
      category: string;
      leftVerts: Array<{ idx: number; normV: number }>;
      rightVerts: Array<{ idx: number; normV: number }>;
      topVerts: Array<{ idx: number; normU: number }>;
      widthMm: number;
      heightMm: number;
    }
    const pieceBuckets: PieceEdgeBuckets[] = [];

    const catUpper = (garmentCategory || "SKIRT").toUpperCase();
    const isLowerBody = catUpper.includes("SKIRT") || catUpper.includes("TROUSER") || catUpper.includes("PANT");
    const isTrousers = catUpper.includes("TROUSER") || catUpper.includes("PANT");
    const isFullLength = catUpper.includes("DRESS") || catUpper.includes("COAT") || catUpper.includes("OUTERWEAR");

    let frontWidthTotalMm = 0;
    let backWidthTotalMm = 0;

    for (let pIdx = 0; pIdx < activePieces.length; pIdx++) {
      const piece = activePieces[pIdx];
      const rawCat = (piece.pieceCategory || "OTHER").toUpperCase();
      const rawName = (piece.name || "").toUpperCase();
      const pCat =
        rawCat.includes("WAISTBAND") || rawName.includes("ПОЯС")
          ? "WAISTBAND"
          : rawCat.includes("SLEEVE") || rawName.includes("РУКАВ")
          ? "SLEEVE"
          : rawCat.includes("COLLAR") || rawName.includes("ВОРОТНИК")
          ? "COLLAR"
          : rawCat.includes("BACK") || rawName.includes("ЗАДН") || rawName.includes("СПИНК")
          ? "BACK"
          : rawCat.includes("FRONT") || rawName.includes("ПЕРЕД") || rawName.includes("ПОЛОЧК")
          ? "FRONT"
          : rawCat;
      const poly = this.tessellateContour(piece.geometryJson.points || []);
      const bbox = this.computeBBox(poly);
      const widthMm = Math.max(10, bbox.maxX - bbox.minX);
      const heightMm = Math.max(10, bbox.maxY - bbox.minY);

      if (pCat === "FRONT") frontWidthTotalMm += widthMm;
      if (pCat === "BACK") backWidthTotalMm += widthMm;

      // Skip waistband if too thin relative to grid, use finer rows for waistband
      const cols = Math.max(4, Math.min(28, Math.round(widthMm / gridSpacingMm) + 1));
      const rows = pCat === "WAISTBAND"
        ? 3
        : Math.max(5, Math.min(36, Math.round(heightMm / gridSpacingMm) + 1));

      const dx = widthMm / (cols - 1);
      const dy = heightMm / (rows - 1);

      const gridIdx: number[][] = Array.from({ length: rows }, () => new Array(cols).fill(-1));
      const pieceStartVert = vertexMeta.length;
      const pieceStartTri = indices.length / 3;

      const leftVerts: Array<{ idx: number; normV: number }> = [];
      const rightVerts: Array<{ idx: number; normV: number }> = [];
      const topVerts: Array<{ idx: number; normU: number }> = [];

      // Determine vertical span on avatar (in meters)
      const lm = avatar.landmarks;
      let topY = lm.waistY + 0.01;
      if (pCat === "WAISTBAND") {
        topY = lm.waistY + 0.025;
      } else if (pCat === "SLEEVE") {
        topY = lm.shoulderY - 0.01;
      } else if (pCat === "COLLAR") {
        topY = lm.neckBaseY + 0.02;
      } else if (!isLowerBody || isFullLength) {
        topY = lm.shoulderY + 0.005;
      } else {
        topY = lm.waistY + 0.01;
      }

      // Create interior + boundary grid vertices inside the 2D polygon
      for (let r = 0; r < rows; r++) {
        const yMm = bbox.minY + r * dy;
        const normV = r / Math.max(1, rows - 1); // 0 = top (minY in CAD coords), 1 = bottom (maxY)

        // Find horizontal intersection span of polygon at this scanline yMm
        const span = this.scanlineSpan(poly, yMm, bbox.minX, bbox.maxX);
        if (!span) continue;

        for (let c = 0; c < cols; c++) {
          const normU = c / Math.max(1, cols - 1);
          // Map column smoothly across the exact polygon scanline width so curved edges are preserved accurately!
          const xMm = span.minX + normU * (span.maxX - span.minX);

          const vIdx = vertexMeta.length;
          gridIdx[r][c] = vIdx;

          // Anatomical 3D placement around avatar
          const p3d = this.placePointOnAvatar(
            xMm, yMm, normU, normV, widthMm, heightMm,
            pCat, catUpper, isTrousers, pIdx, topY, avatar
          );

          posList.push(p3d.x, p3d.y, p3d.z);
          uvList.push(normU, 1 - normV);

          const isTop = r === 0;
          const isBottom = r === rows - 1;
          const isLeft = c === 0;
          const isRight = c === cols - 1;

          // Top edge of garment rests on waist/shoulders during initial seam pull
          const isPinnedInitially = isTop && (pCat === "WAISTBAND" || pCat === "FRONT" || pCat === "BACK" || pCat === "COLLAR");

          vertexMeta.push({
            pieceId: piece.id,
            pieceName: piece.name,
            pieceCategory: pCat,
            uMm: xMm,
            vMm: yMm,
            normU,
            normV,
            isTopEdge: isTop,
            isBottomEdge: isBottom,
            isLeftEdge: isLeft,
            isRightEdge: isRight,
            isPinnedInitially,
          });

          if (isLeft) leftVerts.push({ idx: vIdx, normV });
          if (isRight) rightVerts.push({ idx: vIdx, normV });
          if (isTop) topVerts.push({ idx: vIdx, normU });
        }
      }

      // Build triangles & 2D-calibrated stretch/shear constraints from grid quads
      const addEdge = (map: Map<string, DistanceConstraint>, a: number, b: number) => {
        if (a < 0 || b < 0 || a === b) return;
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        const key = `${lo}_${hi}`;
        if (map.has(key)) return;
        const ma = vertexMeta[lo];
        const mb = vertexMeta[hi];
        // True flat-fabric rest length in meters from 2D pattern coordinates!
        const restLength = Math.max(0.002, Math.hypot(ma.uMm - mb.uMm, ma.vMm - mb.vMm) / 1000.0);
        map.set(key, { i: lo, j: hi, restLength });
      };

      const flipWinding = pCat === "BACK";

      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const i00 = gridIdx[r][c];
          const i10 = gridIdx[r][c + 1];
          const i01 = gridIdx[r + 1][c];
          const i11 = gridIdx[r + 1][c + 1];
          if (i00 < 0 || i10 < 0 || i01 < 0 || i11 < 0) continue;

          if (flipWinding) {
            indices.push(i00, i10, i11);
            indices.push(i00, i11, i01);
          } else {
            indices.push(i00, i11, i10);
            indices.push(i00, i01, i11);
          }

          // Structural stretch edges (horizontal + vertical)
          addEdge(stretchMap, i00, i10);
          addEdge(stretchMap, i01, i11);
          addEdge(stretchMap, i00, i01);
          addEdge(stretchMap, i10, i11);

          // Diagonal shear edges
          addEdge(shearMap, i00, i11);
          addEdge(shearMap, i10, i01);
        }
      }

      pieceSummaries.push({
        pieceId: piece.id,
        pieceName: piece.name,
        pieceCategory: pCat,
        vertexCount: vertexMeta.length - pieceStartVert,
        triangleCount: indices.length / 3 - pieceStartTri,
        widthMm: Math.round(widthMm * 10) / 10,
        heightMm: Math.round(heightMm * 10) / 10,
      });

      pieceBuckets.push({
        pieceId: piece.id,
        pieceName: piece.name,
        category: pCat,
        leftVerts,
        rightVerts,
        topVerts,
        widthMm,
        heightMm,
      });
    }

    // Build bending constraints (opposite vertices of adjacent triangles sharing an interior edge)
    const bendConstraints = this.buildBendingConstraints(indices, vertexMeta);

    // Build automatic seam stitching constraints between FRONT & BACK side edges (and shoulders)
    const seamConstraints = this.buildSeamConstraints(pieceBuckets, posList, !isLowerBody || isFullLength);

    const positions = new Float64Array(posList);
    const initialPositions = new Float64Array(posList);

    const approxTotalGirthMm = frontWidthTotalMm + backWidthTotalMm;

    return {
      positions,
      initialPositions,
      uvs: new Float32Array(uvList),
      indices,
      vertexCount: vertexMeta.length,
      triangleCount: indices.length / 3,
      vertexMeta,
      stretchConstraints: Array.from(stretchMap.values()),
      shearConstraints: Array.from(shearMap.values()),
      bendConstraints,
      seamConstraints,
      pieceSummaries,
      garmentWidthAtWaistMm: approxTotalGirthMm > 0 ? approxTotalGirthMm : avatar.measurementsMm.waistHalfGirthMm * 2,
      garmentWidthAtHipMm: approxTotalGirthMm > 0 ? approxTotalGirthMm * 1.12 : avatar.measurementsMm.hipHalfGirthMm * 2,
    };
  }

  /**
   * Place a 2D pattern vertex anatomically around the 3D avatar surface with +14 mm clearance.
   */
  private static placePointOnAvatar(
    _xMm: number,
    _yMm: number,
    normU: number,
    normV: number,
    widthMm: number,
    heightMm: number,
    pieceCategory: string,
    _garmentCategory: string,
    isTrousers: boolean,
    pieceIndex: number,
    topY: number,
    avatar: ParametricAvatarModel
  ): { x: number; y: number; z: number } {
    const clearanceM = 0.014; // 14 mm initial offset outside skin
    const y = Math.max(0.06, topY - normV * (heightMm / 1000.0));
    const lm = avatar.landmarks;

    if (pieceCategory === "SLEEVE") {
      // Wrap sleeve around right or left arm capsule
      const side = pieceIndex % 2 === 0 ? 1 : -1;
      const armRad = (avatar.measurementsMm.upperArmGirthMm / 1000) / (2 * Math.PI) + clearanceM + 0.012;
      const angle = (normU - 0.5) * Math.PI * 1.65;
      const armTilt = (14 * Math.PI) / 180;
      const drop = normV * (heightMm / 1000.0);
      const centerX = side * (lm.shoulderHalfWidthM + 0.03 + Math.sin(armTilt) * drop);
      const centerY = lm.shoulderY - 0.02 - Math.cos(armTilt) * drop;
      return {
        x: centerX + Math.sin(angle) * armRad * side,
        y: Math.max(0.2, centerY),
        z: -0.008 + Math.cos(angle) * armRad,
      };
    }

    if (pieceCategory === "WAISTBAND") {
      // Wrap full waistband around waist circumference
      const angle = (normU - 0.5) * Math.PI * 1.92;
      const surf = avatar.sampleTorsoSurface(y, angle, clearanceM + 0.004);
      return { x: surf.x, y: surf.y, z: surf.z };
    }

    if (pieceCategory === "COLLAR") {
      const angle = (normU - 0.5) * Math.PI * 1.6;
      const surf = avatar.sampleTorsoSurface(y, angle, clearanceM + 0.006);
      return { x: surf.x, y: surf.y, z: surf.z };
    }

    if (isTrousers && y < lm.crotchY) {
      // Below crotch: wrap trouser leg around left/right leg
      const isBack = pieceCategory === "BACK";
      const legSide = (pieceIndex % 2 === 0) ? 1 : -1;
      const legCenterX = legSide * lm.legCenterOffsetX;
      const legRadius = Math.max(0.055, (widthMm / 1000) / Math.PI) + clearanceM * 0.5;
      const arc = (normU - 0.5) * Math.PI * 0.92;
      const angle = isBack ? Math.PI - arc : arc;
      return {
        x: legCenterX + Math.sin(angle) * legRadius,
        y,
        z: Math.cos(angle) * legRadius,
      };
    }

    // Standard torso / skirt / dress / bodice wrapping:
    // Front covers [-PI/2 .. +PI/2] around +Z; Back covers [PI/2 .. 3*PI/2] around -Z
    const isBack = pieceCategory === "BACK";
    const arcHalf = Math.min(Math.PI * 0.48, Math.max(Math.PI * 0.30, (widthMm / 1000) / (2 * Math.max(0.10, lm.hipRadiusX))));
    const localAngle = (normU - 0.5) * 2 * arcHalf;
    const angle = isBack ? Math.PI - localAngle : localAngle;

    const surf = avatar.sampleTorsoSurface(y, angle, clearanceM);
    return { x: surf.x, y: surf.y, z: surf.z };
  }

  private static buildBendingConstraints(
    indices: number[],
    vertexMeta: ClothVertexMetadata[]
  ): DistanceConstraint[] {
    // Map each undirected edge (u, v) -> list of opposite vertices
    const edgeOpposites = new Map<string, number[]>();
    for (let t = 0; t < indices.length; t += 3) {
      const a = indices[t];
      const b = indices[t + 1];
      const c = indices[t + 2];
      const pairs: [number, number, number][] = [
        [a, b, c],
        [b, c, a],
        [c, a, b],
      ];
      for (const [u, v, opp] of pairs) {
        const key = u < v ? `${u}_${v}` : `${v}_${u}`;
        const list = edgeOpposites.get(key);
        if (list) list.push(opp);
        else edgeOpposites.set(key, [opp]);
      }
    }

    const bend: DistanceConstraint[] = [];
    const seen = new Set<string>();
    for (const opps of edgeOpposites.values()) {
      if (opps.length === 2) {
        const i = opps[0];
        const j = opps[1];
        const key = i < j ? `${i}_${j}` : `${j}_${i}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const mi = vertexMeta[i];
        const mj = vertexMeta[j];
        const restLength = Math.max(0.004, Math.hypot(mi.uMm - mj.uMm, mi.vMm - mj.vMm) / 1000.0);
        bend.push({ i, j, restLength });
      }
    }
    return bend;
  }

  private static buildSeamConstraints(
    buckets: Array<{
      pieceId: string;
      pieceName: string;
      category: string;
      leftVerts: Array<{ idx: number; normV: number }>;
      rightVerts: Array<{ idx: number; normV: number }>;
      topVerts: Array<{ idx: number; normU: number }>;
    }>,
    posList: number[],
    stitchShoulders: boolean
  ): SeamConstraint[] {
    const seams: SeamConstraint[] = [];
    const fronts = buckets.filter((b) => b.category === "FRONT");
    const backs = buckets.filter((b) => b.category === "BACK");

    if (fronts.length === 0 || backs.length === 0) return seams;

    const front = fronts[0];
    const back = backs[0];

    const pairByNormV = (
      edgeA: Array<{ idx: number; normV: number }>,
      edgeB: Array<{ idx: number; normV: number }>,
      seamName: string
    ) => {
      if (edgeA.length === 0 || edgeB.length === 0) return;
      for (const va of edgeA) {
        let bestB = edgeB[0];
        let bestDiff = Math.abs(va.normV - bestB.normV);
        for (const vb of edgeB) {
          const d = Math.abs(va.normV - vb.normV);
          if (d < bestDiff) {
            bestDiff = d;
            bestB = vb;
          }
        }
        if (bestDiff <= 0.16) {
          const dist = Math.hypot(
            posList[va.idx * 3] - posList[bestB.idx * 3],
            posList[va.idx * 3 + 1] - posList[bestB.idx * 3 + 1],
            posList[va.idx * 3 + 2] - posList[bestB.idx * 3 + 2]
          );
          seams.push({ i: va.idx, j: bestB.idx, initialDist: dist, seamName });
        }
      }
    };

    // Front right (+X) <-> Back left (+X in mirrored back angle)
    // Front left (-X) <-> Back right (-X in mirrored back angle)
    pairByNormV(front.rightVerts, back.rightVerts, "right_side_seam");
    pairByNormV(front.leftVerts, back.leftVerts, "left_side_seam");

    // For upper-body / dress / outerwear: stitch shoulder edges (outer 35% of top edge on each side)
    if (stitchShoulders && front.topVerts.length >= 4 && back.topVerts.length >= 4) {
      for (const vf of front.topVerts) {
        if (vf.normU > 0.30 && vf.normU < 0.70) continue; // leave neckline open!
        let bestB = back.topVerts[0];
        let bestDiff = Math.abs(vf.normU - bestB.normU);
        for (const vb of back.topVerts) {
          const d = Math.abs(vf.normU - vb.normU);
          if (d < bestDiff) {
            bestDiff = d;
            bestB = vb;
          }
        }
        if (bestDiff <= 0.15) {
          const dist = Math.hypot(
            posList[vf.idx * 3] - posList[bestB.idx * 3],
            posList[vf.idx * 3 + 1] - posList[bestB.idx * 3 + 1],
            posList[vf.idx * 3 + 2] - posList[bestB.idx * 3 + 2]
          );
          seams.push({ i: vf.idx, j: bestB.idx, initialDist: dist, seamName: "shoulder_seam" });
        }
      }
    }

    return seams;
  }

  private static tessellateContour(
    points: Array<{
      x: number;
      y: number;
      type?: string;
      handleIn?: { x: number; y: number } | null;
      handleOut?: { x: number; y: number } | null;
    }>
  ): Pt2D[] {
    const out: Pt2D[] = [];
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const p0 = points[i];
      const p1 = points[(i + 1) % n];
      out.push({ x: p0.x, y: p0.y });
      if (p0.handleOut || p1.handleIn) {
        const c1 = p0.handleOut ? { x: p0.handleOut.x, y: p0.handleOut.y } : { x: p0.x, y: p0.y };
        const c2 = p1.handleIn ? { x: p1.handleIn.x, y: p1.handleIn.y } : { x: p1.x, y: p1.y };
        const steps = 6;
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          const mt = 1 - t;
          const x = mt * mt * mt * p0.x + 3 * mt * mt * t * c1.x + 3 * mt * t * t * c2.x + t * t * t * p1.x;
          const y = mt * mt * mt * p0.y + 3 * mt * mt * t * c1.y + 3 * mt * t * t * c2.y + t * t * t * p1.y;
          out.push({ x, y });
        }
      }
    }
    return out;
  }

  private static computeBBox(pts: Pt2D[]) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return { minX, minY, maxX, maxY };
  }

  private static scanlineSpan(
    poly: Pt2D[],
    y: number,
    fallbackMinX: number,
    fallbackMaxX: number
  ): { minX: number; maxX: number } | null {
    const xs: number[] = [];
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
        const t = (y - a.y) / (b.y - a.y);
        xs.push(a.x + t * (b.x - a.x));
      } else if (Math.abs(a.y - y) < 1e-4) {
        xs.push(a.x);
      }
    }
    if (xs.length >= 2) {
      xs.sort((u, v) => u - v);
      const minX = xs[0];
      const maxX = xs[xs.length - 1];
      if (maxX - minX >= 5) return { minX, maxX };
    }
    // Fallback for extreme top/bottom corner scanlines
    const spanW = Math.max(10, (fallbackMaxX - fallbackMinX) * 0.75);
    const mid = (fallbackMinX + fallbackMaxX) * 0.5;
    return { minX: mid - spanW * 0.5, maxX: mid + spanW * 0.5 };
  }
}

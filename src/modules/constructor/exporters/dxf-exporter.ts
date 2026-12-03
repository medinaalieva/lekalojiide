import {
  PatternGeometryEngine,
  PatternPieceGeometry,
  Point2D,
} from "../geometry/pattern-geometry.engine";
import { CadStandardProfileId } from "../importers/cad-profiles";

export interface DxfPieceExportData {
  name: string;
  category: string;
  quantity: number;
  size: string;
  geometry: PatternPieceGeometry;
}

export class DxfExporter {
  /**
   * Dispatch DXF generation according to requested standard profile
   */
  public static generateDxf(
    pieces: DxfPieceExportData[],
    profileId: CadStandardProfileId = "ANSI_AAMA_292A_LEGACY"
  ): string {
    if (profileId === "ASTM_D6673_10_LEGACY") {
      return this.generateAstmDxf(pieces);
    }
    return this.generateAamaDxf(pieces);
  }

  /**
   * Generate standard ASTM D6673-10 compliant DXF string
   * - Layer 1: Boundary Cut (Piece Boundary)
   * - Layer 4: V-Notch / Slit-Notch
   * - Layer 7: Grainline
   * - Layer 8: Internal Lines
   * - Layer 11: Internal Cutouts
   * - Layer 13: Drill Holes
   * - Layer 14: Sew Lines (Stitching guides - NOT physical cut!)
   * - Layer 15: Annotation Text
   * - NO Quality Validation curves (84-87) in cut geometry!
   */
  public static generateAstmDxf(pieces: DxfPieceExportData[]): string {
    const lines: string[] = [];

    // Header section
    lines.push("0", "SECTION");
    lines.push("2", "HEADER");
    lines.push("9", "$ACADVER");
    lines.push("1", "AC1009");
    lines.push("9", "$INSUNITS");
    lines.push("70", "4"); // 4 = Millimeters
    lines.push("0", "ENDSEC");

    // Tables section: ASTM D6673 layers
    lines.push("0", "SECTION");
    lines.push("2", "TABLES");
    lines.push("0", "TABLE");
    lines.push("2", "LAYER");
    lines.push("70", "8");

    this.addLayer(lines, "1", 7);  // Piece Boundary (Cut) - White/Black
    this.addLayer(lines, "4", 5);  // V-Notch / Slit-Notch - Blue
    this.addLayer(lines, "7", 3);  // Grainline - Green
    this.addLayer(lines, "8", 4);  // Internal Lines - Cyan
    this.addLayer(lines, "11", 6); // Internal Cutouts - Magenta
    this.addLayer(lines, "13", 2); // Drill Holes - Yellow
    this.addLayer(lines, "14", 1); // Sew Lines (Stitching guides) - Red
    this.addLayer(lines, "15", 7); // Annotation Text - White/Black

    lines.push("0", "ENDTAB");
    lines.push("0", "ENDSEC");

    // Entities section
    lines.push("0", "SECTION");
    lines.push("2", "ENTITIES");

    let offsetX = 0;
    for (const piece of pieces) {
      const pts = piece.geometry.points || [];
      if (pts.length < 3) continue;

      const allPiecePts = [...(piece.geometry.seamPoints || []), ...pts];
      const minPieceX = Math.min(...allPiecePts.map((p) => p.x));
      const maxPieceX = Math.max(...allPiecePts.map((p) => p.x));
      const pieceWidth = Math.max(50, maxPieceX - minPieceX);
      const localShiftX = offsetX - minPieceX;

      // 1. Layer 1: Piece Boundary Cut
      const cutPts = piece.geometry.seamPoints || pts;
      this.addPolyline(lines, cutPts, localShiftX, "1");

      // 2. Layer 14: Sew Lines (Finished stitching seam guide, distinct from cut!)
      this.addPolyline(lines, pts, localShiftX, "14");

      // 3. Layer 11: Internal Cutouts & Layer 8: Internal Lines
      if (piece.geometry.internalLines) {
        for (const il of piece.geometry.internalLines) {
          if (il.points && il.points.length >= 2) {
            const isCutout =
              (il as any).isCutout === true ||
              (il as any).role === "INTERNAL_CUTOUT" ||
              il.name?.toLowerCase().includes("вырез") ||
              il.name?.toLowerCase().includes("cutout");

            if (isCutout && il.points.length >= 3) {
              // Internal cutouts on Layer 11 (closed polyline)
              this.addPolyline(lines, il.points, localShiftX, "11");
            } else {
              // Open internal construction line on Layer 8
              lines.push("0", "POLYLINE");
              lines.push("8", "8");
              lines.push("66", "1");
              lines.push("70", "0");
              for (const pt of il.points) {
                lines.push("0", "VERTEX");
                lines.push("8", "8");
                lines.push("10", (pt.x + localShiftX).toFixed(2));
                lines.push("20", pt.y.toFixed(2));
                lines.push("30", "0.0");
              }
              lines.push("0", "SEQEND");
            }
          }
        }
      }

      // 4. Layer 7: Grainline
      if (piece.geometry.grainline) {
        const gl = piece.geometry.grainline;
        lines.push("0", "LINE");
        lines.push("8", "7"); // Layer 7 in ASTM
        lines.push("10", (gl.x1 + localShiftX).toFixed(2));
        lines.push("20", gl.y1.toFixed(2));
        lines.push("30", "0.0");
        lines.push("11", (gl.x2 + localShiftX).toFixed(2));
        lines.push("21", gl.y2.toFixed(2));
        lines.push("31", "0.0");
      }

      // 5. Layer 4: Notches
      if (piece.geometry.notches) {
        for (const notch of piece.geometry.notches) {
          lines.push("0", "POINT");
          lines.push("8", "4"); // Layer 4 in ASTM
          lines.push("10", (notch.x + localShiftX).toFixed(2));
          lines.push("20", notch.y.toFixed(2));
          lines.push("30", "0.0");
        }
      }

      // 6. Layer 15: Annotation Text
      const centerX = pts.reduce((s, p) => s + p.x, 0) / pts.length + localShiftX;
      const centerY = pts.reduce((s, p) => s + p.y, 0) / pts.length;

      lines.push("0", "TEXT");
      lines.push("8", "15"); // Layer 15 in ASTM
      lines.push("10", centerX.toFixed(2));
      lines.push("20", centerY.toFixed(2));
      lines.push("30", "0.0");
      lines.push("40", "15.0");
      lines.push("1", `${piece.name} | ${piece.size} | x${piece.quantity}`);

      offsetX += pieceWidth + 150.0;
    }

    lines.push("0", "ENDSEC");
    lines.push("0", "EOF");

    return lines.join("\n");
  }

  /**
   * Generate standard ANSI/AAMA 292 compliant DXF string
   */
  public static generateAamaDxf(pieces: DxfPieceExportData[]): string {
    const lines: string[] = [];

    // Header section
    lines.push("0", "SECTION");
    lines.push("2", "HEADER");
    lines.push("9", "$ACADVER");
    lines.push("1", "AC1009"); // AutoCAD R12 standard for apparel CAD
    lines.push("9", "$INSUNITS");
    lines.push("70", "4"); // 4 = Millimeters
    lines.push("0", "ENDSEC");

    // Tables section: Define standard apparel CAD layers
    lines.push("0", "SECTION");
    lines.push("2", "TABLES");
    lines.push("0", "TABLE");
    lines.push("2", "LAYER");
    lines.push("70", "6");

    // Layer 1: CUT (Border with seam allowance)
    this.addLayer(lines, "1", 7); // White/Black
    // Layer 2: SEW (Original seam line)
    this.addLayer(lines, "2", 1); // Red
    // Layer 8: GRAIN (Grainline)
    this.addLayer(lines, "8", 3); // Green
    // Layer 9: INTERNAL (Internal style lines, darts, pockets)
    this.addLayer(lines, "9", 4); // Cyan
    // Layer 11: NOTCH (Notches)
    this.addLayer(lines, "11", 5); // Blue
    // Layer 13: TEXT (Markings and piece names)
    this.addLayer(lines, "13", 2); // Yellow

    lines.push("0", "ENDTAB");
    lines.push("0", "ENDSEC");

    // Entities section
    lines.push("0", "SECTION");
    lines.push("2", "ENTITIES");

    let offsetX = 0;
    for (const piece of pieces) {
      const pts = piece.geometry.points || [];
      if (pts.length < 3) continue;

      const allPiecePts = [...(piece.geometry.seamPoints || []), ...pts];
      const minPieceX = Math.min(...allPiecePts.map((p) => p.x));
      const maxPieceX = Math.max(...allPiecePts.map((p) => p.x));
      const pieceWidth = Math.max(50, maxPieceX - minPieceX);
      const localShiftX = offsetX - minPieceX;

      // 1. Layer 2: SEW (Original net finished seam line)
      this.addPolyline(lines, pts, localShiftX, "2");

      // 2. Layer 1: CUT (Piece boundary cut with seam allowance)
      const cutPts = piece.geometry.seamPoints || pts;
      this.addPolyline(lines, cutPts, localShiftX, "1");

      // 3. Layer 8: GRAIN (Grainline)
      if (piece.geometry.grainline) {
        const gl = piece.geometry.grainline;
        lines.push("0", "LINE");
        lines.push("8", "8"); // Layer 8
        lines.push("10", (gl.x1 + localShiftX).toFixed(2));
        lines.push("20", gl.y1.toFixed(2));
        lines.push("30", "0.0");
        lines.push("11", (gl.x2 + localShiftX).toFixed(2));
        lines.push("21", gl.y2.toFixed(2));
        lines.push("31", "0.0");
      }

      // 4. Layer 11: NOTCHES
      if (piece.geometry.notches) {
        for (const notch of piece.geometry.notches) {
          lines.push("0", "POINT");
          lines.push("8", "11"); // Layer 11
          lines.push("10", (notch.x + localShiftX).toFixed(2));
          lines.push("20", notch.y.toFixed(2));
          lines.push("30", "0.0");
        }
      }

      // 5. Layer 9: INTERNAL LINES (Darts, pocket placements, cutouts)
      if (piece.geometry.internalLines) {
        for (const il of piece.geometry.internalLines) {
          if (il.points && il.points.length >= 2) {
            lines.push("0", "POLYLINE");
            lines.push("8", "9"); // Layer 9: Internal line
            lines.push("66", "1");
            lines.push("70", "0"); // Open polyline
            for (const pt of il.points) {
              lines.push("0", "VERTEX");
              lines.push("8", "9");
              lines.push("10", (pt.x + localShiftX).toFixed(2));
              lines.push("20", pt.y.toFixed(2));
              lines.push("30", "0.0");
            }
            lines.push("0", "SEQEND");
          }
        }
      }

      // 6. Layer 13: TEXT (Piece annotation)
      const centerX = pts.reduce((s, p) => s + p.x, 0) / pts.length + localShiftX;
      const centerY = pts.reduce((s, p) => s + p.y, 0) / pts.length;

      lines.push("0", "TEXT");
      lines.push("8", "13");
      lines.push("10", centerX.toFixed(2));
      lines.push("20", centerY.toFixed(2));
      lines.push("30", "0.0");
      lines.push("40", "15.0"); // Text height: 15mm
      lines.push("1", `${piece.name} | ${piece.size} | x${piece.quantity}`);

      offsetX += pieceWidth + 150.0;
    }

    lines.push("0", "ENDSEC");
    lines.push("0", "EOF");

    return lines.join("\n");
  }

  private static addLayer(lines: string[], name: string, color: number) {
    lines.push("0", "LAYER");
    lines.push("2", name);
    lines.push("70", "0");
    lines.push("62", color.toString());
    lines.push("6", "CONTINUOUS");
  }

  /**
   * STAGE 21: Generate Multi-Size ASTM D6673-10 DXF with dedicated layers per size
   * - Layer SIZE_<size>_CUT: Physical cut contour for <size>
   * - Layer SIZE_<size>_SEW: Finished sewing line guide for <size>
   * - Layer 4: Notches, Layer 7: Grainline, Layer 15: Piece & Size Labels
   */
  public static generateMultiSizeAstmDxf(
    pieceGroups: Array<{
      name: string;
      category: string;
      quantity: number;
      sizes: Array<{ sizeCode: string; geometry: PatternPieceGeometry }>;
    }>
  ): string {
    const lines: string[] = [];
    const allSizes = Array.from(
      new Set(pieceGroups.flatMap((g) => g.sizes.map((s) => s.sizeCode)))
    );

    lines.push("0", "SECTION");
    lines.push("2", "HEADER");
    lines.push("9", "$ACADVER");
    lines.push("1", "AC1009");
    lines.push("9", "$INSUNITS");
    lines.push("70", "4"); // Millimeters
    lines.push("0", "ENDSEC");

    lines.push("0", "SECTION");
    lines.push("2", "TABLES");
    lines.push("0", "TABLE");
    lines.push("2", "LAYER");
    lines.push("70", String(5 + allSizes.length * 2));

    this.addLayer(lines, "4", 5);
    this.addLayer(lines, "7", 3);
    this.addLayer(lines, "8", 4);
    this.addLayer(lines, "11", 6);
    this.addLayer(lines, "15", 7);

    allSizes.forEach((sz, idx) => {
      const colorCode = (idx % 7) + 1;
      this.addLayer(lines, `SIZE_${sz}_CUT`, colorCode);
      this.addLayer(lines, `SIZE_${sz}_SEW`, colorCode);
    });

    lines.push("0", "ENDTAB");
    lines.push("0", "ENDSEC");

    lines.push("0", "SECTION");
    lines.push("2", "ENTITIES");

    let offsetX = 0;
    for (const group of pieceGroups) {
      let minX = Infinity,
        maxX = -Infinity;
      for (const sz of group.sizes) {
        const pts = [...(sz.geometry.seamPoints || []), ...(sz.geometry.points || [])];
        for (const p of pts) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
        }
      }
      if (!isFinite(minX)) continue;
      const pieceWidth = Math.max(50, maxX - minX);
      const localShiftX = offsetX - minX;

      for (let sIdx = 0; sIdx < group.sizes.length; sIdx++) {
        const sz = group.sizes[sIdx];
        const pts = sz.geometry.points || [];
        if (pts.length < 3) continue;
        const cutPts = sz.geometry.seamPoints || pts;

        this.addPolyline(lines, cutPts, localShiftX, `SIZE_${sz.sizeCode}_CUT`);
        this.addPolyline(lines, pts, localShiftX, `SIZE_${sz.sizeCode}_SEW`);

        if (sz.geometry.notches) {
          for (const notch of sz.geometry.notches) {
            lines.push("0", "POINT");
            lines.push("8", "4");
            lines.push("10", (notch.x + localShiftX).toFixed(2));
            lines.push("20", notch.y.toFixed(2));
            lines.push("30", "0.0");
          }
        }

        if (sIdx === 0 && sz.geometry.grainline) {
          const gl = sz.geometry.grainline;
          lines.push("0", "LINE");
          lines.push("8", "7");
          lines.push("10", (gl.x1 + localShiftX).toFixed(2));
          lines.push("20", gl.y1.toFixed(2));
          lines.push("30", "0.0");
          lines.push("11", (gl.x2 + localShiftX).toFixed(2));
          lines.push("21", gl.y2.toFixed(2));
          lines.push("31", "0.0");
        }
      }

      const refPts = group.sizes[0]?.geometry.points || [];
      const cx =
        refPts.length > 0
          ? refPts.reduce((s, p) => s + p.x, 0) / refPts.length + localShiftX
          : localShiftX + 50;
      const cy =
        refPts.length > 0 ? refPts.reduce((s, p) => s + p.y, 0) / refPts.length : -100;

      lines.push("0", "TEXT");
      lines.push("8", "15");
      lines.push("10", cx.toFixed(2));
      lines.push("20", cy.toFixed(2));
      lines.push("30", "0.0");
      lines.push("40", "15.0");
      lines.push("1", `${group.name} | SIZES: ${allSizes.join(",")} | x${group.quantity}`);

      offsetX += pieceWidth + 150.0;
    }

    lines.push("0", "ENDSEC");
    lines.push("0", "EOF");
    return lines.join("\n");
  }

  private static addPolyline(lines: string[], points: Point2D[], offsetX: number, layer: string) {
    const tessellated = PatternGeometryEngine.tessellateBezierContour(points, 12);
    lines.push("0", "POLYLINE");
    lines.push("8", layer);
    lines.push("66", "1"); // Vertices follow
    lines.push("70", "1"); // Closed polyline

    for (const p of tessellated) {
      lines.push("0", "VERTEX");
      lines.push("8", layer);
      lines.push("10", (p.x + offsetX).toFixed(2));
      lines.push("20", p.y.toFixed(2));
      lines.push("30", "0.0");
    }

    lines.push("0", "SEQEND");
  }
}

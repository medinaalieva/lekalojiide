import { PatternPieceGeometry, Point2D } from "../geometry/pattern-geometry.engine";

export interface DxfPieceExportData {
  name: string;
  category: string;
  quantity: number;
  size: string;
  geometry: PatternPieceGeometry;
}

export class DxfExporter {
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

      // 1. Layer 2: SEW (Original seam line)
      this.addPolyline(lines, pts, offsetX, "2");

      // 2. Layer 1: CUT (Seam allowance line, if present)
      const cutPts = piece.geometry.seamPoints || pts;
      this.addPolyline(lines, cutPts, offsetX, "1");

      // 3. Layer 8: GRAIN (Grainline)
      if (piece.geometry.grainline) {
        const gl = piece.geometry.grainline;
        lines.push("0", "LINE");
        lines.push("8", "8"); // Layer 8
        lines.push("10", (gl.x1 + offsetX).toFixed(2));
        lines.push("20", gl.y1.toFixed(2));
        lines.push("30", "0.0");
        lines.push("11", (gl.x2 + offsetX).toFixed(2));
        lines.push("21", gl.y2.toFixed(2));
        lines.push("31", "0.0");
      }

      // 4. Layer 11: NOTCHES
      if (piece.geometry.notches) {
        for (const notch of piece.geometry.notches) {
          lines.push("0", "POINT");
          lines.push("8", "11"); // Layer 11
          lines.push("10", (notch.x + offsetX).toFixed(2));
          lines.push("20", notch.y.toFixed(2));
          lines.push("30", "0.0");
        }
      }

      // 5. Layer 9: INTERNAL LINES (Darts, pocket placements)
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
              lines.push("10", (pt.x + offsetX).toFixed(2));
              lines.push("20", pt.y.toFixed(2));
              lines.push("30", "0.0");
            }
            lines.push("0", "SEQEND");
          }
        }
      }

      // 6. Layer 13: TEXT (Piece annotation)
      const centerX = pts.reduce((s, p) => s + p.x, 0) / pts.length + offsetX;
      const centerY = pts.reduce((s, p) => s + p.y, 0) / pts.length;

      lines.push("0", "TEXT");
      lines.push("8", "13");
      lines.push("10", centerX.toFixed(2));
      lines.push("20", centerY.toFixed(2));
      lines.push("30", "0.0");
      lines.push("40", "15.0"); // Text height: 15mm
      lines.push("1", `${piece.name} | ${piece.size} | x${piece.quantity}`);

      // Advance offset for next piece
      const maxPieceX = Math.max(...pts.map((p) => p.x));
      offsetX += maxPieceX + 50.0; // 50mm spacing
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

  private static addPolyline(lines: string[], points: Point2D[], offsetX: number, layer: string) {
    lines.push("0", "POLYLINE");
    lines.push("8", layer);
    lines.push("66", "1"); // Vertices follow
    lines.push("70", "1"); // Closed polyline

    for (const p of points) {
      lines.push("0", "VERTEX");
      lines.push("8", layer);
      lines.push("10", (p.x + offsetX).toFixed(2));
      lines.push("20", p.y.toFixed(2));
      lines.push("30", "0.0");
    }

    lines.push("0", "SEQEND");
  }
}

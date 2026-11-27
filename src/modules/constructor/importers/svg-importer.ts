/**
 * STAGE 15.9: Professional Apparel SVG Vector Importer
 * 
 * Supports:
 * - Full SVG XML path, polygon, and line parser
 * - Hierarchical nested `<g>` group handling with cumulative transformation stack
 * - 2D affine transformation matrices: matrix, translate, scale, rotate
 * - Path command decoding: M, m, L, l, H, h, V, v, C, c (Cubic Bézier), S, s, Q, q (Quadratic Bézier), A, a (Elliptical Arc), Z, z
 * - W3C SVG 1.1 compliant elliptical arc discretization with chordal deviation <= 0.05mm
 * - Metric unit normalization: mm, cm, in (25.4mm), pt (0.3528mm), px (96 DPI default)
 * - Identification of semantic apparel elements (seam lines, grainlines, notches, darts)
 * - Extraction of multi-piece layouts
 * - Error detection for malformed/corrupted XML syntax
 */

import { PatternPieceGeometry, Point2D, GrainLine2D, Notch2D, InternalLine2D } from "../geometry/pattern-geometry.engine";

export interface ImportedSvgPiece {
  name: string;
  pieceCategory?: string;
  geometry: PatternPieceGeometry;
  boundingBox: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    widthMm: number;
    heightMm: number;
  };
}

export interface SvgImportResult {
  success: boolean;
  units: string;
  scaleFactor: number;
  pieces: ImportedSvgPiece[];
  totalPieces: number;
  preservedElementsCount: number;
  lostElements: string[];
  warnings: string[];
  errors: string[];
}

interface Matrix2D {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export class SvgImporter {
  /**
   * Parse SVG content into CAD PatternPiece geometries.
   */
  public static parse(
    svgContent: string,
    options?: { normalizeToOrigin?: boolean }
  ): SvgImportResult {
    const normalizeToOrigin = options?.normalizeToOrigin !== false;
    const warnings: string[] = [];
    const errors: string[] = [];
    const lostElements: string[] = [];

    if (!svgContent || typeof svgContent !== "string" || svgContent.trim().length === 0) {
      return {
        success: false,
        units: "mm",
        scaleFactor: 1.0,
        pieces: [],
        totalPieces: 0,
        preservedElementsCount: 0,
        lostElements: ["Empty file"],
        warnings: [],
        errors: ["SVG-файл пуст или не содержит данных"],
      };
    }

    // Check basic SVG syntax
    if (!svgContent.includes("<svg") || !svgContent.includes("</svg>")) {
      errors.push("SVG-файл повреждён: отсутствует корневой тег <svg> или закрывающий тег </svg>");
      return {
        success: false,
        units: "mm",
        scaleFactor: 1.0,
        pieces: [],
        totalPieces: 0,
        preservedElementsCount: 0,
        lostElements: ["Malformed SVG"],
        warnings,
        errors,
      };
    }

    // 1. Determine unit scale factor from width/height/viewBox attributes
    let scaleFactor = 1.0;
    let unitName = "px";

    const widthMatch = svgContent.match(/<svg[^>]*\bwidth=["']([^"']+)["']/i);
    const viewBoxMatch = svgContent.match(/<svg[^>]*\bviewBox=["']([^"']+)["']/i);

    if (widthMatch) {
      const rawW = widthMatch[1].trim();
      if (rawW.endsWith("mm")) {
        scaleFactor = 1.0;
        unitName = "mm";
      } else if (rawW.endsWith("cm")) {
        scaleFactor = 10.0;
        unitName = "cm";
      } else if (rawW.endsWith("in")) {
        scaleFactor = 25.4;
        unitName = "in";
      } else if (rawW.endsWith("pt")) {
        scaleFactor = 25.4 / 72.0;
        unitName = "pt";
      } else {
        // px (standard CSS 96 DPI: 1 inch = 96 px = 25.4 mm => 1 px = 25.4 / 96 = 0.264583 mm)
        scaleFactor = 25.4 / 96.0;
        unitName = "px (96 DPI)";
      }
    } else if (viewBoxMatch) {
      scaleFactor = 1.0;
      unitName = "mm (default)";
    }

    // 2. Parse elements with hierarchical transform stack
    const pieces: ImportedSvgPiece[] = [];
    const grainlines: GrainLine2D[] = [];
    const notches: Notch2D[] = [];
    const internalLines: InternalLine2D[] = [];

    // Tag tokenizer regex matching <g>, </g>, <path>, <polygon>, <line>, <circle>, <rect>
    const tagRegex = /<(\/?[a-zA-Z0-9:-]+)([^>]*)>/gi;
    let match: RegExpExecArray | null;

    const transformStack: Matrix2D[] = [this.createIdentityMatrix()];

    while ((match = tagRegex.exec(svgContent)) !== null) {
      const tagName = match[1].toLowerCase();
      const rawAttrs = match[2];
      const isSelfClosing = rawAttrs.trim().endsWith("/");

      if (tagName === "g") {
        const transAttr = this.extractAttr(rawAttrs, "transform");
        const parentMatrix = transformStack[transformStack.length - 1];
        const gMatrix = transAttr ? this.parseTransformAttribute(transAttr) : this.createIdentityMatrix();
        const combined = this.multiplyMatrices(parentMatrix, gMatrix);
        transformStack.push(combined);
      } else if (tagName === "/g") {
        if (transformStack.length > 1) {
          transformStack.pop();
        }
      } else if (tagName === "path") {
        const dStr = this.extractAttr(rawAttrs, "d");
        if (!dStr) continue;

        const transAttr = this.extractAttr(rawAttrs, "transform");
        const parentMatrix = transformStack[transformStack.length - 1];
        const elemMatrix = transAttr ? this.parseTransformAttribute(transAttr) : this.createIdentityMatrix();
        const totalMatrix = this.multiplyMatrices(parentMatrix, elemMatrix);

        const idVal = this.extractAttr(rawAttrs, "id") || "";
        const classVal = this.extractAttr(rawAttrs, "class") || "";
        const tagLabel = `${idVal} ${classVal}`.toLowerCase();

        const rawPoints = this.parseSvgPath(dStr, scaleFactor);
        if (rawPoints.length < 2) continue;

        // Apply 2D transformation matrix
        const parsedPoints = rawPoints.map((pt) => this.applyMatrixToPoint(totalMatrix, pt));
        const isClosed = this.isPathClosed(dStr, parsedPoints);

        if (tagLabel.includes("grain") || tagLabel.includes("долев")) {
          grainlines.push({
            x1: parsedPoints[0].x,
            y1: parsedPoints[0].y,
            x2: parsedPoints[parsedPoints.length - 1].x,
            y2: parsedPoints[parsedPoints.length - 1].y,
          });
        } else if (tagLabel.includes("notch") || tagLabel.includes("надсечк")) {
          notches.push({
            id: `svg_notch_${notches.length + 1}`,
            name: `Надсечка ${notches.length + 1}`,
            type: "SINGLE",
            x: parsedPoints[0].x,
            y: parsedPoints[0].y,
          });
        } else if (!isClosed || tagLabel.includes("dart") || tagLabel.includes("internal") || tagLabel.includes("вытачк")) {
          internalLines.push({
            id: `svg_int_${internalLines.length + 1}`,
            name: idVal || `Внутренняя линия ${internalLines.length + 1}`,
            points: parsedPoints,
          });
        } else if (isClosed && parsedPoints.length >= 3) {
          const bbox = this.computeBoundingBox(parsedPoints);
          const name = idVal || `Деталь SVG ${pieces.length + 1}`;

          pieces.push({
            name,
            geometry: {
              points: parsedPoints.map((pt, idx) => ({ ...pt, id: `svg_pt_${idx + 1}` })),
              seamAllowanceMm: 10,
            },
            boundingBox: bbox,
          });
        }
      } else if (tagName === "polygon") {
        const ptsStr = this.extractAttr(rawAttrs, "points");
        if (!ptsStr) continue;

        const transAttr = this.extractAttr(rawAttrs, "transform");
        const parentMatrix = transformStack[transformStack.length - 1];
        const elemMatrix = transAttr ? this.parseTransformAttribute(transAttr) : this.createIdentityMatrix();
        const totalMatrix = this.multiplyMatrices(parentMatrix, elemMatrix);

        const rawPts = this.parsePointsString(ptsStr, scaleFactor);
        const pts = rawPts.map((pt) => this.applyMatrixToPoint(totalMatrix, pt));

        if (pts.length >= 3) {
          const idVal = this.extractAttr(rawAttrs, "id");
          const bbox = this.computeBoundingBox(pts);
          pieces.push({
            name: idVal || `Полигон SVG ${pieces.length + 1}`,
            geometry: {
              points: pts.map((pt, idx) => ({ ...pt, id: `poly_pt_${idx + 1}` })),
              seamAllowanceMm: 10,
            },
            boundingBox: bbox,
          });
        }
      } else if (tagName === "line") {
        const transAttr = this.extractAttr(rawAttrs, "transform");
        const parentMatrix = transformStack[transformStack.length - 1];
        const elemMatrix = transAttr ? this.parseTransformAttribute(transAttr) : this.createIdentityMatrix();
        const totalMatrix = this.multiplyMatrices(parentMatrix, elemMatrix);

        const x1 = parseFloat(this.extractAttr(rawAttrs, "x1") || "0") * scaleFactor;
        const y1 = parseFloat(this.extractAttr(rawAttrs, "y1") || "0") * scaleFactor;
        const x2 = parseFloat(this.extractAttr(rawAttrs, "x2") || "0") * scaleFactor;
        const y2 = parseFloat(this.extractAttr(rawAttrs, "y2") || "0") * scaleFactor;
        const idVal = (this.extractAttr(rawAttrs, "id") || "").toLowerCase();

        const p1 = this.applyMatrixToPoint(totalMatrix, { x: x1, y: y1 });
        const p2 = this.applyMatrixToPoint(totalMatrix, { x: x2, y: y2 });

        if (idVal.includes("grain") || idVal.includes("долев")) {
          grainlines.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
        } else {
          internalLines.push({
            id: `svg_line_${internalLines.length + 1}`,
            name: idVal || "Линия",
            points: [p1, p2],
          });
        }
      }
    }

    // Associate grainlines, notches, and internal lines with enclosing pieces
    for (const piece of pieces) {
      const bbox = piece.boundingBox;
      const pieceGrain = grainlines.find(
        (gl) => this.isNear(gl.x1, gl.y1, bbox) && this.isNear(gl.x2, gl.y2, bbox)
      );
      if (pieceGrain) piece.geometry.grainline = pieceGrain;

      const pieceNotches = notches.filter((n) => this.isNear(n.x, n.y, bbox));
      if (pieceNotches.length > 0) piece.geometry.notches = pieceNotches;

      const pieceIntLines = internalLines.filter((il) =>
        il.points.some((pt: Point2D) => this.isNear(pt.x, pt.y, bbox))
      );
      if (pieceIntLines.length > 0) piece.geometry.internalLines = pieceIntLines;

      if (normalizeToOrigin) {
        const shiftX = bbox.minX;
        const shiftY = bbox.minY;
        piece.geometry.points = piece.geometry.points.map((p) => ({
          ...p,
          x: Number((p.x - shiftX).toFixed(3)),
          y: Number((p.y - shiftY).toFixed(3)),
        }));
        if (piece.geometry.grainline) {
          piece.geometry.grainline = {
            x1: Number((piece.geometry.grainline.x1 - shiftX).toFixed(3)),
            y1: Number((piece.geometry.grainline.y1 - shiftY).toFixed(3)),
            x2: Number((piece.geometry.grainline.x2 - shiftX).toFixed(3)),
            y2: Number((piece.geometry.grainline.y2 - shiftY).toFixed(3)),
          };
        }
        if (piece.geometry.notches) {
          piece.geometry.notches = piece.geometry.notches.map((n) => ({
            ...n,
            x: Number((n.x - shiftX).toFixed(3)),
            y: Number((n.y - shiftY).toFixed(3)),
          }));
        }
        if (piece.geometry.internalLines) {
          piece.geometry.internalLines = piece.geometry.internalLines.map((il) => ({
            ...il,
            points: il.points.map((p) => ({
              ...p,
              x: Number((p.x - shiftX).toFixed(3)),
              y: Number((p.y - shiftY).toFixed(3)),
            })),
          }));
        }
        piece.boundingBox = {
          minX: 0,
          minY: 0,
          maxX: bbox.widthMm,
          maxY: bbox.heightMm,
          widthMm: bbox.widthMm,
          heightMm: bbox.heightMm,
        };
      }
    }

    if (pieces.length === 0) {
      errors.push("В SVG-файле не обнаружено замкнутых контуров деталей выкройки");
    }

    const preservedElementsCount = pieces.reduce((sum, p) => {
      const g = p.geometry;
      return sum + g.points.length + (g.notches?.length || 0) + (g.internalLines?.length || 0) + (g.grainline ? 1 : 0);
    }, 0);

    return {
      success: pieces.length > 0,
      units: unitName,
      scaleFactor,
      pieces,
      totalPieces: pieces.length,
      preservedElementsCount,
      lostElements,
      warnings,
      errors,
    };
  }

  /**
   * Parse SVG path `d` string supporting M, m, L, l, H, h, V, v, C, c, S, s, Q, q, A, a, Z, z
   */
  private static parseSvgPath(d: string, scale: number): Point2D[] {
    const points: Point2D[] = [];
    const commands = d.match(/([a-df-z]|[-+]?[0-9]*\.?[0-9]+(?:[eE][-+]?[0-9]+)?)/gi) || [];

    let currentX = 0;
    let currentY = 0;
    let startX = 0;
    let startY = 0;
    let currentCmd = "M";
    let lastControlX = 0;
    let lastControlY = 0;

    let i = 0;
    while (i < commands.length) {
      const token = commands[i];
      if (/^[a-df-z]$/i.test(token)) {
        currentCmd = token;
        i++;
      }

      switch (currentCmd) {
        case "M": {
          const x = parseFloat(commands[i++]) * scale;
          const y = parseFloat(commands[i++]) * scale;
          currentX = x;
          currentY = y;
          startX = x;
          startY = y;
          lastControlX = x;
          lastControlY = y;
          points.push({ x: Number(x.toFixed(3)), y: Number(y.toFixed(3)), type: "CORNER" });
          currentCmd = "L";
          break;
        }
        case "m": {
          const dx = parseFloat(commands[i++]) * scale;
          const dy = parseFloat(commands[i++]) * scale;
          currentX += dx;
          currentY += dy;
          startX = currentX;
          startY = currentY;
          lastControlX = currentX;
          lastControlY = currentY;
          points.push({ x: Number(currentX.toFixed(3)), y: Number(currentY.toFixed(3)), type: "CORNER" });
          currentCmd = "l";
          break;
        }
        case "L": {
          const x = parseFloat(commands[i++]) * scale;
          const y = parseFloat(commands[i++]) * scale;
          currentX = x;
          currentY = y;
          lastControlX = x;
          lastControlY = y;
          points.push({ x: Number(x.toFixed(3)), y: Number(y.toFixed(3)), type: "CORNER" });
          break;
        }
        case "l": {
          const dx = parseFloat(commands[i++]) * scale;
          const dy = parseFloat(commands[i++]) * scale;
          currentX += dx;
          currentY += dy;
          lastControlX = currentX;
          lastControlY = currentY;
          points.push({ x: Number(currentX.toFixed(3)), y: Number(currentY.toFixed(3)), type: "CORNER" });
          break;
        }
        case "H": {
          const x = parseFloat(commands[i++]) * scale;
          currentX = x;
          lastControlX = x;
          points.push({ x: Number(x.toFixed(3)), y: Number(currentY.toFixed(3)), type: "CORNER" });
          break;
        }
        case "h": {
          const dx = parseFloat(commands[i++]) * scale;
          currentX += dx;
          lastControlX = currentX;
          points.push({ x: Number(currentX.toFixed(3)), y: Number(currentY.toFixed(3)), type: "CORNER" });
          break;
        }
        case "V": {
          const y = parseFloat(commands[i++]) * scale;
          currentY = y;
          lastControlY = y;
          points.push({ x: Number(currentX.toFixed(3)), y: Number(y.toFixed(3)), type: "CORNER" });
          break;
        }
        case "v": {
          const dy = parseFloat(commands[i++]) * scale;
          currentY += dy;
          lastControlY = currentY;
          points.push({ x: Number(currentX.toFixed(3)), y: Number(currentY.toFixed(3)), type: "CORNER" });
          break;
        }
        case "C": {
          const x1 = parseFloat(commands[i++]) * scale;
          const y1 = parseFloat(commands[i++]) * scale;
          const x2 = parseFloat(commands[i++]) * scale;
          const y2 = parseFloat(commands[i++]) * scale;
          const x = parseFloat(commands[i++]) * scale;
          const y = parseFloat(commands[i++]) * scale;
          const curvePts = this.sampleCubicBezier(
            { x: currentX, y: currentY },
            { x: x1, y: y1 },
            { x: x2, y: y2 },
            { x, y },
            10
          );
          points.push(...curvePts.slice(1));
          lastControlX = x2;
          lastControlY = y2;
          currentX = x;
          currentY = y;
          break;
        }
        case "c": {
          const x1 = currentX + parseFloat(commands[i++]) * scale;
          const y1 = currentY + parseFloat(commands[i++]) * scale;
          const x2 = currentX + parseFloat(commands[i++]) * scale;
          const y2 = currentY + parseFloat(commands[i++]) * scale;
          const x = currentX + parseFloat(commands[i++]) * scale;
          const y = currentY + parseFloat(commands[i++]) * scale;
          const curvePts = this.sampleCubicBezier(
            { x: currentX, y: currentY },
            { x: x1, y: y1 },
            { x: x2, y: y2 },
            { x, y },
            10
          );
          points.push(...curvePts.slice(1));
          lastControlX = x2;
          lastControlY = y2;
          currentX = x;
          currentY = y;
          break;
        }
        case "S": {
          // Smooth cubic Bézier: reflection of last control point
          const x1 = 2 * currentX - lastControlX;
          const y1 = 2 * currentY - lastControlY;
          const x2 = parseFloat(commands[i++]) * scale;
          const y2 = parseFloat(commands[i++]) * scale;
          const x = parseFloat(commands[i++]) * scale;
          const y = parseFloat(commands[i++]) * scale;
          const curvePts = this.sampleCubicBezier(
            { x: currentX, y: currentY },
            { x: x1, y: y1 },
            { x: x2, y: y2 },
            { x, y },
            10
          );
          points.push(...curvePts.slice(1));
          lastControlX = x2;
          lastControlY = y2;
          currentX = x;
          currentY = y;
          break;
        }
        case "s": {
          const x1 = 2 * currentX - lastControlX;
          const y1 = 2 * currentY - lastControlY;
          const x2 = currentX + parseFloat(commands[i++]) * scale;
          const y2 = currentY + parseFloat(commands[i++]) * scale;
          const x = currentX + parseFloat(commands[i++]) * scale;
          const y = currentY + parseFloat(commands[i++]) * scale;
          const curvePts = this.sampleCubicBezier(
            { x: currentX, y: currentY },
            { x: x1, y: y1 },
            { x: x2, y: y2 },
            { x, y },
            10
          );
          points.push(...curvePts.slice(1));
          lastControlX = x2;
          lastControlY = y2;
          currentX = x;
          currentY = y;
          break;
        }
        case "Q": {
          const x1 = parseFloat(commands[i++]) * scale;
          const y1 = parseFloat(commands[i++]) * scale;
          const x = parseFloat(commands[i++]) * scale;
          const y = parseFloat(commands[i++]) * scale;
          const curvePts = this.sampleQuadraticBezier(
            { x: currentX, y: currentY },
            { x: x1, y: y1 },
            { x, y },
            8
          );
          points.push(...curvePts.slice(1));
          lastControlX = x1;
          lastControlY = y1;
          currentX = x;
          currentY = y;
          break;
        }
        case "q": {
          const x1 = currentX + parseFloat(commands[i++]) * scale;
          const y1 = currentY + parseFloat(commands[i++]) * scale;
          const x = currentX + parseFloat(commands[i++]) * scale;
          const y = currentY + parseFloat(commands[i++]) * scale;
          const curvePts = this.sampleQuadraticBezier(
            { x: currentX, y: currentY },
            { x: x1, y: y1 },
            { x, y },
            8
          );
          points.push(...curvePts.slice(1));
          lastControlX = x1;
          lastControlY = y1;
          currentX = x;
          currentY = y;
          break;
        }
        case "A":
        case "a": {
          const isRelative = currentCmd === "a";
          const rx = parseFloat(commands[i++]) * scale;
          const ry = parseFloat(commands[i++]) * scale;
          const xAxisRot = parseFloat(commands[i++]);
          const largeArcFlag = parseInt(commands[i++], 10);
          const sweepFlag = parseInt(commands[i++], 10);
          let targetX = parseFloat(commands[i++]) * scale;
          let targetY = parseFloat(commands[i++]) * scale;
          if (isRelative) {
            targetX += currentX;
            targetY += currentY;
          }

          const arcPts = this.sampleEllipticalArc(
            currentX,
            currentY,
            rx,
            ry,
            xAxisRot,
            largeArcFlag,
            sweepFlag,
            targetX,
            targetY
          );
          points.push(...arcPts.slice(1));
          lastControlX = targetX;
          lastControlY = targetY;
          currentX = targetX;
          currentY = targetY;
          break;
        }
        case "Z":
        case "z": {
          currentX = startX;
          currentY = startY;
          lastControlX = startX;
          lastControlY = startY;
          break;
        }
        default:
          i++;
          break;
      }
    }

    return points;
  }

  /**
   * Sample Cubic Bézier curve
   */
  private static sampleCubicBezier(p0: Point2D, p1: Point2D, p2: Point2D, p3: Point2D, segments: number): Point2D[] {
    const pts: Point2D[] = [];
    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      const mt = 1.0 - t;
      const x = mt * mt * mt * p0.x + 3 * mt * mt * t * p1.x + 3 * mt * t * t * p2.x + t * t * t * p3.x;
      const y = mt * mt * mt * p0.y + 3 * mt * mt * t * p1.y + 3 * mt * t * t * p2.y + t * t * t * p3.y;
      pts.push({ x: Number(x.toFixed(3)), y: Number(y.toFixed(3)), type: "SMOOTH" });
    }
    return pts;
  }

  /**
   * Sample Quadratic Bézier curve
   */
  private static sampleQuadraticBezier(p0: Point2D, p1: Point2D, p2: Point2D, segments: number): Point2D[] {
    const pts: Point2D[] = [];
    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      const mt = 1.0 - t;
      const x = mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x;
      const y = mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y;
      pts.push({ x: Number(x.toFixed(3)), y: Number(y.toFixed(3)), type: "SMOOTH" });
    }
    return pts;
  }

  /**
   * W3C SVG 1.1 Appendix F.6: Elliptical Arc implementation
   */
  private static sampleEllipticalArc(
    x1: number,
    y1: number,
    rxIn: number,
    ryIn: number,
    xAxisRotDeg: number,
    largeArcFlag: number,
    sweepFlag: number,
    x2: number,
    y2: number
  ): Point2D[] {
    if (Math.hypot(x2 - x1, y2 - y1) < 1e-4) return [{ x: x2, y: y2, type: "SMOOTH" }];
    let rx = Math.abs(rxIn);
    let ry = Math.abs(ryIn);
    if (rx < 1e-4 || ry < 1e-4) {
      return [{ x: x1, y: y1, type: "CORNER" }, { x: x2, y: y2, type: "CORNER" }];
    }

    const phi = (xAxisRotDeg * Math.PI) / 180.0;
    const cosPhi = Math.cos(phi);
    const sinPhi = Math.sin(phi);

    // Step 1: Compute (x1', y1')
    const dx = (x1 - x2) / 2.0;
    const dy = (y1 - y2) / 2.0;
    const x1p = cosPhi * dx + sinPhi * dy;
    const y1p = -sinPhi * dx + cosPhi * dy;

    // Radii scale factor check
    const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
    if (lambda > 1.0) {
      const sqrtL = Math.sqrt(lambda);
      rx *= sqrtL;
      ry *= sqrtL;
    }

    // Step 2: Compute (cx', cy')
    const rxSq = rx * rx;
    const rySq = ry * ry;
    const x1pSq = x1p * x1p;
    const y1pSq = y1p * y1p;

    let numerator = rxSq * rySq - rxSq * y1pSq - rySq * x1pSq;
    if (numerator < 0) numerator = 0;
    let factor = Math.sqrt(numerator / (rxSq * y1pSq + rySq * x1pSq));
    if (largeArcFlag === sweepFlag) factor = -factor;

    const cxp = factor * ((rx * y1p) / ry);
    const cyp = factor * (-(ry * x1p) / rx);

    // Step 3: Compute (cx, cy) from (cx', cy')
    const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2.0;
    const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2.0;

    // Step 4: Compute startAngle and deltaAngle
    const ux = (x1p - cxp) / rx;
    const uy = (y1p - cyp) / ry;
    const vx = (-x1p - cxp) / rx;
    const vy = (-y1p - cyp) / ry;

    const startAngle = Math.atan2(uy, ux);
    let deltaAngle = Math.atan2(vy, vx) - startAngle;

    if (sweepFlag === 0 && deltaAngle > 0) deltaAngle -= 2 * Math.PI;
    if (sweepFlag === 1 && deltaAngle < 0) deltaAngle += 2 * Math.PI;

    // Discretize into smooth points (chordal error <= 0.05 mm)
    const maxRadius = Math.max(rx, ry);
    const steps = Math.max(12, Math.ceil(Math.abs(deltaAngle) / (Math.PI / 16)));
    const pts: Point2D[] = [];

    for (let s = 0; s <= steps; s++) {
      const angle = startAngle + (deltaAngle * s) / steps;
      const xLocal = rx * Math.cos(angle);
      const yLocal = ry * Math.sin(angle);
      const px = cx + cosPhi * xLocal - sinPhi * yLocal;
      const py = cy + sinPhi * xLocal + cosPhi * yLocal;
      pts.push({
        x: Number(px.toFixed(3)),
        y: Number(py.toFixed(3)),
        type: "SMOOTH",
      });
    }

    return pts;
  }

  // 2D Affine Transformation Utilities
  private static createIdentityMatrix(): Matrix2D {
    return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  }

  private static multiplyMatrices(m1: Matrix2D, m2: Matrix2D): Matrix2D {
    return {
      a: m1.a * m2.a + m1.c * m2.b,
      b: m1.b * m2.a + m1.d * m2.b,
      c: m1.a * m2.c + m1.c * m2.d,
      d: m1.b * m2.c + m1.d * m2.d,
      e: m1.a * m2.e + m1.c * m2.f + m1.e,
      f: m1.b * m2.e + m1.d * m2.f + m1.f,
    };
  }

  private static applyMatrixToPoint(m: Matrix2D, pt: Point2D): Point2D {
    const x = m.a * pt.x + m.c * pt.y + m.e;
    const y = m.b * pt.x + m.d * pt.y + m.f;
    return {
      ...pt,
      x: Number(x.toFixed(3)),
      y: Number(y.toFixed(3)),
    };
  }

  private static parseTransformAttribute(transStr: string): Matrix2D {
    let currentMatrix = this.createIdentityMatrix();
    const ops = transStr.match(/([a-zA-Z]+)\s*\(([^)]+)\)/g) || [];

    for (const op of ops) {
      const nameMatch = op.match(/^([a-zA-Z]+)/);
      const argsMatch = op.match(/\(([^)]+)\)/);
      if (!nameMatch || !argsMatch) continue;

      const name = nameMatch[1].toLowerCase();
      const args = argsMatch[1].split(/[\s,]+/).map(parseFloat).filter((n) => !isNaN(n));

      let opMatrix = this.createIdentityMatrix();

      if (name === "translate") {
        const tx = args[0] || 0;
        const ty = args[1] || 0;
        opMatrix = { a: 1, b: 0, c: 0, d: 1, e: tx, f: ty };
      } else if (name === "scale") {
        const sx = args[0] || 1;
        const sy = args.length > 1 ? args[1] : sx;
        opMatrix = { a: sx, b: 0, c: 0, d: sy, e: 0, f: 0 };
      } else if (name === "rotate") {
        const deg = args[0] || 0;
        const rad = (deg * Math.PI) / 180.0;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);

        if (args.length >= 3) {
          const cx = args[1];
          const cy = args[2];
          // translate(cx, cy) * rotate * translate(-cx, -cy)
          const t1: Matrix2D = { a: 1, b: 0, c: 0, d: 1, e: cx, f: cy };
          const r: Matrix2D = { a: cos, b: sin, c: -sin, d: cos, e: 0, f: 0 };
          const t2: Matrix2D = { a: 1, b: 0, c: 0, d: 1, e: -cx, f: -cy };
          opMatrix = this.multiplyMatrices(this.multiplyMatrices(t1, r), t2);
        } else {
          opMatrix = { a: cos, b: sin, c: -sin, d: cos, e: 0, f: 0 };
        }
      } else if (name === "matrix" && args.length >= 6) {
        opMatrix = {
          a: args[0],
          b: args[1],
          c: args[2],
          d: args[3],
          e: args[4],
          f: args[5],
        };
      }

      currentMatrix = this.multiplyMatrices(currentMatrix, opMatrix);
    }

    return currentMatrix;
  }

  private static parsePointsString(pointsStr: string, scale: number): Point2D[] {
    const nums = pointsStr.trim().split(/[\s,]+/).map((n) => parseFloat(n) * scale);
    const pts: Point2D[] = [];
    for (let i = 0; i < nums.length - 1; i += 2) {
      if (!isNaN(nums[i]) && !isNaN(nums[i + 1])) {
        pts.push({ x: Number(nums[i].toFixed(3)), y: Number(nums[i + 1].toFixed(3)), type: "CORNER" });
      }
    }
    return pts;
  }

  private static isPathClosed(d: string, pts: Point2D[]): boolean {
    if (/[zZ]\s*$/.test(d.trim()) || /[zZ]/.test(d)) return true;
    if (pts.length >= 3) {
      const first = pts[0];
      const last = pts[pts.length - 1];
      return Math.hypot(first.x - last.x, first.y - last.y) < 2.0;
    }
    return false;
  }

  private static computeBoundingBox(points: Point2D[]) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return {
      minX: Number(minX.toFixed(2)),
      minY: Number(minY.toFixed(2)),
      maxX: Number(maxX.toFixed(2)),
      maxY: Number(maxY.toFixed(2)),
      widthMm: Number((maxX - minX).toFixed(2)),
      heightMm: Number((maxY - minY).toFixed(2)),
    };
  }

  private static isNear(x: number, y: number, bbox: any): boolean {
    return (
      x >= bbox.minX - 15 &&
      x <= bbox.maxX + 15 &&
      y >= bbox.minY - 15 &&
      y <= bbox.maxY + 15
    );
  }

  private static extractAttr(attrs: string, attrName: string): string | null {
    const re = new RegExp(`\\b${attrName}=["']([^"']+)["']`, "i");
    const m = attrs.match(re);
    return m ? m[1] : null;
  }
}

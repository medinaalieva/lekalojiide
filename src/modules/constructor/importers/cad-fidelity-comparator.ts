/**
 * STAGE 15.8: CAD Geometric Fidelity Comparator
 * 
 * Verifies exact preservation of metric dimensions, contours, notches,
 * darts, grainlines, and area between original CAD geometry and imported/exported files.
 */

import { PatternPieceGeometry, PatternGeometryEngine, Point2D } from "../geometry/pattern-geometry.engine";

export interface FidelityComparisonResult {
  isFidelityPreserved: boolean;
  verdict: "IDENTICAL" | "NEGLIGIBLE_DISCRETIZATION_DELTA" | "GEOMETRIC_DEVIATION_DETECTED";
  vertexCount: { original: number; compared: number; diff: number };
  maxCoordinateDeviationMm: number;
  areaComparison: {
    originalMm2: number;
    comparedMm2: number;
    deltaMm2: number;
    deltaPercentage: number;
  };
  perimeterComparison: {
    originalMm: number;
    comparedMm: number;
    deltaMm: number;
    deltaPercentage: number;
  };
  dimensionsComparison: {
    originalWidthMm: number;
    comparedWidthMm: number;
    deltaWidthMm: number;
    originalHeightMm: number;
    comparedHeightMm: number;
    deltaHeightMm: number;
  };
  notchesPreserved: { original: number; compared: number; diff: number };
  internalLinesPreserved: { original: number; compared: number; diff: number };
  grainlinePreserved: boolean;
  deviations: string[];
}

export class CadFidelityComparator {
  /**
   * Compare two piece geometries for mathematical fidelity.
   */
  public static compare(
    original: PatternPieceGeometry,
    compared: PatternPieceGeometry,
    toleranceMm: number = 0.1
  ): FidelityComparisonResult {
    const deviations: string[] = [];

    const origPts = original.points || [];
    const compPts = compared.points || [];

    const origArea = PatternGeometryEngine.computeAreaMm2(origPts);
    const compArea = PatternGeometryEngine.computeAreaMm2(compPts);
    const deltaArea = Math.abs(origArea - compArea);
    const deltaAreaPct = origArea > 0 ? (deltaArea / origArea) * 100.0 : 0;

    const origPerim = PatternGeometryEngine.computePerimeterMm(origPts);
    const compPerim = PatternGeometryEngine.computePerimeterMm(compPts);
    const deltaPerim = Math.abs(origPerim - compPerim);
    const deltaPerimPct = origPerim > 0 ? (deltaPerim / origPerim) * 100.0 : 0;

    const origBox = this.computeBBox(origPts);
    const compBox = this.computeBBox(compPts);
    const deltaW = Math.abs(origBox.width - compBox.width);
    const deltaH = Math.abs(origBox.height - compBox.height);

    // Coordinate deviations
    let maxCoordDev = 0;
    if (origPts.length === compPts.length) {
      for (let i = 0; i < origPts.length; i++) {
        const d = Math.hypot(origPts[i].x - compPts[i].x, origPts[i].y - compPts[i].y);
        if (d > maxCoordDev) maxCoordDev = d;
      }
    } else {
      // Find nearest neighbor deviation
      for (const p of origPts) {
        let minD = Infinity;
        for (const cp of compPts) {
          const d = Math.hypot(p.x - cp.x, p.y - cp.y);
          if (d < minD) minD = d;
        }
        if (minD > maxCoordDev) maxCoordDev = minD;
      }
    }

    if (maxCoordDev > toleranceMm) {
      deviations.push(`Максимальное отклонение координат контура превышает допуск: ${maxCoordDev.toFixed(3)} мм > ${toleranceMm} мм`);
    }

    if (deltaAreaPct > 0.1) {
      deviations.push(`Отклонение площади лекала превышает 0.1%: ${deltaAreaPct.toFixed(3)}% (разница ${deltaArea.toFixed(1)} мм²)`);
    }

    if (deltaW > toleranceMm) {
      deviations.push(`Отклонение габаритной ширины: ${deltaW.toFixed(2)} мм (исходная: ${origBox.width} мм, полученная: ${compBox.width} мм)`);
    }
    if (deltaH > toleranceMm) {
      deviations.push(`Отклонение габаритной высоты: ${deltaH.toFixed(2)} мм (исходная: ${origBox.height} мм, полученная: ${compBox.height} мм)`);
    }

    // Notches check
    const origNotches = (original.notches || []).length;
    const compNotches = (compared.notches || []).length;
    if (origNotches !== compNotches) {
      deviations.push(`Количество монтажных надсечек не совпадает: исходно ${origNotches}, в результате ${compNotches}`);
    }

    // Internal lines check
    const origInt = (original.internalLines || []).length;
    const compInt = (compared.internalLines || []).length;
    if (origInt !== compInt) {
      deviations.push(`Количество внутренних линий/вытачек не совпадает: исходно ${origInt}, в результате ${compInt}`);
    }

    // Grainline check
    const origHasGrain = !!original.grainline;
    const compHasGrain = !!compared.grainline;
    let grainPreserved = origHasGrain === compHasGrain;
    if (origHasGrain && !compHasGrain) {
      deviations.push("Долевая линия потеряна при обработке");
      grainPreserved = false;
    }

    let verdict: "IDENTICAL" | "NEGLIGIBLE_DISCRETIZATION_DELTA" | "GEOMETRIC_DEVIATION_DETECTED" = "IDENTICAL";
    if (deviations.length > 0) {
      verdict = "GEOMETRIC_DEVIATION_DETECTED";
    } else if (maxCoordDev > 0.001 || origPts.length !== compPts.length) {
      verdict = "NEGLIGIBLE_DISCRETIZATION_DELTA";
    }

    return {
      isFidelityPreserved: deviations.length === 0,
      verdict,
      vertexCount: {
        original: origPts.length,
        compared: compPts.length,
        diff: compPts.length - origPts.length,
      },
      maxCoordinateDeviationMm: Number(maxCoordDev.toFixed(3)),
      areaComparison: {
        originalMm2: Number(origArea.toFixed(2)),
        comparedMm2: Number(compArea.toFixed(2)),
        deltaMm2: Number(deltaArea.toFixed(2)),
        deltaPercentage: Number(deltaAreaPct.toFixed(3)),
      },
      perimeterComparison: {
        originalMm: Number(origPerim.toFixed(2)),
        comparedMm: Number(compPerim.toFixed(2)),
        deltaMm: Number(deltaPerim.toFixed(2)),
        deltaPercentage: Number(deltaPerimPct.toFixed(3)),
      },
      dimensionsComparison: {
        originalWidthMm: origBox.width,
        comparedWidthMm: compBox.width,
        deltaWidthMm: Number(deltaW.toFixed(2)),
        originalHeightMm: origBox.height,
        comparedHeightMm: compBox.height,
        deltaHeightMm: Number(deltaH.toFixed(2)),
      },
      notchesPreserved: {
        original: origNotches,
        compared: compNotches,
        diff: compNotches - origNotches,
      },
      internalLinesPreserved: {
        original: origInt,
        compared: compInt,
        diff: compInt - origInt,
      },
      grainlinePreserved: grainPreserved,
      deviations,
    };
  }

  private static computeBBox(pts: Point2D[]) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const width = pts.length > 0 ? Number((maxX - minX).toFixed(2)) : 0;
    const height = pts.length > 0 ? Number((maxY - minY).toFixed(2)) : 0;
    return { minX, minY, maxX, maxY, width, height };
  }
}

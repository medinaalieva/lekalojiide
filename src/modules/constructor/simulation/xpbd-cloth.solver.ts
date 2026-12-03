/**
 * Stage 23 — Extended Position Based Dynamics (XPBD) Cloth Physics Solver
 * Self-hosted, pure TypeScript implementation based on Macklin, Müller & Chentanez (2016),
 * "XPBD: Position-Based Simulation of Compliant Constrained Dynamics".
 *
 * Physical features:
 * - Gravity (-9.81 m/s²) with per-vertex areal mass derived from fabric density (g/m²)
 * - Stretch distance constraints with physical compliance alpha
 * - Shear diagonal constraints
 * - Bending constraints across triangle-pair hinges
 * - Progressive seam stitching constraints
 * - Analytical parametric avatar body collision + Coulomb friction
 * - Spatial-hash cloth self-collision repulsion (fabric thickness separation)
 * - NaN / velocity-explosion safety guards
 * - Real post-solve Fit Diagnostics (strain, sagging, penetrations, hem balance, problem zones)
 */

import { GarmentVertex } from "../exporters/glb-garment-exporter";
import {
  FabricPhysicalProperties,
  computeXpbdCompliance,
} from "./fabric-materials.config";
import { ParametricAvatarModel } from "./parametric-avatar.engine";
import { ClothMeshBuildResult } from "./cloth-mesh.builder";

export interface XpbdSolverOptions {
  frames?: number;            // simulation frames (default 45)
  substeps?: number;          // XPBD substeps per frame (default 4)
  dt?: number;                // frame delta time in seconds (default 1/60)
  gravityMps2?: number;       // default -9.81
  enableSelfCollision?: boolean;
  enableSeamStitching?: boolean;
}

export interface FitProblemZone {
  zone: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  metric: string;
  description: string;
}

export interface ClothFitDiagnostics {
  fitStatus: "OPTIMAL" | "TIGHT" | "LOOSE" | "COLLISION_WARNING" | "IMBALANCED";
  maxStrainPercent: number;
  avgStrainPercent: number;
  saggingMm: number;
  penetrationCount: number;
  maxPenetrationMm: number;
  selfCollisionResolutions: number;
  seamGapAvgMm: number;
  hemBalanceDiffMm: number;
  measurementMismatchMm: number;
  problemZones: FitProblemZone[];
  simulationTimeMs: number;
  totalSubsteps: number;
  isStable: boolean;
}

export interface XpbdSimulationOutput {
  vertices: GarmentVertex[];
  indices: number[];
  strainPerVertex: number[];           // % strain per vertex
  strainHeatmapColors: Float32Array;   // RGBA per vertex (length = vertexCount * 4)
  diagnostics: ClothFitDiagnostics;
}

export class XpbdClothSolver {
  public static simulate(
    mesh: ClothMeshBuildResult,
    avatar: ParametricAvatarModel,
    material: FabricPhysicalProperties,
    options: XpbdSolverOptions = {}
  ): XpbdSimulationOutput {
    const t0 = Date.now();
    const frames = Math.max(10, Math.min(120, options.frames ?? 42));
    const substeps = Math.max(2, Math.min(12, options.substeps ?? 4));
    const frameDt = options.dt ?? 1 / 60;
    const dt = frameDt / substeps;
    const gravity = options.gravityMps2 ?? -9.81;
    const enableSelfCollision = options.enableSelfCollision !== false;
    const enableSeamStitching = options.enableSeamStitching !== false;

    const N = mesh.vertexCount;
    const pos = new Float64Array(mesh.positions);
    const prevPos = new Float64Array(mesh.positions);
    const vel = new Float64Array(N * 3);
    const invMass = new Float64Array(N);

    // 1. Compute real physical per-vertex mass from triangle area * areal density (kg/m²)
    const arealMassKgPerM2 = material.densityGsm / 1000.0;
    const vertexMass = new Float64Array(N);
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const a = mesh.indices[t];
      const b = mesh.indices[t + 1];
      const c = mesh.indices[t + 2];
      const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
      const bx = pos[b * 3], by = pos[b * 3 + 1], bz = pos[b * 3 + 2];
      const cx = pos[c * 3], cy = pos[c * 3 + 1], cz = pos[c * 3 + 2];
      const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
      const crx = e1y * e2z - e1z * e2y;
      const cry = e1z * e2x - e1x * e2z;
      const crz = e1x * e2y - e1y * e2x;
      const area = 0.5 * Math.hypot(crx, cry, crz);
      const triMass = Math.max(1e-5, area * arealMassKgPerM2);
      vertexMass[a] += triMass / 3;
      vertexMass[b] += triMass / 3;
      vertexMass[c] += triMass / 3;
    }

    for (let i = 0; i < N; i++) {
      invMass[i] = 1.0 / Math.max(1e-4, vertexMass[i]);
    }

    // Build adjacency set so self-collision ignores directly connected mesh neighbors
    const adjacency = new Set<string>();
    for (const c of mesh.stretchConstraints) {
      adjacency.add(c.i < c.j ? `${c.i}_${c.j}` : `${c.j}_${c.i}`);
    }
    for (const c of mesh.shearConstraints) {
      adjacency.add(c.i < c.j ? `${c.i}_${c.j}` : `${c.j}_${c.i}`);
    }
    for (const s of mesh.seamConstraints) {
      adjacency.add(s.i < s.j ? `${s.i}_${s.j}` : `${s.j}_${s.i}`);
    }

    const { stretchCompliance, shearCompliance, bendCompliance } = computeXpbdCompliance(material);
    const invDt2 = 1.0 / (dt * dt);
    const alphaStretch = stretchCompliance * invDt2;
    const alphaShear = shearCompliance * invDt2;
    const alphaBend = bendCompliance * invDt2;
    const alphaSeam = 2e-5 * invDt2;

    const thicknessM = Math.max(0.0005, material.thicknessMm / 1000.0);
    const bodyMarginM = Math.max(0.0025, thicknessM * 1.6);
    const selfCollisionDist = Math.max(0.004, thicknessM * 2.2);
    const dampingFactor = Math.max(0.82, 1.0 - material.damping);
    const friction = material.frictionCoeff;

    let selfCollisionResolutions = 0;
    let isStable = true;
    const totalSubsteps = frames * substeps;

    // 2. Main XPBD Simulation Loop
    for (let frame = 0; frame < frames; frame++) {
      const progress = frame / Math.max(1, frames - 1);
      // Seam target rest length smoothly closes to 0 over the first 45% of frames
      const seamProgress = Math.min(1.0, progress / 0.45);
      // Top edge support gently holds garment at waist/shoulders during seam closing,
      // then relies on light suspension + body friction so real gravity drape occurs
      const topSupportWeight = progress < 0.35 ? 0.55 : 0.18;

      for (let sub = 0; sub < substeps; sub++) {
        // 2a. Explicit prediction (gravity + velocity damping)
        for (let i = 0; i < N; i++) {
          const i3 = i * 3;
          prevPos[i3] = pos[i3];
          prevPos[i3 + 1] = pos[i3 + 1];
          prevPos[i3 + 2] = pos[i3 + 2];

          vel[i3] *= dampingFactor;
          vel[i3 + 1] = (vel[i3 + 1] + gravity * dt) * dampingFactor;
          vel[i3 + 2] *= dampingFactor;

          pos[i3] += vel[i3] * dt;
          pos[i3 + 1] += vel[i3 + 1] * dt;
          pos[i3 + 2] += vel[i3 + 2] * dt;

          // Gentle suspension for top waistband/shoulder edge so garment stays on body
          if (mesh.vertexMeta[i].isPinnedInitially) {
            const initY = mesh.initialPositions[i3 + 1];
            const maxDrop = 0.015 + (1 - material.bendStiffness) * 0.018;
            if (pos[i3 + 1] < initY - maxDrop) {
              pos[i3 + 1] += (initY - maxDrop - pos[i3 + 1]) * topSupportWeight;
            }
          }
        }

        // 2b. Solve seam stitching constraints
        if (enableSeamStitching && mesh.seamConstraints.length > 0) {
          for (const s of mesh.seamConstraints) {
            const targetDist = s.initialDist * (1.0 - seamProgress);
            this.solveDistanceConstraint(pos, invMass, s.i, s.j, targetDist, alphaSeam);
          }
        }

        // 2c. Solve structural stretch constraints (XPBD)
        for (const c of mesh.stretchConstraints) {
          this.solveDistanceConstraint(pos, invMass, c.i, c.j, c.restLength, alphaStretch);
        }

        // 2d. Solve diagonal shear constraints
        for (const c of mesh.shearConstraints) {
          this.solveDistanceConstraint(pos, invMass, c.i, c.j, c.restLength, alphaShear);
        }

        // 2e. Solve bending constraints
        for (const c of mesh.bendConstraints) {
          this.solveDistanceConstraint(pos, invMass, c.i, c.j, c.restLength, alphaBend);
        }

        // 2f. Avatar body collision + Coulomb tangential friction
        for (let i = 0; i < N; i++) {
          const i3 = i * 3;
          const col = avatar.resolveCollision(pos[i3], pos[i3 + 1], pos[i3 + 2], bodyMarginM);
          if (col.collided) {
            // Apply tangential friction by blending tangential displacement back toward prevPos
            const dx = col.x - prevPos[i3];
            const dy = col.y - prevPos[i3 + 1];
            const dz = col.z - prevPos[i3 + 2];
            const vn = dx * col.nx + dy * col.ny + dz * col.nz;
            const tx = dx - vn * col.nx;
            const ty = dy - vn * col.ny;
            const tz = dz - vn * col.nz;

            pos[i3] = col.x - tx * friction * 0.65;
            pos[i3 + 1] = col.y - ty * friction * 0.65;
            pos[i3 + 2] = col.z - tz * friction * 0.65;
          }
        }

        // 2g. Cloth self-collision via spatial hash grid (every 2nd substep for performance)
        if (enableSelfCollision && sub % 2 === 0 && N <= 3500) {
          selfCollisionResolutions += this.resolveSelfCollisions(
            pos, N, selfCollisionDist, adjacency
          );
        }

        // 2h. Update velocities + NaN / explosion guard
        const maxSpeed = 3.5; // m/s cap for numerical stability
        for (let i = 0; i < N; i++) {
          const i3 = i * 3;
          let vx = (pos[i3] - prevPos[i3]) / dt;
          let vy = (pos[i3 + 1] - prevPos[i3 + 1]) / dt;
          let vz = (pos[i3 + 2] - prevPos[i3 + 2]) / dt;

          if (!Number.isFinite(vx) || !Number.isFinite(vy) || !Number.isFinite(vz)) {
            isStable = false;
            pos[i3] = prevPos[i3];
            pos[i3 + 1] = prevPos[i3 + 1];
            pos[i3 + 2] = prevPos[i3 + 2];
            vx = 0; vy = 0; vz = 0;
          } else {
            const speed = Math.hypot(vx, vy, vz);
            if (speed > maxSpeed) {
              const s = maxSpeed / speed;
              vx *= s; vy *= s; vz *= s;
            }
          }
          vel[i3] = vx;
          vel[i3 + 1] = vy;
          vel[i3 + 2] = vz;
        }
      }
    }

    // 3. Recompute smooth vertex normals
    const normals = this.computeVertexNormals(pos, mesh.indices, N);

    // 4. Compute per-vertex strain % and heatmap RGBA
    const strainAccum = new Float64Array(N);
    const strainCount = new Uint16Array(N);
    let maxStrainPercent = 0;

    for (const c of mesh.stretchConstraints) {
      const dx = pos[c.j * 3] - pos[c.i * 3];
      const dy = pos[c.j * 3 + 1] - pos[c.i * 3 + 1];
      const dz = pos[c.j * 3 + 2] - pos[c.i * 3 + 2];
      const currLen = Math.hypot(dx, dy, dz);
      const strainPct = ((currLen - c.restLength) / Math.max(1e-5, c.restLength)) * 100.0;
      const absPositiveStrain = Math.max(0, strainPct);
      if (absPositiveStrain > maxStrainPercent) maxStrainPercent = absPositiveStrain;

      strainAccum[c.i] += strainPct;
      strainCount[c.i]++;
      strainAccum[c.j] += strainPct;
      strainCount[c.j]++;
    }

    const strainPerVertex: number[] = new Array(N);
    const strainHeatmapColors = new Float32Array(N * 4);
    let sumAbsStrain = 0;

    for (let i = 0; i < N; i++) {
      const s = strainCount[i] > 0 ? strainAccum[i] / strainCount[i] : 0;
      strainPerVertex[i] = Math.round(s * 100) / 100;
      sumAbsStrain += Math.max(0, s);
      const [r, g, b] = this.strainToHeatmapRgb(s);
      strainHeatmapColors[i * 4] = r;
      strainHeatmapColors[i * 4 + 1] = g;
      strainHeatmapColors[i * 4 + 2] = b;
      strainHeatmapColors[i * 4 + 3] = 1.0;
    }
    const avgStrainPercent = N > 0 ? sumAbsStrain / N : 0;

    // 5. Compute Fit Diagnostics (sagging, penetrations, seam gap, hem balance, mismatch)
    let saggingSumM = 0;
    let bottomCount = 0;
    let frontHemSumY = 0, frontHemCount = 0;
    let backHemSumY = 0, backHemCount = 0;
    let penetrationCount = 0;
    let maxPenetrationM = 0;
    const zonePenetrations = new Map<string, number>();

    for (let i = 0; i < N; i++) {
      const i3 = i * 3;
      const meta = mesh.vertexMeta[i];
      if (meta.isBottomEdge) {
        const dropM = mesh.initialPositions[i3 + 1] - pos[i3 + 1];
        saggingSumM += dropM;
        bottomCount++;
        if (meta.pieceCategory === "FRONT") {
          frontHemSumY += pos[i3 + 1];
          frontHemCount++;
        } else if (meta.pieceCategory === "BACK") {
          backHemSumY += pos[i3 + 1];
          backHemCount++;
        }
      }

      // Check post-solve penetration against raw avatar skin (0 mm margin)
      const col = avatar.resolveCollision(pos[i3], pos[i3 + 1], pos[i3 + 2], 0.0);
      if (col.collided && col.penetrationM > 0.001) {
        penetrationCount++;
        if (col.penetrationM > maxPenetrationM) maxPenetrationM = col.penetrationM;
        zonePenetrations.set(col.zone, (zonePenetrations.get(col.zone) || 0) + 1);
      }
    }

    const saggingMm = bottomCount > 0 ? (saggingSumM / bottomCount) * 1000 : 0;
    const hemBalanceDiffMm =
      frontHemCount > 0 && backHemCount > 0
        ? Math.abs(frontHemSumY / frontHemCount - backHemSumY / backHemCount) * 1000
        : 0;

    let seamGapSumM = 0;
    for (const s of mesh.seamConstraints) {
      seamGapSumM += Math.hypot(
        pos[s.j * 3] - pos[s.i * 3],
        pos[s.j * 3 + 1] - pos[s.i * 3 + 1],
        pos[s.j * 3 + 2] - pos[s.i * 3 + 2]
      );
    }
    const seamGapAvgMm =
      mesh.seamConstraints.length > 0 ? (seamGapSumM / mesh.seamConstraints.length) * 1000 : 0;

    const targetHipGirthMm = avatar.measurementsMm.hipHalfGirthMm * 2;
    const measurementMismatchMm = Math.round((mesh.garmentWidthAtHipMm - targetHipGirthMm) * 10) / 10;

    // 6. Classify problem zones and overall Fit Status
    const problemZones: FitProblemZone[] = [];
    if (maxStrainPercent > 12) {
      problemZones.push({
        zone: "sides_and_hips",
        severity: maxStrainPercent > 20 ? "CRITICAL" : "WARNING",
        metric: `${maxStrainPercent.toFixed(1)}%`,
        description: `Высокое натяжение ткани (${maxStrainPercent.toFixed(1)}%). Рекомендуется увеличить прибавку на свободу облегания.`,
      });
    }
    if (penetrationCount > 0) {
      const topZone = Array.from(zonePenetrations.entries()).sort((a, b) => b[1] - a[1])[0];
      problemZones.push({
        zone: topZone ? topZone[0] : "torso",
        severity: maxPenetrationM > 0.008 ? "CRITICAL" : "WARNING",
        metric: `${penetrationCount} вершин (${(maxPenetrationM * 1000).toFixed(1)} мм)`,
        description: `Обнаружен плотный контакт / локальное проникновение в зоне "${topZone?.[0] || "torso"}".`,
      });
    }
    if (hemBalanceDiffMm > 18) {
      problemZones.push({
        zone: "hem_balance",
        severity: "WARNING",
        metric: `${hemBalanceDiffMm.toFixed(1)} мм`,
        description: `Перекос баланса низа между передом и спинкой (${hemBalanceDiffMm.toFixed(1)} мм).`,
      });
    }
    if (saggingMm > 35) {
      problemZones.push({
        zone: "hem_drape",
        severity: "INFO",
        metric: `${saggingMm.toFixed(1)} мм`,
        description: `Выраженное провисание полотна под собственным весом (${material.nameRu}).`,
      });
    }
    if (problemZones.length === 0) {
      problemZones.push({
        zone: "overall_fit",
        severity: "INFO",
        metric: `strain ${avgStrainPercent.toFixed(1)}%`,
        description: "Посадка в пределах расчётной нормы без критических натяжений и коллизий.",
      });
    }

    let fitStatus: ClothFitDiagnostics["fitStatus"] = "OPTIMAL";
    if (penetrationCount > Math.max(5, N * 0.04) && maxPenetrationM > 0.008) {
      fitStatus = "COLLISION_WARNING";
    } else if (maxStrainPercent > 14 || avgStrainPercent > 7.5) {
      fitStatus = "TIGHT";
    } else if (hemBalanceDiffMm > 25) {
      fitStatus = "IMBALANCED";
    } else if (measurementMismatchMm > 140 && avgStrainPercent < 1.2) {
      fitStatus = "LOOSE";
    }

    // 7. Assemble GarmentVertex[]
    const vertices: GarmentVertex[] = new Array(N);
    for (let i = 0; i < N; i++) {
      const i3 = i * 3;
      vertices[i] = {
        x: pos[i3],
        y: pos[i3 + 1],
        z: pos[i3 + 2],
        nx: normals[i3],
        ny: normals[i3 + 1],
        nz: normals[i3 + 2],
        u: mesh.uvs[i * 2],
        v: mesh.uvs[i * 2 + 1],
      };
    }

    return {
      vertices,
      indices: mesh.indices,
      strainPerVertex,
      strainHeatmapColors,
      diagnostics: {
        fitStatus,
        maxStrainPercent: round2(maxStrainPercent),
        avgStrainPercent: round2(avgStrainPercent),
        saggingMm: round2(saggingMm),
        penetrationCount,
        maxPenetrationMm: round2(maxPenetrationM * 1000),
        selfCollisionResolutions,
        seamGapAvgMm: round2(seamGapAvgMm),
        hemBalanceDiffMm: round2(hemBalanceDiffMm),
        measurementMismatchMm: round2(measurementMismatchMm),
        problemZones,
        simulationTimeMs: Date.now() - t0,
        totalSubsteps,
        isStable,
      },
    };
  }

  private static solveDistanceConstraint(
    pos: Float64Array,
    invMass: Float64Array,
    i: number,
    j: number,
    restLength: number,
    alpha: number
  ) {
    const i3 = i * 3;
    const j3 = j * 3;
    const dx = pos[j3] - pos[i3];
    const dy = pos[j3 + 1] - pos[i3 + 1];
    const dz = pos[j3 + 2] - pos[i3 + 2];
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 1e-7) return;

    const wi = invMass[i];
    const wj = invMass[j];
    const wSum = wi + wj;
    if (wSum <= 0) return;

    const C = dist - restLength;
    const deltaLambda = -C / (wSum + alpha);
    const scale = deltaLambda / dist;

    pos[i3] -= wi * scale * dx;
    pos[i3 + 1] -= wi * scale * dy;
    pos[i3 + 2] -= wi * scale * dz;

    pos[j3] += wj * scale * dx;
    pos[j3 + 1] += wj * scale * dy;
    pos[j3 + 2] += wj * scale * dz;
  }

  private static resolveSelfCollisions(
    pos: Float64Array,
    N: number,
    minDist: number,
    adjacency: Set<string>
  ): number {
    const cellSize = Math.max(0.008, minDist * 2.0);
    const invCell = 1.0 / cellSize;
    const grid = new Map<string, number[]>();

    for (let i = 0; i < N; i++) {
      const i3 = i * 3;
      const cx = Math.floor(pos[i3] * invCell);
      const cy = Math.floor(pos[i3 + 1] * invCell);
      const cz = Math.floor(pos[i3 + 2] * invCell);
      const key = `${cx},${cy},${cz}`;
      const bucket = grid.get(key);
      if (bucket) bucket.push(i);
      else grid.set(key, [i]);
    }

    let resolutions = 0;
    const minDistSq = minDist * minDist;

    for (const bucket of grid.values()) {
      if (bucket.length < 2) continue;
      const limit = Math.min(bucket.length, 16);
      for (let a = 0; a < limit; a++) {
        const i = bucket[a];
        const i3 = i * 3;
        for (let b = a + 1; b < limit; b++) {
          const j = bucket[b];
          const adjKey = i < j ? `${i}_${j}` : `${j}_${i}`;
          if (adjacency.has(adjKey)) continue;

          const j3 = j * 3;
          const dx = pos[j3] - pos[i3];
          const dy = pos[j3 + 1] - pos[i3 + 1];
          const dz = pos[j3 + 2] - pos[i3 + 2];
          const dSq = dx * dx + dy * dy + dz * dz;
          if (dSq < minDistSq && dSq > 1e-10) {
            const dist = Math.sqrt(dSq);
            const push = (minDist - dist) * 0.5;
            const nx = dx / dist;
            const ny = dy / dist;
            const nz = dz / dist;
            pos[i3] -= nx * push;
            pos[i3 + 1] -= ny * push;
            pos[i3 + 2] -= nz * push;
            pos[j3] += nx * push;
            pos[j3 + 1] += ny * push;
            pos[j3 + 2] += nz * push;
            resolutions++;
          }
        }
      }
    }

    return resolutions;
  }

  private static computeVertexNormals(
    pos: Float64Array,
    indices: number[],
    N: number
  ): Float64Array {
    const normals = new Float64Array(N * 3);
    for (let t = 0; t < indices.length; t += 3) {
      const a = indices[t] * 3;
      const b = indices[t + 1] * 3;
      const c = indices[t + 2] * 3;
      const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2];
      const e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      normals[a] += nx; normals[a + 1] += ny; normals[a + 2] += nz;
      normals[b] += nx; normals[b + 1] += ny; normals[b + 2] += nz;
      normals[c] += nx; normals[c + 1] += ny; normals[c + 2] += nz;
    }
    for (let i = 0; i < N; i++) {
      const i3 = i * 3;
      const len = Math.hypot(normals[i3], normals[i3 + 1], normals[i3 + 2]);
      if (len > 1e-6) {
        normals[i3] /= len;
        normals[i3 + 1] /= len;
        normals[i3 + 2] /= len;
      } else {
        normals[i3 + 2] = 1;
      }
    }
    return normals;
  }

  /**
   * Maps strain % to intuitive fit heatmap RGB:
   * < 0% (compressed/loose): cool blue
   * 0%..4% (optimal): emerald green
   * 4%..10% (snug): warm yellow/orange
   * > 10% (tight): crimson red
   */
  private static strainToHeatmapRgb(strainPct: number): [number, number, number] {
    if (strainPct < -2) return [0.22, 0.52, 0.90];
    if (strainPct < 4) {
      const t = Math.max(0, (strainPct + 2) / 6);
      return [0.20 + t * 0.10, 0.72 + t * 0.12, 0.45 - t * 0.15];
    }
    if (strainPct < 10) {
      const t = (strainPct - 4) / 6;
      return [0.30 + t * 0.65, 0.84 - t * 0.28, 0.25 - t * 0.15];
    }
    const t = Math.min(1, (strainPct - 10) / 10);
    return [0.95, 0.50 - t * 0.38, 0.12];
  }
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

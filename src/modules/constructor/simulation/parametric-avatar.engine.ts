/**
 * Stage 23 — Parametric 3D Female Avatar Engine
 * Generates an anatomically proportioned 3D female body mesh (in meters, Y-up, facing +Z)
 * directly from individual MeasurementProfile dimensions (mm), together with an exact
 * analytical body collider matching the mesh cross-sections and limbs.
 */

import { GarmentVertex } from "../exporters/glb-garment-exporter";

export interface AvatarMeasurementsMm {
  heightMm: number;
  chestHalfGirthMm: number;       // Сг (полуобхват груди)
  waistHalfGirthMm: number;       // Ст (полуобхват талии)
  hipHalfGirthMm: number;         // Сб (полуобхват бёдер)
  neckHalfGirthMm?: number;       // Сш
  shoulderWidthMm?: number;       // Шп (полная ширина плеч)
  backWaistLengthMm?: number;     // Дтс
  hipHeightMm?: number;           // Вб (от талии до линии бёдер)
  thighGirthMm?: number;          // Обхват бедра
  kneeGirthMm?: number;           // Обхват колена
  upperArmGirthMm?: number;       // Оп (обхват плеча/руки)
  sleeveLengthMm?: number;        // Др
}

export interface AvatarCrossSectionSlice {
  name: string;
  y: number;         // meters from floor
  rx: number;        // half-width (X radius, meters)
  rzFront: number;   // front depth (+Z radius, meters)
  rzBack: number;    // back depth (-Z radius, meters)
  zCenter: number;   // anatomical S-curve center offset in Z (meters)
  targetGirthM: number;
}

export interface AvatarCapsule {
  name: string;
  zone: string;
  ax: number; ay: number; az: number;
  bx: number; by: number; bz: number;
  radiusA: number;
  radiusB: number;
}

export interface AvatarLandmarks {
  heightM: number;
  headTopY: number;
  neckBaseY: number;
  shoulderY: number;
  bustY: number;
  underbustY: number;
  waistY: number;
  highHipY: number;
  hipY: number;
  crotchY: number;
  kneeY: number;
  ankleY: number;
  shoulderHalfWidthM: number;
  bustRadiusX: number;
  bustRadiusZ: number;
  waistRadiusX: number;
  waistRadiusZ: number;
  hipRadiusX: number;
  hipRadiusZ: number;
  legCenterOffsetX: number;
}

export interface BodyCollisionResult {
  collided: boolean;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  penetrationM: number;
  zone: string;
}

export interface ParametricAvatarModel {
  measurementsMm: Required<AvatarMeasurementsMm>;
  landmarks: AvatarLandmarks;
  slices: AvatarCrossSectionSlice[];
  capsules: AvatarCapsule[];
  vertices: GarmentVertex[];
  indices: number[];
  resolveCollision: (x: number, y: number, z: number, marginM: number) => BodyCollisionResult;
  sampleTorsoSurface: (y: number, angleRad: number, marginM?: number) => { x: number; y: number; z: number; nx: number; nz: number };
}

/**
 * Given target full circumference C and aspect ratio k = rz / rx,
 * solves for (rx, rz) using Ramanujan's ellipse perimeter approximation so that
 * the resulting 3D cross-section matches the real measurement within < 0.3%.
 */
function ellipseRadiiFromCircumference(circumferenceM: number, aspectRzOverRx: number): { rx: number; rz: number } {
  const k = Math.max(0.45, Math.min(1.15, aspectRzOverRx));
  // Perimeter P ≈ pi * rx * [3(1+k) - sqrt((3+k)(1+3k))]
  const factor = Math.PI * (3 * (1 + k) - Math.sqrt((3 + k) * (1 + 3 * k)));
  const rx = Math.max(0.02, circumferenceM / factor);
  const rz = rx * k;
  return { rx, rz };
}

export class ParametricAvatarEngine {
  /**
   * Build a parametric 3D female avatar + analytical collider from individual measurements (mm).
   */
  public static build(input: Partial<AvatarMeasurementsMm>): ParametricAvatarModel {
    const heightMm = clamp(input.heightMm ?? 1680, 1450, 1950);
    const chestHalfGirthMm = clamp(input.chestHalfGirthMm ?? 440, 360, 680);
    const waistHalfGirthMm = clamp(input.waistHalfGirthMm ?? 350, 260, 620);
    const hipHalfGirthMm = clamp(input.hipHalfGirthMm ?? 480, 390, 720);
    const neckHalfGirthMm = clamp(input.neckHalfGirthMm ?? 180, 145, 240);
    const shoulderWidthMm = clamp(input.shoulderWidthMm ?? Math.round(chestHalfGirthMm * 0.88), 320, 520);
    const backWaistLengthMm = clamp(input.backWaistLengthMm ?? Math.round(heightMm * 0.244), 340, 500);
    const hipHeightMm = clamp(input.hipHeightMm ?? 195, 150, 250);
    const thighGirthMm = clamp(input.thighGirthMm ?? Math.round(hipHalfGirthMm * 2 * 0.58), 420, 780);
    const kneeGirthMm = clamp(input.kneeGirthMm ?? Math.round(thighGirthMm * 0.65), 290, 500);
    const upperArmGirthMm = clamp(input.upperArmGirthMm ?? Math.round(chestHalfGirthMm * 2 * 0.31), 210, 440);
    const sleeveLengthMm = clamp(input.sleeveLengthMm ?? Math.round(heightMm * 0.348), 480, 700);

    const measurementsMm: Required<AvatarMeasurementsMm> = {
      heightMm,
      chestHalfGirthMm,
      waistHalfGirthMm,
      hipHalfGirthMm,
      neckHalfGirthMm,
      shoulderWidthMm,
      backWaistLengthMm,
      hipHeightMm,
      thighGirthMm,
      kneeGirthMm,
      upperArmGirthMm,
      sleeveLengthMm,
    };

    const H = heightMm / 1000;
    const chestGirthM = (chestHalfGirthMm * 2) / 1000;
    const waistGirthM = (waistHalfGirthMm * 2) / 1000;
    const hipGirthM = (hipHalfGirthMm * 2) / 1000;
    const neckGirthM = (neckHalfGirthMm * 2) / 1000;
    const shoulderHalfWidthM = shoulderWidthMm / 2000;
    const backWaistM = backWaistLengthMm / 1000;
    const hipDropM = hipHeightMm / 1000;

    // Anatomical vertical landmarks (meters from floor)
    const headTopY = H;
    const neckBaseY = H * 0.845;
    const shoulderY = H * 0.822;
    const waistY = Math.max(H * 0.55, neckBaseY - backWaistM);
    const bustY = waistY + backWaistM * 0.42;
    const underbustY = waistY + backWaistM * 0.25;
    const hipY = Math.max(H * 0.44, waistY - hipDropM);
    const highHipY = waistY - hipDropM * 0.45;
    const crotchY = Math.max(H * 0.41, hipY - H * 0.055);
    const kneeY = H * 0.275;
    const ankleY = H * 0.048;

    // Cross-section radii calibrated to real girths
    const neckR = ellipseRadiiFromCircumference(neckGirthM, 0.94);
    const bustR = ellipseRadiiFromCircumference(chestGirthM, 0.78);
    const underbustR = ellipseRadiiFromCircumference(chestGirthM * 0.87, 0.74);
    const waistR = ellipseRadiiFromCircumference(waistGirthM, 0.73);
    const highHipR = ellipseRadiiFromCircumference(waistGirthM * 0.35 + hipGirthM * 0.65, 0.72);
    const hipR = ellipseRadiiFromCircumference(hipGirthM, 0.72);
    const upperChestR = ellipseRadiiFromCircumference(chestGirthM * 0.93, 0.66);

    // Torso slices from pelvis/crotch up to head top
    const slices: AvatarCrossSectionSlice[] = [
      {
        name: "pelvis_base",
        y: crotchY,
        rx: hipR.rx * 0.88,
        rzFront: hipR.rz * 0.72,
        rzBack: hipR.rz * 0.95,
        zCenter: -0.008,
        targetGirthM: hipGirthM * 0.90,
      },
      {
        name: "hips",
        y: hipY,
        rx: hipR.rx,
        rzFront: hipR.rz * 0.88,
        rzBack: hipR.rz * 1.12,
        zCenter: -0.010,
        targetGirthM: hipGirthM,
      },
      {
        name: "high_hips",
        y: highHipY,
        rx: highHipR.rx,
        rzFront: highHipR.rz * 0.96,
        rzBack: highHipR.rz * 1.04,
        zCenter: -0.004,
        targetGirthM: waistGirthM * 0.35 + hipGirthM * 0.65,
      },
      {
        name: "waist",
        y: waistY,
        rx: waistR.rx,
        rzFront: waistR.rz * 1.00,
        rzBack: waistR.rz * 1.00,
        zCenter: 0.002,
        targetGirthM: waistGirthM,
      },
      {
        name: "underbust",
        y: underbustY,
        rx: underbustR.rx,
        rzFront: underbustR.rz * 1.02,
        rzBack: underbustR.rz * 0.98,
        zCenter: 0.004,
        targetGirthM: chestGirthM * 0.87,
      },
      {
        name: "bust",
        y: bustY,
        rx: bustR.rx,
        rzFront: bustR.rz * 1.18,
        rzBack: bustR.rz * 0.84,
        zCenter: 0.008,
        targetGirthM: chestGirthM,
      },
      {
        name: "upper_chest",
        y: shoulderY - (shoulderY - bustY) * 0.32,
        rx: Math.max(upperChestR.rx, shoulderHalfWidthM * 0.84),
        rzFront: upperChestR.rz * 0.95,
        rzBack: upperChestR.rz * 0.95,
        zCenter: 0.002,
        targetGirthM: chestGirthM * 0.93,
      },
      {
        name: "shoulders",
        y: shoulderY,
        rx: shoulderHalfWidthM,
        rzFront: upperChestR.rz * 0.70,
        rzBack: upperChestR.rz * 0.74,
        zCenter: -0.004,
        targetGirthM: shoulderHalfWidthM * 2 * 2.35,
      },
      {
        name: "neck_base",
        y: neckBaseY,
        rx: neckR.rx * 1.06,
        rzFront: neckR.rz * 1.04,
        rzBack: neckR.rz * 1.04,
        zCenter: -0.004,
        targetGirthM: neckGirthM * 1.05,
      },
      {
        name: "neck_top",
        y: neckBaseY + H * 0.045,
        rx: neckR.rx * 0.92,
        rzFront: neckR.rz * 0.92,
        rzBack: neckR.rz * 0.92,
        zCenter: -0.002,
        targetGirthM: neckGirthM * 0.92,
      },
      {
        name: "head_mid",
        y: headTopY - H * 0.060,
        rx: 0.076,
        rzFront: 0.095,
        rzBack: 0.092,
        zCenter: 0.004,
        targetGirthM: 0.55,
      },
      {
        name: "head_top",
        y: headTopY,
        rx: 0.014,
        rzFront: 0.016,
        rzBack: 0.016,
        zCenter: 0.0,
        targetGirthM: 0.09,
      },
    ];

    const legCenterOffsetX = hipR.rx * 0.48;
    const thighRadius = (thighGirthMm / 1000) / (2 * Math.PI);
    const kneeRadius = (kneeGirthMm / 1000) / (2 * Math.PI);
    const ankleRadius = Math.max(0.030, kneeRadius * 0.62);

    const upperArmRadius = (upperArmGirthMm / 1000) / (2 * Math.PI);
    const wristRadius = Math.max(0.024, upperArmRadius * 0.58);
    const sleeveM = sleeveLengthMm / 1000;
    const armAngleRad = (14 * Math.PI) / 180; // natural slight A-pose
    const shoulderJointX = shoulderHalfWidthM + upperArmRadius * 0.55;
    const elbowX = shoulderJointX + Math.sin(armAngleRad) * (sleeveM * 0.50);
    const elbowY = shoulderY - Math.cos(armAngleRad) * (sleeveM * 0.50);
    const wristX = shoulderJointX + Math.sin(armAngleRad) * sleeveM;
    const wristY = shoulderY - Math.cos(armAngleRad) * sleeveM;

    const capsules: AvatarCapsule[] = [
      // Left leg
      {
        name: "left_thigh",
        zone: "thigh",
        ax: -legCenterOffsetX, ay: hipY - 0.02, az: -0.004,
        bx: -legCenterOffsetX * 0.92, by: kneeY, bz: 0.004,
        radiusA: thighRadius,
        radiusB: kneeRadius,
      },
      {
        name: "left_calf",
        zone: "calf",
        ax: -legCenterOffsetX * 0.92, ay: kneeY, az: 0.004,
        bx: -legCenterOffsetX * 0.88, by: ankleY, bz: -0.008,
        radiusA: kneeRadius,
        radiusB: ankleRadius,
      },
      // Right leg
      {
        name: "right_thigh",
        zone: "thigh",
        ax: legCenterOffsetX, ay: hipY - 0.02, az: -0.004,
        bx: legCenterOffsetX * 0.92, by: kneeY, bz: 0.004,
        radiusA: thighRadius,
        radiusB: kneeRadius,
      },
      {
        name: "right_calf",
        zone: "calf",
        ax: legCenterOffsetX * 0.92, ay: kneeY, az: 0.004,
        bx: legCenterOffsetX * 0.88, by: ankleY, bz: -0.008,
        radiusA: kneeRadius,
        radiusB: ankleRadius,
      },
      // Left arm
      {
        name: "left_upper_arm",
        zone: "arm",
        ax: -shoulderJointX, ay: shoulderY - 0.015, az: -0.005,
        bx: -elbowX, by: elbowY, bz: -0.010,
        radiusA: upperArmRadius,
        radiusB: upperArmRadius * 0.82,
      },
      {
        name: "left_forearm",
        zone: "arm",
        ax: -elbowX, ay: elbowY, bz: -0.010, az: -0.010,
        bx: -wristX, by: wristY,
        radiusA: upperArmRadius * 0.80,
        radiusB: wristRadius,
      },
      // Right arm
      {
        name: "right_upper_arm",
        zone: "arm",
        ax: shoulderJointX, ay: shoulderY - 0.015, az: -0.005,
        bx: elbowX, by: elbowY, bz: -0.010,
        radiusA: upperArmRadius,
        radiusB: upperArmRadius * 0.82,
      },
      {
        name: "right_forearm",
        zone: "arm",
        ax: elbowX, ay: elbowY, az: -0.010,
        bx: wristX, by: wristY, bz: -0.010,
        radiusA: upperArmRadius * 0.80,
        radiusB: wristRadius,
      },
    ];

    const landmarks: AvatarLandmarks = {
      heightM: H,
      headTopY,
      neckBaseY,
      shoulderY,
      bustY,
      underbustY,
      waistY,
      highHipY,
      hipY,
      crotchY,
      kneeY,
      ankleY,
      shoulderHalfWidthM,
      bustRadiusX: bustR.rx,
      bustRadiusZ: bustR.rz,
      waistRadiusX: waistR.rx,
      waistRadiusZ: waistR.rz,
      hipRadiusX: hipR.rx,
      hipRadiusZ: hipR.rz,
      legCenterOffsetX,
    };

    // Build 3D visual triangle mesh from the exact same slices & capsules
    const { vertices, indices } = this.buildMesh(slices, capsules);

    const sampleSliceAtY = (y: number) => {
      if (y <= slices[0].y) return slices[0];
      if (y >= slices[slices.length - 1].y) return slices[slices.length - 1];
      for (let i = 0; i < slices.length - 1; i++) {
        const a = slices[i];
        const b = slices[i + 1];
        if (y >= a.y && y <= b.y) {
          const t = (y - a.y) / Math.max(1e-6, b.y - a.y);
          // Smoothstep interpolation for organic silhouette
          const s = t * t * (3 - 2 * t);
          return {
            name: t < 0.5 ? a.name : b.name,
            y,
            rx: a.rx + (b.rx - a.rx) * s,
            rzFront: a.rzFront + (b.rzFront - a.rzFront) * s,
            rzBack: a.rzBack + (b.rzBack - a.rzBack) * s,
            zCenter: a.zCenter + (b.zCenter - a.zCenter) * s,
            targetGirthM: a.targetGirthM + (b.targetGirthM - a.targetGirthM) * s,
          };
        }
      }
      return slices[0];
    };

    const sampleTorsoSurface = (y: number, angleRad: number, marginM = 0) => {
      const sl = sampleSliceAtY(y);
      const cosA = Math.cos(angleRad);
      const sinA = Math.sin(angleRad);
      // angleRad = 0 -> +Z (center front), PI -> -Z (center back), PI/2 -> +X (right), -PI/2 -> -X (left)
      const rz = cosA >= 0 ? sl.rzFront : sl.rzBack;
      const rx = sl.rx + marginM;
      const rzEff = rz + marginM;
      const x = sinA * rx;
      const z = sl.zCenter + cosA * rzEff;
      const nxRaw = sinA / Math.max(1e-4, rx);
      const nzRaw = cosA / Math.max(1e-4, rzEff);
      const nLen = Math.hypot(nxRaw, nzRaw) || 1;
      return { x, y, z, nx: nxRaw / nLen, nz: nzRaw / nLen };
    };

    const resolveCollision = (x: number, y: number, z: number, marginM: number): BodyCollisionResult => {
      let best: BodyCollisionResult = {
        collided: false,
        x, y, z,
        nx: 0, ny: 0, nz: 1,
        penetrationM: 0,
        zone: "none",
      };

      // 1. Torso elliptical cross-section collision (between crotchY and neck_top)
      if (y >= crotchY - 0.01 && y <= neckBaseY + H * 0.045) {
        const sl = sampleSliceAtY(y);
        const dz = z - sl.zCenter;
        const rz = (dz >= 0 ? sl.rzFront : sl.rzBack) + marginM;
        const rx = sl.rx + marginM;
        const q = (x * x) / (rx * rx) + (dz * dz) / (rz * rz);
        if (q < 1.0) {
          const rNorm = Math.sqrt(Math.max(1e-9, q));
          const pushScale = 1.0 / rNorm;
          const outX = x * pushScale;
          const outZ = sl.zCenter + dz * pushScale;
          const pen = Math.hypot(outX - x, outZ - z);
          const nxRaw = outX / (rx * rx);
          const nzRaw = (outZ - sl.zCenter) / (rz * rz);
          const nLen = Math.hypot(nxRaw, nzRaw) || 1;
          best = {
            collided: true,
            x: outX,
            y,
            z: outZ,
            nx: nxRaw / nLen,
            ny: 0,
            nz: nzRaw / nLen,
            penetrationM: pen,
            zone: sl.name,
          };
        }
      }

      // 2. Limb tapered-capsule collisions (thighs, calves, arms)
      for (const cap of capsules) {
        const abx = cap.bx - cap.ax;
        const aby = cap.by - cap.ay;
        const abz = cap.bz - cap.az;
        const abLenSq = abx * abx + aby * aby + abz * abz;
        if (abLenSq < 1e-8) continue;

        let t = ((x - cap.ax) * abx + (y - cap.ay) * aby + (z - cap.az) * abz) / abLenSq;
        t = Math.max(0, Math.min(1, t));
        const cx = cap.ax + abx * t;
        const cy = cap.ay + aby * t;
        const cz = cap.az + abz * t;

        const r = cap.radiusA + (cap.radiusB - cap.radiusA) * t + marginM;
        const dx = x - cx;
        const dy = y - cy;
        const dz = z - cz;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < r) {
          const pen = r - dist;
          if (!best.collided || pen > best.penetrationM) {
            const invD = dist > 1e-6 ? 1 / dist : 1;
            const nx = dist > 1e-6 ? dx * invD : (cap.ax >= 0 ? 1 : -1);
            const ny = dist > 1e-6 ? dy * invD : 0;
            const nz = dist > 1e-6 ? dz * invD : 0;
            best = {
              collided: true,
              x: cx + nx * r,
              y: cy + ny * r,
              z: cz + nz * r,
              nx,
              ny,
              nz,
              penetrationM: pen,
              zone: cap.zone,
            };
          }
        }
      }

      // 3. Floor plane collision (y >= 0.005m)
      if (best.y < 0.005) {
        best = {
          collided: true,
          x: best.x,
          y: 0.005,
          z: best.z,
          nx: 0,
          ny: 1,
          nz: 0,
          penetrationM: Math.max(best.penetrationM, 0.005 - best.y),
          zone: "floor",
        };
      }

      return best;
    };

    return {
      measurementsMm,
      landmarks,
      slices,
      capsules,
      vertices,
      indices,
      resolveCollision,
      sampleTorsoSurface,
    };
  }

  private static buildMesh(
    slices: AvatarCrossSectionSlice[],
    capsules: AvatarCapsule[]
  ): { vertices: GarmentVertex[]; indices: number[] } {
    const vertices: GarmentVertex[] = [];
    const indices: number[] = [];

    // 1. Lofted Torso + Neck + Head
    const radialSegs = 28;
    const baseOffset = 0;

    for (let sIdx = 0; sIdx < slices.length; sIdx++) {
      const sl = slices[sIdx];
      const vCoord = sIdx / Math.max(1, slices.length - 1);
      for (let r = 0; r < radialSegs; r++) {
        const theta = (r / radialSegs) * Math.PI * 2;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        const rz = cosT >= 0 ? sl.rzFront : sl.rzBack;
        const x = sinT * sl.rx;
        const z = sl.zCenter + cosT * rz;
        const nxRaw = sinT / Math.max(1e-4, sl.rx);
        const nzRaw = cosT / Math.max(1e-4, rz);
        const nLen = Math.hypot(nxRaw, nzRaw) || 1;
        vertices.push({
          x,
          y: sl.y,
          z,
          nx: nxRaw / nLen,
          ny: 0,
          nz: nzRaw / nLen,
          u: r / radialSegs,
          v: vCoord,
        });
      }
    }

    for (let sIdx = 0; sIdx < slices.length - 1; sIdx++) {
      const rowA = baseOffset + sIdx * radialSegs;
      const rowB = baseOffset + (sIdx + 1) * radialSegs;
      for (let r = 0; r < radialSegs; r++) {
        const rNext = (r + 1) % radialSegs;
        const a0 = rowA + r;
        const a1 = rowA + rNext;
        const b0 = rowB + r;
        const b1 = rowB + rNext;
        indices.push(a0, a1, b1);
        indices.push(a0, b1, b0);
      }
    }

    // 2. Tapered cylinder meshes for each limb capsule
    const limbSegs = 14;
    const limbRings = 4;
    for (const cap of capsules) {
      const startVert = vertices.length;
      const abx = cap.bx - cap.ax;
      const aby = cap.by - cap.ay;
      const abz = cap.bz - cap.az;
      const len = Math.hypot(abx, aby, abz) || 1;
      const tx = abx / len, ty = aby / len, tz = abz / len;

      // Orthogonal basis (uVec, vVec) perpendicular to axis t
      const refX = Math.abs(ty) < 0.9 ? 0 : 1;
      const refY = Math.abs(ty) < 0.9 ? 1 : 0;
      const refZ = 0;
      let ux = ty * refZ - tz * refY;
      let uy = tz * refX - tx * refZ;
      let uz = tx * refY - ty * refX;
      const uLen = Math.hypot(ux, uy, uz) || 1;
      ux /= uLen; uy /= uLen; uz /= uLen;

      const vx = ty * uz - tz * uy;
      const vy = tz * ux - tx * uz;
      const vz = tx * uy - ty * ux;

      for (let ring = 0; ring <= limbRings; ring++) {
        const f = ring / limbRings;
        const cx = cap.ax + abx * f;
        const cy = cap.ay + aby * f;
        const cz = cap.az + abz * f;
        const rad = cap.radiusA + (cap.radiusB - cap.radiusA) * f;
        for (let s = 0; s < limbSegs; s++) {
          const ang = (s / limbSegs) * Math.PI * 2;
          const c = Math.cos(ang);
          const sn = Math.sin(ang);
          const nx = ux * c + vx * sn;
          const ny = uy * c + vy * sn;
          const nz = uz * c + vz * sn;
          vertices.push({
            x: cx + nx * rad,
            y: cy + ny * rad,
            z: cz + nz * rad,
            nx,
            ny,
            nz,
            u: s / limbSegs,
            v: f,
          });
        }
      }

      for (let ring = 0; ring < limbRings; ring++) {
        const rA = startVert + ring * limbSegs;
        const rB = startVert + (ring + 1) * limbSegs;
        for (let s = 0; s < limbSegs; s++) {
          const sNext = (s + 1) % limbSegs;
          indices.push(rA + s, rB + sNext, rA + sNext);
          indices.push(rA + s, rB + s, rB + sNext);
        }
      }
    }

    return { vertices, indices };
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

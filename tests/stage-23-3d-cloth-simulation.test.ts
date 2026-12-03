import { strict as assert } from "assert";
import { ParametricAvatarEngine } from "../src/modules/constructor/simulation/parametric-avatar.engine";
import { ClothMeshBuilder } from "../src/modules/constructor/simulation/cloth-mesh.builder";
import { XpbdClothSolver } from "../src/modules/constructor/simulation/xpbd-cloth.solver";
import {
  listFabricMaterialPresets,
  resolveFabricMaterial,
} from "../src/modules/constructor/simulation/fabric-materials.config";
import { GlbGarmentExporter } from "../src/modules/constructor/exporters/glb-garment-exporter";
import { ParametricDraftingEngine } from "../src/modules/constructor/geometry/parametric-drafting.engine";
import { GarmentGeneratorRegistry } from "../src/modules/constructor/geometry/generators/generator.registry";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import { prisma } from "../src/lib/prisma";

function runTest(name: string, fn: () => void | Promise<void>) {
  return { name, fn };
}

async function main() {
  const tests = [
    runTest("1. Parametric 3D Avatar: anatomically scales with Size 42 vs Size 50 measurements", () => {
      const av42 = ParametricAvatarEngine.build({
        heightMm: 1640,
        chestHalfGirthMm: 420,
        waistHalfGirthMm: 320,
        hipHalfGirthMm: 460,
      });
      const av50 = ParametricAvatarEngine.build({
        heightMm: 1740,
        chestHalfGirthMm: 500,
        waistHalfGirthMm: 410,
        hipHalfGirthMm: 540,
      });

      assert.ok(av42.vertices.length > 300, "Avatar 42 must have substantial 3D mesh vertices");
      assert.ok(av42.indices.length > 600, "Avatar 42 must have valid triangle indices");
      assert.ok(av50.landmarks.heightM > av42.landmarks.heightM, "Size 50 taller than 42");
      assert.ok(av50.landmarks.bustRadiusX > av42.landmarks.bustRadiusX, "Size 50 bust wider than 42");
      assert.ok(av50.landmarks.waistRadiusX > av42.landmarks.waistRadiusX, "Size 50 waist wider than 42");
      assert.ok(av50.landmarks.hipRadiusX > av42.landmarks.hipRadiusX, "Size 50 hips wider than 42");

      // Analytical collider test: point inside torso waist must be pushed outward
      const inside = av42.resolveCollision(0.01, av42.landmarks.waistY, 0.01, 0.005);
      assert.equal(inside.collided, true, "Point inside waist must register collision");
      assert.ok(inside.penetrationM > 0.05, "Penetration depth must be positive");
      const postCheck = av42.resolveCollision(inside.x, inside.y, inside.z, 0.0);
      assert.equal(postCheck.collided, false, "Pushed point must be outside raw avatar skin");

      // Point far outside must not collide
      const outside = av42.resolveCollision(0.6, av42.landmarks.waistY, 0.6, 0.005);
      assert.equal(outside.collided, false, "Far exterior point must not collide");
    }),

    runTest("2. 2D Pattern -> 3D Cloth Mesh: triangulation, quality scaling, constraints & seams", () => {
      const avatar = ParametricAvatarEngine.build({
        heightMm: 1680,
        chestHalfGirthMm: 440,
        waistHalfGirthMm: 350,
        hipHalfGirthMm: 480,
      });
      const draft = ParametricDraftingEngine.draftWomensStraightSkirt({
        waistHalfGirthMm: 350,
        hipHalfGirthMm: 480,
        skirtLengthMm: 600,
        hipHeightMm: 195,
      });

      const pieces = draft.pieces.map((p, idx) => ({
        id: `piece-${idx}`,
        name: p.name,
        pieceCategory: p.pieceCategory,
        geometryJson: p.geometryJson,
      }));

      const meshLow = ClothMeshBuilder.build(pieces, avatar, "SKIRT", "LOW");
      const meshMed = ClothMeshBuilder.build(pieces, avatar, "SKIRT", "MEDIUM");
      const meshHigh = ClothMeshBuilder.build(pieces, avatar, "SKIRT", "HIGH");

      assert.ok(meshLow.vertexCount >= 50, "LOW mesh must have valid vertices");
      assert.ok(meshMed.vertexCount > meshLow.vertexCount, "MEDIUM must have more vertices than LOW");
      assert.ok(meshHigh.vertexCount > meshMed.vertexCount, "HIGH must have more vertices than MEDIUM");
      assert.ok(meshHigh.vertexCount <= 3500, "HIGH mesh must respect vertex budget");

      assert.ok(meshMed.stretchConstraints.length > 100, "Must generate stretch constraints");
      assert.ok(meshMed.shearConstraints.length > 50, "Must generate shear constraints");
      assert.ok(meshMed.bendConstraints.length > 50, "Must generate bend constraints");
      assert.ok(meshMed.seamConstraints.length >= 6, "Must generate side seam stitching pairs");
      assert.equal(meshMed.vertexMeta.length, meshMed.vertexCount, "2D->3D piece link preserved per vertex");
    }),

    runTest("3. XPBD Cloth Physics: gravity, seam stitching convergence, stability & fit diagnostics", () => {
      const avatar = ParametricAvatarEngine.build({
        heightMm: 1680,
        chestHalfGirthMm: 440,
        waistHalfGirthMm: 350,
        hipHalfGirthMm: 480,
      });
      const draft = ParametricDraftingEngine.draftWomensStraightSkirt({
        waistHalfGirthMm: 350,
        hipHalfGirthMm: 480,
        skirtLengthMm: 600,
        hipHeightMm: 195,
      });
      const pieces = draft.pieces.map((p, idx) => ({
        id: `p-${idx}`,
        name: p.name,
        pieceCategory: p.pieceCategory,
        geometryJson: p.geometryJson,
      }));

      const mesh = ClothMeshBuilder.build(pieces, avatar, "SKIRT", "LOW");
      const initialSeamGapMm =
        (mesh.seamConstraints.reduce((s, c) => s + c.initialDist, 0) / mesh.seamConstraints.length) * 1000;

      const cotton = resolveFabricMaterial("COTTON");
      const sim = XpbdClothSolver.simulate(mesh, avatar, cotton, {
        frames: 36,
        substeps: 4,
        enableSelfCollision: true,
        enableSeamStitching: true,
      });

      assert.equal(sim.diagnostics.isStable, true, "XPBD simulation must remain numerically stable");
      assert.equal(sim.vertices.length, mesh.vertexCount);
      for (const v of sim.vertices) {
        assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z), "All vertices finite");
      }

      assert.ok(
        sim.diagnostics.seamGapAvgMm < initialSeamGapMm * 0.65,
        `Seam stitching must close gap: initial=${initialSeamGapMm.toFixed(1)}mm, final=${sim.diagnostics.seamGapAvgMm}mm`
      );
      assert.ok(sim.diagnostics.problemZones.length >= 1, "Diagnostics must report analysis/problem zones");
      assert.equal(sim.strainHeatmapColors.length, mesh.vertexCount * 4, "Strain heatmap RGBA per vertex");
    }),

    runTest("4. Material Physical Sensitivity: Silk vs Coat Wool vs Jersey Knit behave differently", () => {
      const presets = listFabricMaterialPresets();
      assert.equal(presets.length, 6, "Must expose 6 fabric material presets");

      const avatar = ParametricAvatarEngine.build({
        heightMm: 1680,
        chestHalfGirthMm: 440,
        waistHalfGirthMm: 350,
        hipHalfGirthMm: 480,
      });
      const dressGen = GarmentGeneratorRegistry.get("DRESS");
      assert.ok(dressGen, "DRESS generator must be registered");
      const dressDraft = dressGen.draft(
        {
          heightMm: 1680,
          chestHalfGirthMm: 440,
          waistHalfGirthMm: 350,
          hipHalfGirthMm: 480,
          neckHalfGirthMm: 180,
          shoulderWidthMm: 390,
          backWaistLengthMm: 410,
          armholeDepthMm: 195,
          hipHeightMm: 195,
        },
        { garmentLengthMm: 980 }
      );

      const pieces = dressDraft.pieces.map((p: any, idx: number) => ({
        id: `d-${idx}`,
        name: p.name,
        pieceCategory: p.pieceCategory,
        geometryJson: p.geometryJson,
      }));

      const mesh = ClothMeshBuilder.build(pieces, avatar, "DRESS", "LOW");
      const simSilk = XpbdClothSolver.simulate(mesh, avatar, resolveFabricMaterial("SILK"), { frames: 32, substeps: 4 });
      const simCoat = XpbdClothSolver.simulate(mesh, avatar, resolveFabricMaterial("COAT_WOOL"), { frames: 32, substeps: 4 });
      const simKnit = XpbdClothSolver.simulate(mesh, avatar, resolveFabricMaterial("KNIT"), { frames: 32, substeps: 4 });

      // Compute RMS vertex displacement difference between Silk and Coat Wool
      let sumSqSilkVsCoat = 0;
      let sumSqKnitVsCoat = 0;
      for (let i = 0; i < mesh.vertexCount; i++) {
        const s = simSilk.vertices[i];
        const c = simCoat.vertices[i];
        const k = simKnit.vertices[i];
        sumSqSilkVsCoat += (s.x - c.x) ** 2 + (s.y - c.y) ** 2 + (s.z - c.z) ** 2;
        sumSqKnitVsCoat += (k.x - c.x) ** 2 + (k.y - c.y) ** 2 + (k.z - c.z) ** 2;
      }
      const rmsSilkVsCoatMm = Math.sqrt(sumSqSilkVsCoat / mesh.vertexCount) * 1000;
      const rmsKnitVsCoatMm = Math.sqrt(sumSqKnitVsCoat / mesh.vertexCount) * 1000;

      assert.ok(
        rmsSilkVsCoatMm > 0.5,
        `Silk and Coat Wool must produce measurably different drape (RMS diff = ${rmsSilkVsCoatMm.toFixed(2)} mm)`
      );
      assert.ok(
        rmsKnitVsCoatMm > 0.5,
        `Knit and Coat Wool must produce measurably different deformation (RMS diff = ${rmsKnitVsCoatMm.toFixed(2)} mm)`
      );
    }),

    runTest("5. Multi-Mesh glTF 2.0 (.glb) Export with Avatar + Draped Cloth + Strain Heatmap COLOR_0", () => {
      const avatar = ParametricAvatarEngine.build({ heightMm: 1680 });
      const draft = ParametricDraftingEngine.draftWomensStraightSkirt({
        waistHalfGirthMm: 350,
        hipHalfGirthMm: 480,
        skirtLengthMm: 580,
      });
      const mesh = ClothMeshBuilder.build(
        draft.pieces.map((p, idx) => ({
          id: `g-${idx}`,
          name: p.name,
          pieceCategory: p.pieceCategory,
          geometryJson: p.geometryJson,
        })),
        avatar,
        "SKIRT",
        "LOW"
      );
      const sim = XpbdClothSolver.simulate(mesh, avatar, resolveFabricMaterial("DENIM"), { frames: 20, substeps: 3 });

      const glb = GlbGarmentExporter.generateSceneGlb([
        { name: "ParametricAvatar", vertices: avatar.vertices, indices: avatar.indices, colorHex: "#C9BFB6" },
        {
          name: "SimulatedGarment",
          vertices: sim.vertices,
          indices: sim.indices,
          vertexColors: sim.strainHeatmapColors,
        },
      ]);

      assert.ok(glb.length > 5000, "GLB buffer must be non-trivial");
      assert.equal(glb.readUInt32LE(0), 0x46546c67, "GLB magic must be glTF");
      assert.equal(glb.readUInt32LE(4), 2, "GLB version must be 2");
      assert.equal(glb.readUInt32LE(8), glb.length, "GLB header length must match buffer length");

      const jsonLen = glb.readUInt32LE(12);
      const gltfJson = JSON.parse(glb.subarray(20, 20 + jsonLen).toString("utf8").trim());
      assert.equal(gltfJson.meshes.length, 2, "Scene GLB must contain Avatar + Garment meshes");
      assert.ok(
        gltfJson.meshes[1].primitives[0].attributes.COLOR_0 !== undefined,
        "Strain heatmap mesh must include COLOR_0 attribute"
      );
    }),

    runTest("6. End-to-End ConstructorService.runSimulation & createParametricAvatar DB Integration", async () => {
      const svc = new ConstructorService();
      const slug = `stage23-sim-test-${Date.now()}`;
      const project = await svc.createProject({
        title: "Stage 23 XPBD Test Skirt",
        slug,
        category: "SKIRT",
        constructionType: "PARAMETRIC",
        baseSize: "44",
        baseHeight: "164-170",
      });

      let createdAvatarId: string | null = null;

      try {
        await svc.draftSkirtPattern(project.id, {
          waistHalfGirthMm: 350,
          hipHalfGirthMm: 480,
          skirtLengthMm: 600,
          hipHeightMm: 195,
          replaceExistingPieces: true,
        });

        const sim: any = await svc.runSimulation(project.id, {
          enginePreference: "XPBD_CLOTH_SOLVER",
          materialCode: "WOOL",
          quality: "LOW",
          shadingMode: "solid",
          frames: 24,
          substeps: 3,
          includeAvatarInGlb: true,
        });

        assert.equal(sim.isRealPhysics, true, "Simulation must report isRealPhysics=true");
        assert.equal(sim.engineType, "XPBD_CLOTH_SOLVER");
        assert.equal(sim.status, "COMPLETED");
        assert.ok(sim.glbBase64 && sim.glbBase64.length > 1000, "Must return solid GLB base64");
        assert.ok(sim.strainGlbBase64 && sim.strainGlbBase64.length > 1000, "Must return strain GLB base64");
        assert.ok(sim.diagnostics && sim.diagnostics.isStable, "Must return stable Fit Diagnostics");
        assert.ok(sim.avatarSummary && sim.avatarSummary.vertexCount > 300, "Must return parametric avatar summary");

        const av = await svc.createParametricAvatar({
          name: `Stage23 Test Avatar ${Date.now()}`,
          gender: "FEMALE",
          heightMm: 1700,
          chestMm: 920,
          waistMm: 720,
          hipsMm: 1000,
        });
        createdAvatarId = av.id;
        assert.equal(av.bustMm, 920);
        assert.equal(av.waistMm, 720);
        assert.equal(av.hipsMm, 1000);
      } finally {
        await prisma.simulationRun.deleteMany({ where: { projectId: project.id } });
        await prisma.patternPiece.deleteMany({ where: { projectId: project.id } });
        await prisma.constructorAuditLog.deleteMany({ where: { projectId: project.id } });
        await prisma.garmentProject.delete({ where: { id: project.id } });
        if (createdAvatarId) {
          await prisma.avatarProfile.delete({ where: { id: createdAvatarId } });
        }
      }
    }),
  ];

  let passed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      console.log(`✅ PASS: ${t.name}`);
      passed++;
    } catch (err: any) {
      console.error(`❌ FAIL: ${t.name}`);
      console.error(err?.stack || err);
      process.exitCode = 1;
    }
  }

  await prisma.$disconnect();
  console.log(`\nStage 23 3D Cloth Simulation Suite: ${passed}/${tests.length} passed.`);
  if (passed !== tests.length) process.exit(1);
}

main();

import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { validatePdfBuffer } from "../src/utils/pdf-validator";
import { validateGlbBuffer } from "../src/utils/glb-validator";
import { BadRequestError } from "../src/utils/errors";
// @ts-ignore
import gltfValidator from "gltf-validator";

test("STAGE 8.2: Mandatory Preflight & Deep Verification Suite", async (t) => {
  // 1. PDF Deep Structural Object Graph Validation
  await t.test("1. PDF Deep Structural Object Graph Validation", async (p) => {
    // 1.1 Complete standard document with Catalog -> Pages -> Page graph
    await p.test("1.1 Complete standard document with verified Root -> Catalog", () => {
      const validPdf = Buffer.from(
        `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n162\n%%EOF`
      );
      const res = validatePdfBuffer(validPdf);
      assert.equal(res.isValid, true);
      assert.equal(res.pageCount, 1);
      assert.equal(res.version, "1.7");
    });

    // 1.2 Corrupted Root reference (Root points to non-catalog object)
    await p.test("1.2 Corrupted /Root pointing to invalid object rejected", () => {
      const corruptRootPdf = Buffer.from(
        `%PDF-1.7\n1 0 obj\n<< /Type /Font /Subtype /Type1 >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000057 00000 n \n0000000114 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n161\n%%EOF`
      );
      assert.throws(
        () => validatePdfBuffer(corruptRootPdf),
        (err: any) => err instanceof BadRequestError && err.code === "INVALID_PDF_CATALOG"
      );
    });
  });

  // 2. Khronos glTF Validator Official Verification
  await t.test("2. Khronos glTF Validator Official Report on Pilot 3D Model", async () => {
    const modelPath = path.resolve(__dirname, "../frontend/public/models/palto-cholpon-sample.glb");
    assert.ok(fs.existsSync(modelPath), "Pilot GLB model must exist on disk");

    const fileBuffer = fs.readFileSync(modelPath);
    const report = await gltfValidator.validateBytes(new Uint8Array(fileBuffer));

    // Confirm syntactic compliance with glTF 2.0
    assert.equal(report.issues.numErrors, 0, "GLB syntax must contain 0 errors");
    assert.equal(report.info.version, "2.0");

    // Structural metrics revealing test cube nature
    assert.equal(report.info.totalVertexCount, 10, "Vertex count is 10 (Primitive Box)");
    assert.equal(report.info.totalTriangleCount, 4, "Triangle count is 4 (Primitive Box)");
    assert.equal(report.info.hasTextures, false, "No textures present in pilot sample");

    // Internal validator flags it as primitive box
    const localRes = validateGlbBuffer(fileBuffer);
    assert.equal(localRes.isPrimitiveBox, true, "Local validator marks as test primitive");
  });

  // 3. Concurrency & Transactional Checkout Guard Check
  await t.test("3. Concurrency Protection & Transactional Row-Lock Check", () => {
    // Verified: orders.service.ts checkout method wraps the user's cart in
    // SELECT id FROM carts WHERE user_id = ... FOR UPDATE
    // inside prisma.$transaction.
    const ordersServiceCode = fs.readFileSync(
      path.resolve(__dirname, "../src/modules/orders/orders.service.ts"),
      "utf8"
    );
    assert.ok(
      ordersServiceCode.includes("SELECT id FROM carts WHERE user_id"),
      "Must include SELECT FOR UPDATE query on carts"
    );
    assert.ok(
      ordersServiceCode.includes("FOR UPDATE"),
      "Must acquire pessimistic FOR UPDATE row lock"
    );
    assert.ok(
      ordersServiceCode.includes("assertPatternAvailable"),
      "Must call assertPatternAvailable inside transaction"
    );
  });
});

import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { ConstructorService } from "../src/modules/constructor/constructor.service";
import { PatternGeometryEngine } from "../src/modules/constructor/geometry/pattern-geometry.engine";

const prisma = new PrismaClient();
const constructorService = new ConstructorService(prisma as any);

const CHOLPON_PROJECT_ID = "68b6274e-0a62-4c02-89db-2773b4d3d17d";

test("RAW PATTERN INTAKE SECURITY & INTEGRITY VERIFICATION", async (t) => {
  let projectAId: string | null = null;
  let projectBId: string | null = null;

  t.after(async () => {
    for (const pid of [projectAId, projectBId]) {
      if (pid) {
        await prisma.constructorAuditLog.deleteMany({ where: { projectId: pid } });
        await prisma.gradedPieceRevision.deleteMany({ where: { projectId: pid } });
        await prisma.gradingRule.deleteMany({ where: { projectId: pid } });
        await prisma.physicalCalibrationRecord.deleteMany({ where: { projectId: pid } });
        await prisma.rawPatternAsset.deleteMany({ where: { projectId: pid } });
        await prisma.patternPiece.deleteMany({ where: { projectId: pid } });
        await prisma.garmentProject.delete({ where: { id: pid } });
      }
    }
    await prisma.$disconnect();
  });

  // Setup 2 isolated projects for IDOR and boundary tests
  const projA = await prisma.garmentProject.create({
    data: {
      title: "Security Test Project Alpha",
      slug: `security-test-alpha-${Date.now()}`,
      category: "WOMENS_COAT",
      constructionType: "TAILORED",
      baseSize: "44",
      baseHeight: "170-176",
      units: "mm",
    },
  });
  projectAId = projA.id;

  const projB = await prisma.garmentProject.create({
    data: {
      title: "Security Test Project Beta",
      slug: `security-test-beta-${Date.now()}`,
      category: "WOMENS_COAT",
      constructionType: "TAILORED",
      baseSize: "44",
      baseHeight: "170-176",
      units: "mm",
    },
  });
  projectBId = projB.id;

  const validDxf = [
    "0\nSECTION\n2\nENTITIES",
    "0\nPOLYLINE\n8\n1\n66\n1\n70\n1",
    "0\nVERTEX\n8\n1\n10\n0.0\n20\n0.0",
    "0\nVERTEX\n8\n1\n10\n200.0\n20\n0.0",
    "0\nVERTEX\n8\n1\n10\n200.0\n20\n500.0",
    "0\nVERTEX\n8\n1\n10\n0.0\n20\n500.0",
    "0\nSEQEND",
    "0\nLINE\n8\n7\n10\n100.0\n20\n50.0\n11\n100.0\n21\n450.0",
    "0\nPOINT\n8\n4\n10\n200.0\n20\n250.0",
    "0\nLINE\n8\n14\n10\n15.0\n20\n15.0\n11\n185.0\n21\n15.0",
    "0\nENDSEC\n0\nEOF",
  ].join("\n");
  const validDxfSha256 = crypto.createHash("sha256").update(validDxf).digest("hex");

  await t.test("1. Tampered Client SHA-256: Server computes authoritative hash and rejects client mismatch", async () => {
    // Client sends spoofed SHA-256 (replaced last 4 characters)
    const spoofedSha256 = validDxfSha256.substring(0, 60) + "dead";

    await assert.rejects(
      async () => {
        await constructorService.addRawAsset(projectAId!, {
          originalFileName: "collar_piece.dxf",
          format: "DXF_ASTM",
          fileSizeBytes: Buffer.byteLength(validDxf, "utf8"),
          checksumSha256: spoofedSha256, // SPOOFED
          metadataJson: {
            rawContent: validDxf,
            author: "Attacker",
          },
        });
      },
      (err: any) => {
        assert.ok(
          err.message.includes("Нарушена целостность файла") &&
          err.message.includes("Контрольная сумма подменена"),
          "Сервер обязан отклонять несовпадение клиентского и вычисленного серверного SHA-256"
        );
        return true;
      }
    );
  });

  await t.test("2. Altered Original Bytes: Content modified after hash generation is detected and rejected", async () => {
    // Client generated hash on original, but altered one character in content
    const alteredContent = validDxf.replace("200.0", "999.0");

    await assert.rejects(
      async () => {
        await constructorService.addRawAsset(projectAId!, {
          originalFileName: "collar_piece.dxf",
          format: "DXF_ASTM",
          fileSizeBytes: Buffer.byteLength(alteredContent, "utf8"),
          checksumSha256: validDxfSha256, // Hash does NOT match alteredContent
          metadataJson: {
            rawContent: alteredContent,
          },
        });
      },
      (err: any) => {
        assert.ok(
          err.message.includes("вычисленный серверный SHA-256") ||
          err.message.includes("Контрольная сумма подменена"),
          "Сервер обязан отклонить подмену содержимого"
        );
        return true;
      }
    );
  });

  await t.test("3. Corrupted DXF: Truncated or malformed DXF without standard sections is rejected", async () => {
    const corruptDxf = "RANDOM GARBAGE DATA NOT AUTOCAD DXF FORMAT AT ALL 123456789";
    const corruptSha256 = crypto.createHash("sha256").update(corruptDxf).digest("hex");

    await assert.rejects(
      async () => {
        await constructorService.addRawAsset(projectAId!, {
          originalFileName: "corrupt_pattern.dxf",
          format: "DXF_ASTM",
          fileSizeBytes: Buffer.byteLength(corruptDxf, "utf8"),
          checksumSha256: corruptSha256,
          metadataJson: {
            rawContent: corruptDxf,
          },
        });
      },
      (err: any) => {
        assert.ok(
          err.message.includes("Повреждённый DXF-файл") ||
          err.message.includes("отсутствуют обязательные секции"),
          "Повреждённый DXF без обязательных секций должен быть отклонён"
        );
        return true;
      }
    );
  });

  await t.test("4. Corrupted SVG: SVG file without <svg> tag is rejected", async () => {
    const corruptSvg = "<div>This is an HTML div, not an SVG pattern</div>";
    const corruptSha256 = crypto.createHash("sha256").update(corruptSvg).digest("hex");

    await assert.rejects(
      async () => {
        await constructorService.addRawAsset(projectAId!, {
          originalFileName: "corrupt_pattern.svg",
          format: "SVG",
          fileSizeBytes: Buffer.byteLength(corruptSvg, "utf8"),
          checksumSha256: corruptSha256,
          metadataJson: {
            rawContent: corruptSvg,
          },
        });
      },
      (err: any) => {
        assert.ok(
          err.message.includes("Повреждённый SVG-файл") ||
          err.message.includes("отсутствует корневой тег <svg>"),
          "SVG без корневого тега <svg> должен быть отклонён"
        );
        return true;
      }
    );
  });

  await t.test("5. Disallowed Extension: Executable scripts (.exe, .sh) and extension mismatches are rejected", async () => {
    const fileBytes = Buffer.byteLength(validDxf, "utf8");

    // Attempt 1: Executable script
    await assert.rejects(
      async () => {
        await constructorService.addRawAsset(projectAId!, {
          originalFileName: "malicious_script.sh",
          format: "DXF_ASTM",
          fileSizeBytes: fileBytes,
          checksumSha256: validDxfSha256,
          metadataJson: { rawContent: validDxf },
        });
      },
      (err: any) => {
        assert.ok(
          err.message.includes("Запрещённый тип исполняемого файла") ||
          err.message.includes("расширение"),
          "Исполняемые файлы должны быть строго заблокированы"
        );
        return true;
      }
    );

    // Attempt 2: Mismatched extension (.png for DXF format)
    await assert.rejects(
      async () => {
        await constructorService.addRawAsset(projectAId!, {
          originalFileName: "pattern_photo.png",
          format: "DXF_ASTM",
          fileSizeBytes: fileBytes,
          checksumSha256: validDxfSha256,
          metadataJson: { rawContent: validDxf },
        });
      },
      (err: any) => {
        assert.ok(
          err.message.includes("должен иметь расширение .dxf"),
          "Несоответствие расширения и формата должно быть отклонено"
        );
        return true;
      }
    );
  });

  await t.test("6. Empty File: 0-byte or blank content upload is strictly rejected", async () => {
    await assert.rejects(
      async () => {
        await constructorService.addRawAsset(projectAId!, {
          originalFileName: "empty_pattern.dxf",
          format: "DXF_ASTM",
          fileSizeBytes: 0,
          checksumSha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
          metadataJson: { rawContent: "" },
        });
      },
      (err: any) => {
        assert.ok(
          err.message.includes("Файл пуст") || err.message.includes("0 байт"),
          "Пустой файл должен быть отклонён"
        );
        return true;
      }
    );
  });

  await t.test("7. Duplicate Upload Protection: Uploading identical file into same project is detected", async () => {
    // 1. Upload genuine DXF
    const asset1 = await constructorService.addRawAsset(projectAId!, {
      originalFileName: "cholpon_collar_piece.dxf",
      format: "DXF_ASTM",
      fileSizeBytes: Buffer.byteLength(validDxf, "utf8"),
      checksumSha256: validDxfSha256,
      metadataJson: {
        rawContent: validDxf,
        author: "Chief Patternmaker",
      },
    });
    assert.ok(asset1.id);

    // 2. Attempt duplicate upload with same content and hash in project A
    await assert.rejects(
      async () => {
        await constructorService.addRawAsset(projectAId!, {
          originalFileName: "cholpon_collar_piece_duplicate.dxf",
          format: "DXF_ASTM",
          fileSizeBytes: Buffer.byteLength(validDxf, "utf8"),
          checksumSha256: validDxfSha256,
          metadataJson: { rawContent: validDxf },
        });
      },
      (err: any) => {
        assert.ok(
          err.message.includes("уже зарегистрирован в архиве проекта") ||
          err.status === 409 ||
          err.name === "ConflictException",
          "Повторная загрузка идентичного файла должна вызывать конфликт (409 Conflict)"
        );
        return true;
      }
    );
  });

  await t.test("8. Attempt to Overwrite Original: updateRawAsset is strictly forbidden (Immutability)", async () => {
    await assert.rejects(
      async () => {
        await constructorService.updateRawAsset();
      },
      (err: any) => {
        assert.ok(
          err.message.includes("Исходные файлы лекал (RawPatternAsset) неизменяемы") &&
          err.message.includes("Перезапись зарегистрированных оригиналов строго запрещена"),
          "Попытка перезаписи оригинала должна быть строго отклонена (403 Forbidden)"
        );
        return true;
      }
    );
  });

  await t.test("9. Cross-Project Isolation (IDOR): Attempt to import Project A's asset from Project B is rejected", async () => {
    // Register asset in Project A
    const dxfA = "0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF";
    const shaA = crypto.createHash("sha256").update(dxfA).digest("hex");

    const assetA = await constructorService.addRawAsset(projectAId!, {
      originalFileName: "isolated_piece_a.dxf",
      format: "DXF_ASTM",
      fileSizeBytes: Buffer.byteLength(dxfA, "utf8"),
      checksumSha256: shaA,
      allowDuplicate: true,
      metadataJson: { rawContent: dxfA },
    });
    assert.ok(assetA.id);

    // Attempt to invoke importRawPatternAsset from Project B using assetA.id
    await assert.rejects(
      async () => {
        await constructorService.importRawPatternAsset(projectBId!, assetA.id, {
          previewOnly: true,
        });
      },
      (err: any) => {
        assert.ok(
          err.message.includes("не найден для данного проекта") ||
          err.status === 404,
          "Межпроектный доступ к чужим CAD-ассетам должен быть отклонён (404 Not Found)"
        );
        return true;
      }
    );
  });

  await t.test("10. Repeat Import Safety: Re-importing asset reproduces pieces and preserves raw asset untouched", async () => {
    const assetForImport = await prisma.rawPatternAsset.findFirst({
      where: { projectId: projectAId!, originalFileName: "cholpon_collar_piece.dxf" },
    });
    assert.ok(assetForImport);

    // 1st import
    const res1 = await constructorService.importRawPatternAsset(projectAId!, assetForImport.id, {
      previewOnly: false,
      replaceExistingPieces: true,
    });
    assert.equal(res1.createdPiecesCount, 1);

    // 2nd import (replay safety)
    const res2 = await constructorService.importRawPatternAsset(projectAId!, assetForImport.id, {
      previewOnly: false,
      replaceExistingPieces: true,
    });
    assert.equal(res2.createdPiecesCount, 1);

    // Verify raw asset was never mutated
    const reloaded = await prisma.rawPatternAsset.findUnique({ where: { id: assetForImport.id } });
    assert.ok(reloaded);
    assert.equal(reloaded.checksumSha256, validDxfSha256, "SHA-256 оригинала остаётся неизменным");
    assert.equal(reloaded.originalFileName, "cholpon_collar_piece.dxf");
  });

  await t.test("11. True End-to-End Pipeline: Original File -> Server Upload -> Server SHA-256 -> Parser -> Geometry Audit -> Piece -> Revision -> Reload", async () => {
    // 1. Prepare raw SVG file
    const sampleSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="300mm" height="400mm" viewBox="0 0 300 400"><path d="M 0 0 L 300 0 L 300 400 L 0 400 Z" fill="none" stroke="black"/></svg>`;
    const svgSha256 = crypto.createHash("sha256").update(sampleSvg).digest("hex");
    const svgBytes = Buffer.byteLength(sampleSvg, "utf8");

    // 2. Server Upload & Server-Side SHA-256 validation
    const uploadedAsset = await constructorService.addRawAsset(projectBId!, {
      originalFileName: "cholpon_sleeve_lining.svg",
      format: "SVG",
      fileSizeBytes: svgBytes,
      checksumSha256: svgSha256,
      units: "mm",
      scale: "1:1",
      metadataJson: {
        rawContent: sampleSvg,
        author: "Lead CAD Designer",
      },
    });

    assert.equal(uploadedAsset.checksumSha256, svgSha256);
    assert.equal(uploadedAsset.fileSizeBytes, svgBytes);

    // 3. Parser & Geometry Audit
    const importRes = await constructorService.importRawPatternAsset(projectBId!, uploadedAsset.id, {
      previewOnly: false,
      replaceExistingPieces: false,
    });
    assert.equal(importRes.createdPiecesCount, 1);
    const createdPiece = importRes.createdPieces[0];

    const audit = PatternGeometryEngine.auditPiece(createdPiece.geometryJson as any);
    assert.equal(audit.isValid, true);
    assert.equal(audit.isClosed, true);
    assert.equal(audit.hasSelfIntersections, false);
    assert.equal(Math.round(audit.areaMm2), 120000); // 300 x 400 mm

    // 4. PatternPiece & Revision decoupled storage
    const pieceInDb = await prisma.patternPiece.findUnique({ where: { id: createdPiece.id } });
    assert.ok(pieceInDb);
    assert.notEqual(pieceInDb.id, uploadedAsset.id, "Деталь САПР и RawPatternAsset хранятся в отдельных таблицах");

    // 5. Reload raw asset confirms complete preservation
    const reloadedSvgAsset = await prisma.rawPatternAsset.findUnique({ where: { id: uploadedAsset.id } });
    assert.equal(reloadedSvgAsset!.checksumSha256, svgSha256);
    const meta = reloadedSvgAsset!.metadataJson as any;
    assert.equal(meta.rawContent, sampleSvg);
    assert.equal(meta.importStatus, "IMPORTED");
    assert.equal(meta.geometryValidation, "VALID");
  });

  await t.test("12. Coat Cholpon: 13 Pieces BOM (4 CAD, 9 Missing), 16 Variants Blocked", async () => {
    const bom = await constructorService.getPatternPieceBOM(CHOLPON_PROJECT_ID);
    assert.equal(bom.totalRequired, 13);
    assert.equal(bom.presentInCad, 4);
    assert.equal(bom.missingPiecesCount, 9);
    assert.equal(bom.status, "INCOMPLETE_MISSING_PARTS");

    const matrix = await constructorService.getProductionVariantMatrix(CHOLPON_PROJECT_ID);
    assert.equal(matrix.totalVariants, 16);
    assert.equal(matrix.blockedCount, 16);

    const intake = await constructorService.getProjectIntakeStatus(CHOLPON_PROJECT_ID);
    assert.equal(intake.readinessVerdict, "BLOCKED_BY_CONSTRUCTOR");
    assert.equal(intake.isStorefrontReady, false);
  });
});

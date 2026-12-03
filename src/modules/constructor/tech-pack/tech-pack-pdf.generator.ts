/**
 * Stage 24 — Production Tech Pack Multi-Page PDF 1.4 Generator
 * Self-hosted, zero external binary dependencies.
 * Generates a 5-page A4 production Tech Pack PDF containing:
 *  Page 1: Cover, Product Metadata, Production Lifecycle Status, Vector Front & Back Technical Sketches
 *  Page 2: Cut Pieces Table, Measurements & Ease Allowances, Seams & Seam Allowances
 *  Page 3: Size Specification Grid (40-54) with Control Measurements, Grading Deltas & Tolerances
 *  Page 4: Bill of Materials (BOM) & Hardware / Trims Specification (never fabricates missing costs/consumption)
 *  Page 5: Sewing Sequence, Quality Control, Pattern Audit, Digital (XPBD) & Physical Validation Protocol
 */

import { TechPackDocument } from "./tech-pack.types";

const A4_W = 595.28;
const A4_H = 841.89;
const MARGIN = 42;

const CYR_MAP: Record<string, string> = {
  А: "A", Б: "B", В: "V", Г: "G", Д: "D", Е: "E", Ё: "Yo", Ж: "Zh", З: "Z", И: "I", Й: "Y",
  К: "K", Л: "L", М: "M", Н: "N", О: "O", П: "P", Р: "R", С: "S", Т: "T", У: "U", Ф: "F",
  Х: "Kh", Ц: "Ts", Ч: "Ch", Ш: "Sh", Щ: "Shch", Ъ: "", Ы: "Y", Ь: "", Э: "E", Ю: "Yu", Я: "Ya",
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh", з: "z", и: "i", й: "y",
  к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f",
  х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
  "—": "-", "–": "-", "«": "\"", "»": "\"", "№": "#", "±": "+/-", "²": "2",
};

function toPdfAscii(input: string | null | undefined, maxLen = 110): string {
  if (!input) return "-";
  let out = "";
  for (const ch of String(input)) {
    if (CYR_MAP[ch] !== undefined) out += CYR_MAP[ch];
    else if (ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) <= 126) out += ch;
    else out += " ";
  }
  out = out.replace(/\s+/g, " ").trim();
  if (out.length > maxLen) out = out.slice(0, maxLen - 3) + "...";
  return out.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

class PdfPageBuilder {
  private ops: string[] = [];

  public rect(x: number, y: number, w: number, h: number, fillRgb?: [number, number, number], strokeRgb?: [number, number, number]) {
    this.ops.push("q");
    if (fillRgb) this.ops.push(`${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg`);
    if (strokeRgb) this.ops.push(`${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG 0.6 w`);
    this.ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re ${fillRgb && strokeRgb ? "B" : fillRgb ? "f" : "S"}`);
    this.ops.push("Q");
  }

  public line(x1: number, y1: number, x2: number, y2: number, rgb: [number, number, number] = [0.78, 0.78, 0.78], width = 0.5) {
    this.ops.push(`q ${rgb[0]} ${rgb[1]} ${rgb[2]} RG ${width} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S Q`);
  }

  public text(x: number, y: number, str: string, size = 9, bold = false, rgb: [number, number, number] = [0.12, 0.12, 0.12], maxLen = 110) {
    const font = bold ? "/F2" : "/F1";
    this.ops.push(`BT ${font} ${size} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg ${x.toFixed(2)} ${y.toFixed(2)} Td (${toPdfAscii(str, maxLen)}) Tj ET`);
  }

  public polyline(pts: Array<{ x: number; y: number }>, closed = true, rgb: [number, number, number] = [0.18, 0.14, 0.13], width = 1.0) {
    if (pts.length < 2) return;
    this.ops.push(`q ${rgb[0]} ${rgb[1]} ${rgb[2]} RG ${width} w`);
    this.ops.push(`${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)} m`);
    for (let i = 1; i < pts.length; i++) {
      this.ops.push(`${pts[i].x.toFixed(2)} ${pts[i].y.toFixed(2)} l`);
    }
    this.ops.push(closed ? "h S Q" : "S Q");
  }

  public drawHeaderFooter(doc: TechPackDocument, pageNum: number, totalPages: number, sectionTitle: string) {
    // Top bar
    this.rect(0, A4_H - 48, A4_W, 48, [0.14, 0.12, 0.12]);
    this.text(MARGIN, A4_H - 24, `LEKALOZHIYDE PRODUCTION TECH PACK  |  ${doc.articleCode}`, 10, true, [0.95, 0.92, 0.89]);
    this.text(MARGIN, A4_H - 38, `${sectionTitle}  -  ${doc.title}`, 8.5, false, [0.80, 0.62, 0.60]);
    this.text(A4_W - 140, A4_H - 26, `v${doc.documentVersion} | ${doc.productionStatus}`, 8, true, [0.95, 0.92, 0.89]);

    // Bottom footer
    this.line(MARGIN, 34, A4_W - MARGIN, 34, [0.82, 0.82, 0.82], 0.5);
    this.text(MARGIN, 20, `Generated: ${doc.generatedAt.slice(0, 19).replace("T", " ")} UTC | Project v${doc.projectVersion}`, 7.5, false, [0.45, 0.45, 0.45]);
    this.text(A4_W - 105, 20, `Page ${pageNum} / ${totalPages}`, 8, true, [0.35, 0.35, 0.35]);
  }

  public getStream(): string {
    return this.ops.join("\n");
  }
}

export class TechPackPdfGenerator {
  public static generate(doc: TechPackDocument): Buffer {
    const pages: PdfPageBuilder[] = [];
    const totalPages = 5;

    // ==================== PAGE 1: COVER + TECHNICAL SKETCHES ====================
    const p1 = new PdfPageBuilder();
    p1.drawHeaderFooter(doc, 1, totalPages, "1-3. Title Page & Technical Sketches (Front / Back)");

    let y = A4_H - 78;
    p1.text(MARGIN, y, doc.title, 18, true, [0.14, 0.11, 0.11], 70);
    y -= 20;
    p1.text(MARGIN, y, `Article / SKU: ${doc.articleCode}   |   Category: ${doc.category}   |   Construction: ${doc.constructionType}`, 9.5, false, [0.35, 0.30, 0.30]);
    y -= 16;
    p1.text(MARGIN, y, `Base Size: ${doc.baseSize}   |   Base Height: ${doc.baseHeight}   |   Lifecycle Status: ${doc.productionStatus}`, 9.5, true, [0.55, 0.28, 0.26]);

    // Status Summary Box
    y -= 56;
    p1.rect(MARGIN, y, A4_W - MARGIN * 2, 44, [0.96, 0.95, 0.94], [0.82, 0.78, 0.76]);
    p1.text(MARGIN + 10, y + 28, "Validation Gatekeeper Summary:", 8.5, true);
    p1.text(
      MARGIN + 10,
      y + 12,
      `Geometry: ${doc.statusBreakdown.hasValidGeometry ? "PASS" : "CHECK"}  |  3D XPBD: ${doc.statusBreakdown.hasDigitalSimulation ? "SIMULATED" : "NO"}  |  Physical Verification: ${doc.statusBreakdown.hasPhysicalVerification ? "VERIFIED" : "NOT VERIFIED"}`,
      8.5,
      false,
      [0.2, 0.2, 0.2]
    );

    // Front & Back Technical Sketches (Vector Outlines from Real Pattern Pieces)
    y -= 24;
    p1.text(MARGIN, y, "TECHNICAL SKETCH — FRONT VIEW & BACK VIEW (Generated from CAD Geometry)", 10, true, [0.16, 0.14, 0.14]);
    const boxY = y - 340;
    const boxW = (A4_W - MARGIN * 2 - 16) / 2;
    const boxH = 325;

    // Front Sketch Box
    p1.rect(MARGIN, boxY, boxW, boxH, [0.99, 0.99, 0.99], [0.75, 0.75, 0.75]);
    p1.text(MARGIN + 10, boxY + boxH - 16, "FRONT (Pered / Polochka)", 9, true, [0.3, 0.25, 0.25]);
    this.drawSketchInBox(p1, doc.technicalSketch.frontOutlines, MARGIN + 14, boxY + 14, boxW - 28, boxH - 40);

    // Back Sketch Box
    const backX = MARGIN + boxW + 16;
    p1.rect(backX, boxY, boxW, boxH, [0.99, 0.99, 0.99], [0.75, 0.75, 0.75]);
    p1.text(backX + 10, boxY + boxH - 16, "BACK (Spinka / Zadnee polotnishche)", 9, true, [0.3, 0.25, 0.25]);
    this.drawSketchInBox(p1, doc.technicalSketch.backOutlines, backX + 14, boxY + 14, boxW - 28, boxH - 40);

    // Description / Notes Box
    const descY = boxY - 82;
    p1.rect(MARGIN, descY, A4_W - MARGIN * 2, 68, [0.97, 0.97, 0.97], [0.85, 0.85, 0.85]);
    p1.text(MARGIN + 10, descY + 52, "Product Description / Constructor Notes:", 8.5, true);
    p1.text(MARGIN + 10, descY + 34, doc.description || "Constructive pattern package generated from LEKALOZHIYDE CAD.", 8.5, false, [0.25, 0.25, 0.25], 105);
    p1.text(MARGIN + 10, descY + 16, `Total Pattern Pieces: ${doc.cutPieces.length}   |   Seams Defined: ${doc.seams.length}   |   BOM Items: ${doc.bom.length}`, 8.5, false, [0.35, 0.35, 0.35]);

    pages.push(p1);

    // ==================== PAGE 2: CUT PIECES, MEASUREMENTS, EASE, SEAMS ====================
    const p2 = new PdfPageBuilder();
    p2.drawHeaderFooter(doc, 2, totalPages, "4-6 & 10. Cut Pieces, Measurements, Ease & Seams");

    y = A4_H - 72;
    p2.text(MARGIN, y, "4. CUT PIECES TABLE (Tablitsa detaley kroya)", 10, true);
    y -= 18;
    p2.rect(MARGIN, y - 4, A4_W - MARGIN * 2, 16, [0.91, 0.89, 0.88]);
    p2.text(MARGIN + 4, y, "Piece Name", 8, true);
    p2.text(MARGIN + 170, y, "Category", 8, true);
    p2.text(MARGIN + 245, y, "Qty", 8, true);
    p2.text(MARGIN + 280, y, "Fold", 8, true);
    p2.text(MARGIN + 325, y, "Material", 8, true);
    p2.text(MARGIN + 410, y, "Area cm2", 8, true);
    p2.text(MARGIN + 468, y, "Allow mm", 8, true);
    y -= 16;

    for (const piece of doc.cutPieces.slice(0, 12)) {
      p2.text(MARGIN + 4, y, piece.name, 8, false, [0.15, 0.15, 0.15], 32);
      p2.text(MARGIN + 170, y, piece.pieceCategory, 8);
      p2.text(MARGIN + 245, y, String(piece.quantity), 8);
      p2.text(MARGIN + 280, y, piece.isSymmetric ? "Yes" : "No", 8);
      p2.text(MARGIN + 325, y, piece.materialName, 8, false, [0.15, 0.15, 0.15], 16);
      p2.text(MARGIN + 410, y, piece.areaCm2.toFixed(1), 8);
      p2.text(MARGIN + 468, y, `${piece.seamAllowanceMm} mm`, 8);
      p2.line(MARGIN, y - 4, A4_W - MARGIN, y - 4, [0.90, 0.90, 0.90], 0.3);
      y -= 15;
    }

    // Measurements & Ease side by side
    y -= 16;
    const measStartY = y;
    p2.text(MARGIN, y, "5. MEASUREMENTS (Merki izdeliya, mm)", 9.5, true);
    p2.text(MARGIN + 265, y, "6. EASE ALLOWANCES (Pribavki, mm)", 9.5, true);
    y -= 16;

    let my = y;
    for (const m of doc.measurements.slice(0, 12)) {
      p2.text(MARGIN + 4, my, `${m.label}:`, 8, false, [0.25, 0.25, 0.25], 34);
      p2.text(MARGIN + 190, my, m.valueMm !== null ? `${m.valueMm} mm` : "-", 8, true);
      my -= 14;
    }

    let ey = y;
    for (const e of doc.easeAllowances.slice(0, 12)) {
      p2.text(MARGIN + 269, ey, `${e.label}:`, 8, false, [0.25, 0.25, 0.25], 34);
      p2.text(MARGIN + 455, ey, e.valueMm !== null ? `${e.valueMm} mm` : "-", 8, true);
      ey -= 14;
    }

    y = Math.min(my, ey, measStartY - 120) - 18;
    p2.text(MARGIN, y, "10. SEAMS & SEAM ALLOWANCES (Shvy i pripuski)", 10, true);
    y -= 18;
    p2.rect(MARGIN, y - 4, A4_W - MARGIN * 2, 16, [0.91, 0.89, 0.88]);
    p2.text(MARGIN + 4, y, "Seam Name", 8, true);
    p2.text(MARGIN + 150, y, "Piece A", 8, true);
    p2.text(MARGIN + 280, y, "Piece B", 8, true);
    p2.text(MARGIN + 405, y, "Type", 8, true);
    p2.text(MARGIN + 465, y, "Allow", 8, true);
    y -= 15;

    if (doc.seams.length === 0) {
      p2.text(MARGIN + 4, y, "Standard assembly seams per piece seamAllowanceMm (no custom SeamConnection overrides).", 8, false, [0.4, 0.4, 0.4]);
    } else {
      for (const s of doc.seams.slice(0, 10)) {
        p2.text(MARGIN + 4, y, s.name, 8, false, [0.15, 0.15, 0.15], 26);
        p2.text(MARGIN + 150, y, s.pieceA, 8, false, [0.15, 0.15, 0.15], 22);
        p2.text(MARGIN + 280, y, s.pieceB, 8, false, [0.15, 0.15, 0.15], 22);
        p2.text(MARGIN + 405, y, s.seamType, 8);
        p2.text(MARGIN + 465, y, `${s.allowanceMm} mm`, 8);
        y -= 14;
      }
    }

    pages.push(p2);

    // ==================== PAGE 3: SIZE SPECIFICATION GRID (40-54) ====================
    const p3 = new PdfPageBuilder();
    p3.drawHeaderFooter(doc, 3, totalPages, "7. Size Specification Grid (40-54) & Grading Rules");

    y = A4_H - 72;
    p3.text(MARGIN, y, `7. SIZE SPECIFICATION TABLE (Base Size: ${doc.sizeSpecification.baseSize}, Height: ${doc.sizeSpecification.heightCode})`, 10, true);
    y -= 16;
    p3.text(MARGIN, y, doc.sizeSpecification.gradingSummary, 8.5, false, [0.35, 0.35, 0.35], 110);
    y -= 22;

    p3.rect(MARGIN, y - 4, A4_W - MARGIN * 2, 18, [0.91, 0.89, 0.88]);
    p3.text(MARGIN + 4, y, "Size", 8, true);
    p3.text(MARGIN + 48, y, "Bust mm", 8, true);
    p3.text(MARGIN + 110, y, "Waist mm", 8, true);
    p3.text(MARGIN + 172, y, "Hips mm", 8, true);
    p3.text(MARGIN + 235, y, "Width mm", 8, true);
    p3.text(MARGIN + 300, y, "Length mm", 8, true);
    p3.text(MARGIN + 368, y, "dW vs Base", 8, true);
    p3.text(MARGIN + 432, y, "dL vs Base", 8, true);
    p3.text(MARGIN + 482, y, "Tol", 8, true);
    y -= 18;

    for (const row of doc.sizeSpecification.rows) {
      const isBase = row.sizeCode === doc.sizeSpecification.baseSize;
      if (isBase) p3.rect(MARGIN, y - 4, A4_W - MARGIN * 2, 16, [0.97, 0.93, 0.92]);
      p3.text(MARGIN + 4, y, isBase ? `${row.sizeCode}*` : row.sizeCode, 8.5, isBase);
      p3.text(MARGIN + 48, y, String(row.chestGirthMm), 8.5);
      p3.text(MARGIN + 110, y, String(row.waistGirthMm), 8.5);
      p3.text(MARGIN + 172, y, String(row.hipGirthMm), 8.5);
      p3.text(MARGIN + 235, y, row.garmentWidthMm.toFixed(1), 8.5);
      p3.text(MARGIN + 300, y, row.garmentLengthMm.toFixed(1), 8.5);
      p3.text(MARGIN + 368, y, `${row.deltaWidthFromBaseMm >= 0 ? "+" : ""}${row.deltaWidthFromBaseMm.toFixed(1)}`, 8.5);
      p3.text(MARGIN + 432, y, `${row.deltaLengthFromBaseMm >= 0 ? "+" : ""}${row.deltaLengthFromBaseMm.toFixed(1)}`, 8.5);
      p3.text(MARGIN + 482, y, `+/-${row.toleranceMm}`, 8.5);
      p3.line(MARGIN, y - 4, A4_W - MARGIN, y - 4, [0.88, 0.88, 0.88], 0.35);
      y -= 18;
    }

    y -= 14;
    p3.text(MARGIN, y, "* Base reference size. All tolerances are production cutting & sewing tolerances in millimeters.", 8, false, [0.45, 0.45, 0.45]);
    pages.push(p3);

    // ==================== PAGE 4: BOM & HARDWARE / TRIMS ====================
    const p4 = new PdfPageBuilder();
    p4.drawHeaderFooter(doc, 4, totalPages, "8-9. Bill of Materials (BOM) & Hardware / Trims");

    y = A4_H - 72;
    p4.text(MARGIN, y, "8. BILL OF MATERIALS (BOM — Blank cells indicate unentered real consumption/price)", 9.5, true);
    y -= 18;

    p4.rect(MARGIN, y - 4, A4_W - MARGIN * 2, 16, [0.91, 0.89, 0.88]);
    p4.text(MARGIN + 4, y, "Type", 7.5, true);
    p4.text(MARGIN + 82, y, "Name", 7.5, true);
    p4.text(MARGIN + 208, y, "Article", 7.5, true);
    p4.text(MARGIN + 275, y, "Unit", 7.5, true);
    p4.text(MARGIN + 312, y, "Consump.", 7.5, true);
    p4.text(MARGIN + 368, y, "Supplier", 7.5, true);
    p4.text(MARGIN + 455, y, "Cost", 7.5, true);
    y -= 16;

    for (const item of doc.bom.slice(0, 18)) {
      p4.text(MARGIN + 4, y, item.type, 7.5, true, [0.3, 0.25, 0.25], 14);
      p4.text(MARGIN + 82, y, item.name, 7.5, false, [0.15, 0.15, 0.15], 24);
      p4.text(MARGIN + 208, y, item.articleCode || "-", 7.5, false, [0.25, 0.25, 0.25], 13);
      p4.text(MARGIN + 275, y, item.unit || "-", 7.5);
      p4.text(MARGIN + 312, y, item.consumption !== null ? String(item.consumption) : "-", 7.5);
      p4.text(MARGIN + 368, y, item.supplier || "-", 7.5, false, [0.25, 0.25, 0.25], 16);
      p4.text(MARGIN + 455, y, item.unitCost !== null ? `${item.unitCost} ${item.currency}` : "-", 7.5);
      p4.line(MARGIN, y - 4, A4_W - MARGIN, y - 4, [0.90, 0.90, 0.90], 0.3);
      y -= 16;
    }

    y -= 20;
    p4.text(MARGIN, y, "9. HARDWARE & TRIMS SUMMARY (Furnitura)", 9.5, true);
    y -= 16;
    if (doc.hardwareAndTrims.length === 0) {
      p4.text(MARGIN + 4, y, "No hardware/trims entered yet in BOM.", 8.5, false, [0.45, 0.45, 0.45]);
    } else {
      for (const h of doc.hardwareAndTrims.slice(0, 10)) {
        p4.text(
          MARGIN + 4,
          y,
          `- [${h.type}] ${h.name} | Art: ${h.articleCode || "-"} | Qty: ${h.consumption !== null ? `${h.consumption} ${h.unit}` : "-"} | Notes: ${h.notes || "-"}`,
          8,
          false,
          [0.2, 0.2, 0.2],
          105
        );
        y -= 14;
      }
    }

    pages.push(p4);

    // ==================== PAGE 5: SEWING SEQUENCE, QC, AUDIT & VALIDATION ====================
    const p5 = new PdfPageBuilder();
    p5.drawHeaderFooter(doc, 5, totalPages, "11-15. Sewing Sequence, QC, Audit & Validation Protocol");

    y = A4_H - 72;
    p5.text(MARGIN, y, "11. SEWING TECHNOLOGY SEQUENCE (Tekhnologicheskaya posledovatelnost poshiva)", 9.5, true);
    y -= 16;
    for (let i = 0; i < Math.min(12, doc.sewingSequence.length); i++) {
      p5.text(MARGIN + 8, y, `${i + 1}. ${doc.sewingSequence[i]}`, 8, false, [0.18, 0.18, 0.18], 102);
      y -= 13;
    }

    y -= 14;
    p5.text(MARGIN, y, "12. QUALITY CONTROL CHECKLIST (Kontrol kachestva)", 9.5, true);
    y -= 16;
    for (const qc of doc.qualityControlChecklist.slice(0, 8)) {
      p5.text(MARGIN + 8, y, `[ ] ${qc}`, 8, false, [0.18, 0.18, 0.18], 102);
      y -= 13;
    }

    y -= 14;
    p5.text(MARGIN, y, "13. PATTERN GEOMETRY AUDIT", 9.5, true);
    y -= 15;
    p5.text(
      MARGIN + 8,
      y,
      `Status: ${doc.patternAudit.isValid ? "VALID (0 critical errors)" : "ERRORS DETECTED"}  |  Pieces Checked: ${doc.patternAudit.piecesChecked}  |  Warnings: ${doc.patternAudit.warnings.length}`,
      8.5,
      true,
      doc.patternAudit.isValid ? [0.12, 0.48, 0.28] : [0.75, 0.15, 0.15]
    );

    y -= 24;
    p5.text(MARGIN, y, "14. DIGITAL (XPBD 3D) & PHYSICAL VALIDATION PROTOCOL", 9.5, true);
    y -= 16;
    const ds = doc.validationSummary.digitalSimulation;
    p5.text(
      MARGIN + 8,
      y,
      `Digital 3D Physics: ${ds.available ? `${ds.engineType} (isRealPhysics=${ds.isRealPhysics}) | Fit: ${ds.fitStatus} | Max Strain: ${ds.maxStrainPercent ?? "-"}%` : "Not run yet"}`,
      8,
      false,
      [0.2, 0.2, 0.2],
      105
    );
    y -= 15;

    const pv = doc.validationSummary.physicalVerification;
    if (pv) {
      p5.rect(MARGIN, y - 54, A4_W - MARGIN * 2, 62, [0.92, 0.98, 0.94], [0.20, 0.60, 0.35]);
      p5.text(MARGIN + 10, y - 8, `PHYSICALLY VERIFIED  |  Protocol #${pv.protocolNumber}`, 8.5, true, [0.10, 0.45, 0.22]);
      p5.text(MARGIN + 10, y - 24, `Specialist: ${pv.specialistName}  |  Date: ${pv.verifiedAt}`, 8, false);
      p5.text(MARGIN + 10, y - 40, `Notes: ${pv.testNotes}`, 8, false, [0.2, 0.2, 0.2], 100);
    } else {
      p5.rect(MARGIN, y - 44, A4_W - MARGIN * 2, 50, [0.99, 0.95, 0.92], [0.78, 0.45, 0.20]);
      p5.text(MARGIN + 10, y - 10, "PHYSICAL VERIFICATION: NOT COMPLETED", 8.5, true, [0.68, 0.28, 0.10]);
      p5.text(MARGIN + 10, y - 28, "Digital tests & 3D simulation do NOT grant PHYSICALLY_VERIFIED status. Physical garment fitting required.", 8, false, [0.35, 0.22, 0.15], 105);
    }

    pages.push(p5);

    return this.assemblePdf(pages);
  }

  private static drawSketchInBox(
    page: PdfPageBuilder,
    outlines: Array<{ name: string; points: Array<{ x: number; y: number }> }>,
    x: number,
    y: number,
    w: number,
    h: number
  ) {
    const valid = outlines.filter((o) => o.points.length >= 3);
    if (valid.length === 0) {
      page.text(x + 20, y + h / 2, "No contour geometry available", 8.5, false, [0.5, 0.5, 0.5]);
      return;
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const o of valid) {
      for (const pt of o.points) {
        if (pt.x < minX) minX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y > maxY) maxY = pt.y;
      }
    }
    const spanX = Math.max(10, maxX - minX);
    const spanY = Math.max(10, maxY - minY);
    const scale = Math.min((w * 0.85) / spanX, (h * 0.85) / spanY);
    const offsetX = x + (w - spanX * scale) / 2;
    const offsetY = y + (h - spanY * scale) / 2;

    for (const o of valid) {
      const mapped = o.points.map((pt) => ({
        x: offsetX + (pt.x - minX) * scale,
        // Invert Y because CAD Y grows downward, PDF Y grows upward
        y: offsetY + (maxY - pt.y) * scale,
      }));
      page.polyline(mapped, true, [0.22, 0.18, 0.17], 1.1);
    }
  }

  private static assemblePdf(pages: PdfPageBuilder[]): Buffer {
    const objects: string[] = [];
    // 1: Catalog, 2: Pages, 3: Font F1 (Helvetica), 4: Font F2 (Helvetica-Bold)
    const pageObjNums: number[] = [];
    const contentObjNums: number[] = [];

    let nextObj = 5;
    for (let i = 0; i < pages.length; i++) {
      pageObjNums.push(nextObj++);
      contentObjNums.push(nextObj++);
    }

    objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj");
    objects.push(`2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${pages.length} >>\nendobj`);
    objects.push("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj");
    objects.push("4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj");

    for (let i = 0; i < pages.length; i++) {
      const stream = pages[i].getStream();
      const streamBytes = Buffer.byteLength(stream, "utf8");
      objects.push(
        `${pageObjNums[i]} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W} ${A4_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNums[i]} 0 R >>\nendobj`
      );
      objects.push(
        `${contentObjNums[i]} 0 obj\n<< /Length ${streamBytes} >>\nstream\n${stream}\nendstream\nendobj`
      );
    }

    let pdf = "%PDF-1.4\n";
    const offsets: number[] = [0];
    for (const obj of objects) {
      offsets.push(Buffer.byteLength(pdf, "utf8"));
      pdf += obj + "\n";
    }

    const xrefOffset = Buffer.byteLength(pdf, "utf8");
    pdf += `xref\n0 ${objects.length + 1}\n`;
    pdf += "0000000000 65535 f \n";
    for (let i = 1; i <= objects.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

    return Buffer.from(pdf, "utf8");
  }
}

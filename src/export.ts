import express from "express";
import fs from "fs";
import path from "path";
import ExcelJS from "exceljs";
import { pool } from "./db";

const router = express.Router();

// Export completed tasks to Excel. Writes to C:\\test\\DailyReport.xlsx by default.
router.post("/excel", async (req, res) => {
  const outPath = req.body?.path || process.env.EXPORT_PATH || "C:\\test\\DailyReport.xlsx";
  const outDir = path.dirname(outPath);
  const sheetName = req.body?.sheetName || process.env.EXPORT_SHEET || "Htet Aung Win";

  try {
    // Ensure directory exists
    fs.mkdirSync(outDir, { recursive: true });

    const result = await pool.query(
      "SELECT id, title, description, completed, created_at FROM tasks WHERE completed = true ORDER BY created_at DESC"
    );
    const rows = result.rows;

    const workbook = new ExcelJS.Workbook();

    // If file exists, load it; otherwise start with a blank workbook
    if (fs.existsSync(outPath)) {
      await workbook.xlsx.readFile(outPath);
    }

    let sheet = workbook.getWorksheet(sheetName);
    if (!sheet) {
      // create sheet if missing
      sheet = workbook.addWorksheet(sheetName);
    }

    // Find first empty row starting at row 3, checking column 2
    let firstEmpty = 3;
    const maxRow = Math.max(sheet.rowCount, 3);
    for (let r = 3; r <= maxRow; r++) {
      const cell = sheet.getRow(r).getCell(2).value; // column 2
      const isEmpty = cell === null || cell === undefined || String(cell).trim() === "";
      if (isEmpty) {
        firstEmpty = r;
        break;
      }
      // if reached last existing row and it's not empty, append after it
      if (r === maxRow) {
        firstEmpty = maxRow + 1;
      }
    }

    // Write each completed task into subsequent empty rows
    let writeRow = firstEmpty;
    for (const r of rows) {
      const rowObj = sheet.getRow(writeRow);

      // Column mapping (skip column A):
      // B: Date, C: Today's work (title), D: Tomorrow, E: Issues (description), F: Shared items
      const dateVal = r.created_at ? new Date(r.created_at) : new Date();
      // Write an actual Date value and apply number format and right alignment for column B
      const dateCell = rowObj.getCell(2);
      dateCell.value = dateVal; // B
      dateCell.numFmt = 'yyyy/m/d';
      dateCell.alignment = { horizontal: 'right' };
      // C: Title - Description
      const title = r.title ? String(r.title).trim() : "";
      const desc = r.description ? String(r.description).trim() : "";
      rowObj.getCell(3).value = desc ? `${title} - ${desc}` : title; // C
      rowObj.getCell(4).value = ""; // D (Tomorrow)
      rowObj.getCell(5).value = "特になし"; // E
      rowObj.getCell(6).value = "なし"; // F

      rowObj.commit();
      writeRow++;
    }

    await workbook.xlsx.writeFile(outPath);

    res.json({ ok: true, path: outPath, count: rows.length, sheet: sheetName, firstRow: firstEmpty });
  } catch (error: any) {
    res.status(500).json({ error: error.message || String(error) });
  }
});

export default router;

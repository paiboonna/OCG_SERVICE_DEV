const express = require("express");
const fs = require("fs");
const path = require("path");

const router = express.Router();
const dataPath = path.join(__dirname, "..", "data", "import_preview.json");
const LEVEL_TYPES = {
  1: "แผนงาน",
  2: "ผลผลิต/โครงการ",
  3: "กิจกรรมหลัก",
  4: "กิจกรรมรอง",
  5: "รายการ",
  6: "กลุ่ม",
  7: "รายการย่อย",
};

function normalizeHeader(value) {
  return String(value ?? "").replace(/\s+/g, "").toLowerCase();
}

function getNormalizedLevel(value) {
  return String(value ?? "").trim().replace(/\.0$/, "");
}

function isLevelHeader(value) {
  const header = normalizeHeader(value);
  return header === "ระดับ" || header === "level";
}

function isItemNameHeader(value) {
  const header = normalizeHeader(value);
  return (
    header.includes("โครงสร้างรายการ") ||
    header.includes("รายการย่อย") ||
    header.includes("แผนงาน/โครงการ/กิจกรรมหลัก/รายการ/กลุ่มงาน/รายการย่อย")
  );
}

function findHeaderKey(keys, matcher) {
  return keys.find((key) => matcher(key));
}

function buildBudgetTree(rows) {
  const dataFields = Object.keys(rows[0] || {});
  const levelField = findHeaderKey(dataFields, isLevelHeader) || "ระดับ";
  const itemNameField =
    findHeaderKey(dataFields, isItemNameHeader) ||
    "แผนงาน/โครงการ/กิจกรรมหลัก/รายการ/กลุ่มงาน/รายการย่อย";
  const roots = [];
  const stack = {};

  rows.forEach((row) => {
    const level = Number(getNormalizedLevel(row[levelField]));
    const name = String(row[itemNameField] ?? "").trim();

    if (!Number.isInteger(level) || level < 1 || level > 7 || !name) {
      return;
    }

    const node = {
      id: `${level}-${row.rowNo || row.key}`,
      level,
      type: LEVEL_TYPES[level],
      name,
      rowNo: row.rowNo,
      data: row,
      children: [],
    };

    stack[level] = node;

    for (let childLevel = level + 1; childLevel <= 7; childLevel += 1) {
      delete stack[childLevel];
    }

    if (level === 1) {
      roots.push(node);
      return;
    }

    let parent = null;
    for (let parentLevel = level - 1; parentLevel >= 1; parentLevel -= 1) {
      if (stack[parentLevel]) {
        parent = stack[parentLevel];
        break;
      }
    }

    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  });

  return roots;
}

function readImportPreviewFile() {
  if (!fs.existsSync(dataPath)) {
    return {
      meta: {
        sourceFileName: "",
        rowCount: 0,
        savedAt: null,
      },
      rows: [],
    };
  }

  const raw = fs.readFileSync(dataPath, "utf8");
  return raw.trim() ? JSON.parse(raw) : { meta: {}, rows: [] };
}

router.get("/preview", (req, res) => {
  try {
    const data = readImportPreviewFile();

    return res.json({
      success: true,
      message: "อ่านข้อมูลนำเข้าเรียบร้อย",
      data,
    });
  } catch (error) {
    console.error("GET /api/import/preview error:", error);
    return res.status(500).json({
      success: false,
      message: "เกิดข้อผิดพลาดในการอ่านไฟล์ JSON",
      error: error.message,
    });
  }
});

router.post("/confirm", (req, res) => {
  try {
    const { fileName = "", rows = [], tree = null } = req.body || {};

    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({
        success: false,
        message: "ไม่มีข้อมูลสำหรับบันทึก",
      });
    }

    const payload = {
      meta: {
        sourceFileName: fileName,
        rowCount: rows.length,
        treeRootCount: Array.isArray(tree) ? tree.length : 0,
        savedAt: new Date().toISOString(),
      },
      rows,
      tree: Array.isArray(tree) ? tree : buildBudgetTree(rows),
    };

    payload.meta.treeRootCount = payload.tree.length;

    fs.mkdirSync(path.dirname(dataPath), { recursive: true });
    fs.writeFileSync(dataPath, JSON.stringify(payload, null, 2), "utf8");

    return res.json({
      success: true,
      message: "บันทึกทับข้อมูลเดิมในไฟล์ JSON เรียบร้อย",
      data: {
        fileName: path.basename(dataPath),
        rowCount: rows.length,
      },
    });
  } catch (error) {
    console.error("POST /api/import/confirm error:", error);
    return res.status(500).json({
      success: false,
      message: "เกิดข้อผิดพลาดในการบันทึกไฟล์ JSON",
      error: error.message,
    });
  }
});

module.exports = router;

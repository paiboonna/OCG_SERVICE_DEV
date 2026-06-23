import React, { useMemo, useState } from "react";
import { Upload, Button, Table, Card, Alert, Space, Typography, message, Tag, Input } from "antd";
import { UploadOutlined, SaveOutlined, DeleteOutlined } from "@ant-design/icons";
import * as XLSX from "xlsx";

const { Title, Text } = Typography;
const MAX_IMPORT_COLUMNS = 26; // A ถึง Z
const OPTIONAL_LEVEL_7_COLUMN_INDEXES = new Set([3, 4]); // D, E
const LEVEL_FIELD = "ระดับ";
const ITEM_NAME_FIELD =
  "แผนงาน/โครงการ/กิจกรรมหลัก/รายการ/กลุ่มงาน/รายการย่อย";
const LEVEL_TYPES = {
  1: "แผนงาน",
  2: "ผลผลิต/โครงการ",
  3: "กิจกรรมหลัก",
  4: "กิจกรรมรอง",
  5: "รายการ",
  6: "กลุ่ม",
  7: "รายการย่อย",
};

const normalizeHeader = (value) =>
  String(value ?? "")
    .replace(/\s+/g, "")
    .toLowerCase();

const isLevelHeader = (value) => {
  const header = normalizeHeader(value);
  return header === "ระดับ" || header === "level";
};

const isItemNameHeader = (value) => {
  const header = normalizeHeader(value);
  return (
    header.includes("โครงสร้างรายการ") ||
    header.includes("รายการย่อย") ||
    header.includes("แผนงาน/โครงการ/กิจกรรมหลัก/รายการ/กลุ่มงาน/รายการย่อย")
  );
};

const findHeaderKey = (keys, matcher) => keys.find((key) => matcher(key));

const isWorkDimensionHeader = (value) => {
  const header = normalizeHeader(value);
  return header.includes("ลักษณะงาน/มิติ");
};

const isLocationHeader = (value) => {
  const header = normalizeHeader(value);
  return ["หมู่", "บ้าน", "ตำบล", "อำเภอ", "จังหวัด"].includes(header);
};

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const getPreviewColumnWidth = (key, data) => {
  if (isLevelHeader(key)) return 72;
  if (isWorkDimensionHeader(key)) return 64;
  if (isLocationHeader(key)) return 60;
  if (isItemNameHeader(key)) return 560;

  const maxTextLength = data.reduce((maxLength, row) => {
    const textLength = String(row[key] ?? "").length;
    return Math.max(maxLength, textLength);
  }, String(key).length);

  return clamp(maxTextLength * 8 + 36, 96, 220);
};

const getNormalizedLevel = (value) => String(value ?? "").trim().replace(/\.0$/, "");

const formatItemNameDisplay = (value, level) => {
  const text = String(value ?? "").trim();

  if (level === "6") return `  ${text}`;
  if (level === "7") return `  - ${text.replace(/^-+\s*/, "")}`;

  return text;
};

const buildBudgetTree = (data) => {
  const dataFields = Object.keys(data[0] || {});
  const levelField = findHeaderKey(dataFields, isLevelHeader) || LEVEL_FIELD;
  const itemNameField = findHeaderKey(dataFields, isItemNameHeader) || ITEM_NAME_FIELD;
  const roots = [];
  const stack = {};

  data.forEach((row) => {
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

    const parentLevel = Array.from({ length: level - 1 }, (_item, index) => level - index - 1)
      .find((candidateLevel) => stack[candidateLevel]);
    const parent = parentLevel ? stack[parentLevel] : null;

    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  });

  return roots;
};

const createUniqueHeaders = (headerRow) => {
  const used = new Map();

  return headerRow.map((cell, index) => {
    const baseHeader = String(cell ?? "").trim() || `คอลัมน์ ${index + 1}`;
    const count = used.get(baseHeader) || 0;
    used.set(baseHeader, count + 1);

    return count ? `${baseHeader}_${count + 1}` : baseHeader;
  });
};

export default function ImportPreviewPage() {
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState([]);
  const [columns, setColumns] = useState([]);
  const [errors, setErrors] = useState([]);
  const [budgetTree, setBudgetTree] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccessText, setSaveSuccessText] = useState("");
  const [searchText, setSearchText] = useState("");

  const beforeUpload = async (file) => {
    setFileName(file.name);
    setRows([]);
    setColumns([]);
    setErrors([]);
    setBudgetTree([]);
    setSaveSuccessText("");
    setSearchText("");
    setLoading(true);

    try {
      const ext = file.name.split(".").pop()?.toLowerCase();

      if (!["xlsx", "xls", "csv"].includes(ext)) {
        message.error("รองรับเฉพาะไฟล์ Excel หรือ CSV");
        return Upload.LIST_IGNORE;
      }

      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: "array" });

      const sheetName = workbook.SheetNames[0]; // อ่านชีตแรก
      const worksheet = workbook.Sheets[sheetName];

      const sheetRows = XLSX.utils.sheet_to_json(worksheet, {
        header: 1,
        defval: "",
        raw: false,
        blankrows: false,
      });

      const limitedSheetRows = sheetRows.map((row) =>
        row.slice(0, MAX_IMPORT_COLUMNS)
      );

      const headerRowIndex = limitedSheetRows.findIndex(
        (row) => row.some(isLevelHeader) && row.some(isItemNameHeader)
      );

      if (headerRowIndex === -1) {
        message.error("ไม่พบหัวคอลัมน์ ระดับ และ โครงสร้างรายการ ในไฟล์");
        return Upload.LIST_IGNORE;
      }

      const headers = createUniqueHeaders(limitedSheetRows[headerRowIndex]);
      const jsonData = limitedSheetRows
        .slice(headerRowIndex + 1)
        .filter((row) => row.some((cell) => String(cell ?? "").trim()))
        .map((row) =>
          headers.reduce((item, header, index) => {
            item[header] = row[index] ?? "";
            return item;
          }, {})
        );

      if (!jsonData.length) {
        message.warning("ไม่พบข้อมูลในไฟล์");
        return Upload.LIST_IGNORE;
      }

      const dataFields = Object.keys(jsonData[0]);
      const levelField = findHeaderKey(dataFields, isLevelHeader) || LEVEL_FIELD;
      const itemNameField = findHeaderKey(dataFields, isItemNameHeader) || ITEM_NAME_FIELD;

      const detectedColumns = dataFields.map((key) => {
        const isItemNameColumn = key === itemNameField;

        return {
          title: key,
          dataIndex: key,
          key,
          width: getPreviewColumnWidth(key, jsonData),
          ellipsis: true,
          align: isLevelHeader(key) ? "center" : "left",
          render: isItemNameColumn
            ? (value, record) => (
                <span style={{ whiteSpace: "pre-wrap" }}>
                  {formatItemNameDisplay(
                    value,
                    getNormalizedLevel(record[levelField])
                  )}
                </span>
              )
            : undefined,
        };
      });

      const previewRows = jsonData.map((item, index) => ({
        key: index + 1,
        rowNo: index + 1,
        ...item,
      }));

      setColumns([
        {
          title: "ลำดับ",
          dataIndex: "rowNo",
          key: "rowNo",
          width: 60,
          fixed: "left",
        },
        ...detectedColumns,
      ]);

      setRows(previewRows);
      setBudgetTree(buildBudgetTree(previewRows));
      validateRows(previewRows);

      message.success(`อ่านไฟล์สำเร็จ: ${sheetName}`);
      return false;
    } catch (err) {
      message.error(err.message || "อ่านไฟล์ไม่สำเร็จ");
      return Upload.LIST_IGNORE;
    } finally {
      setLoading(false);
    }
  };


const validateRows = (data) => {
  const foundErrors = [];
  const dataFields = Object.keys(data[0] || {});
  const levelField = findHeaderKey(dataFields, isLevelHeader) || LEVEL_FIELD;
  const itemNameField = findHeaderKey(dataFields, isItemNameHeader) || ITEM_NAME_FIELD;
  const baseRequiredFields = new Set(["key", "rowNo", levelField, itemNameField]);

  data.forEach((row) => {
    const level = String(row[levelField] || "").trim();
    const normalizedLevel = getNormalizedLevel(level);

    const itemName = String(row[itemNameField] || "").trim();

    // ทุกระดับต้องมีแค่ 2 ช่องนี้
    if (!level) {
      foundErrors.push({
        rowNo: row.rowNo,
        message: "ไม่พบข้อมูลระดับ",
      });
    }

    if (!itemName) {
      foundErrors.push({
        rowNo: row.rowNo,
        message: "ไม่พบข้อมูลโครงสร้างรายการ",
      });
    }

    // เฉพาะระดับ 7 รายการย่อย ต้องมีข้อมูลครบ
    if (normalizedLevel === "7") {
      const requiredFields = Object.keys(row).filter(
        (key) =>
          !baseRequiredFields.has(key) &&
          !OPTIONAL_LEVEL_7_COLUMN_INDEXES.has(dataFields.indexOf(key) - 2) &&
          String(key).trim() &&
          !String(key).startsWith("__EMPTY")
      );

      requiredFields.forEach((field) => {
        const value = String(row[field] ?? "").trim();

        if (!value) {
          foundErrors.push({
            rowNo: row.rowNo,
            message: `ระดับ 7 รายการย่อย ต้องกรอก "${field}"`,
          });
        }
      });
    }
  });

  setErrors(foundErrors);
};

  const handleClear = () => {
    setFileName("");
    setRows([]);
    setColumns([]);
    setErrors([]);
    setBudgetTree([]);
    setSaveSuccessText("");
    setSearchText("");
    setLoading(false);
    setSaving(false);
  };

  const handleConfirmSave = async () => {
    if (!rows.length) {
      message.warning("ยังไม่มีข้อมูลสำหรับบันทึก");
      return;
    }

    try {
      setSaving(true);
      const res = await fetch("/api/import/confirm", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fileName,
          rows,
          tree: budgetTree,
        }),
      });

      const result = await res.json();

      if (!res.ok || !result.success) {
        throw new Error(result.message || "บันทึกไม่สำเร็จ");
      }

      setSaveSuccessText(
        `${result.message || "บันทึกข้อมูลเรียบร้อย"} (${rows.length.toLocaleString()} แถว)`
      );
      message.success(result.message || "บันทึกข้อมูลเรียบร้อย");
    } catch (err) {
      setSaveSuccessText("");
      message.error(err.message || "เกิดข้อผิดพลาด");
    } finally {
      setSaving(false);
    }
  };

  const summary = useMemo(() => {
    const invalidRowCount = new Set(errors.map((err) => err.rowNo)).size;

    return {
      total: rows.length,
      error: errors.length,
      valid: Math.max(rows.length - invalidRowCount, 0),
    };
  }, [rows, errors]);

  const filteredRows = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();

    if (!keyword) return rows;

    return rows.filter((row) =>
      Object.values(row).some((value) =>
        String(value ?? "").toLowerCase().includes(keyword)
      )
    );
  }, [rows, searchText]);

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <Title level={4} style={{ margin: 0 }}>
            นำเข้าข้อมูลจาก Excel / CSV
          </Title>

          <Text type="secondary">
            อัปโหลดไฟล์เพื่อแสดงตัวอย่างก่อนบันทึกลงฐานข้อมูล
          </Text>

          <Space wrap>
            <Upload beforeUpload={beforeUpload} showUploadList={false}>
              <Button icon={<UploadOutlined />} loading={loading}>
                เลือกไฟล์
              </Button>
            </Upload>

            <Button
              icon={<DeleteOutlined />}
              danger
              onClick={handleClear}
              disabled={!rows.length || loading}
            >
              ล้างข้อมูล
            </Button>

            <Button
              type="primary"
              icon={<SaveOutlined />}
              onClick={handleConfirmSave}
              loading={saving}
              disabled={!rows.length || loading || saving}
            >
              บันทึกเข้าสู่ระบบ
            </Button>
          </Space>

          {fileName && (
            <Alert
              type="info"
              showIcon
              message={
                <span>
                  ไฟล์: <b>{fileName}</b>
                </span>
              }
            />
          )}

          {saveSuccessText && (
            <Alert
              type="success"
              showIcon
              message={saveSuccessText}
            />
          )}

          {rows.length > 0 && (
            <Space wrap>
              <Tag color="blue">ทั้งหมด {summary.total.toLocaleString()} แถว</Tag>
              <Tag color="purple">โครงสร้าง {budgetTree.length.toLocaleString()} แผนงาน</Tag>
              <Tag color="green">พร้อมบันทึก {summary.valid.toLocaleString()} แถว</Tag>
              <Tag color="red">ผิดพลาด {summary.error.toLocaleString()} รายการ</Tag>
            </Space>
          )}

          {rows.length > 0 && (
            <Input.Search
              allowClear
              placeholder="ค้นหาข้อมูลในตาราง"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              style={{ maxWidth: 420 }}
            />
          )}

          <Table
            bordered
            size="small"
            columns={columns}
            dataSource={filteredRows}
            rowKey="key"
            loading={{
              spinning: loading,
              tip: "กำลังโหลดข้อมูล...",
            }}
            scroll={{ x: "max-content", y: 1000 }}
            pagination={{
              pageSize: 100,
              showSizeChanger: true,
              pageSizeOptions: [50, 100, 200, 500, 1000],
              showTotal: (total) => `ทั้งหมด ${total.toLocaleString()} แถว`,
            }}
          />


          {errors.length > 0 && (
            <Alert
              type="error"
              showIcon
              message="พบข้อมูลที่ต้องตรวจสอบ"
              description={
                <div>
                  {errors.slice(0, 10).map((err, index) => (
                    <div key={index}>
                      แถวที่ {err.rowNo}: {err.message}
                    </div>
                  ))}
                  {errors.length > 10 && (
                    <div>และอีก {errors.length - 10} รายการ</div>
                  )}
                </div>
              }
            />
          )}
          
        </Space>
      </Card>
    </div>
  );
}

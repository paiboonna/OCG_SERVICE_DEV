import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Descriptions,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  message,
} from "antd";
import { EyeOutlined } from "@ant-design/icons";

const { Title, Text } = Typography;

const LEVEL_FILTERS = [1, 2, 3, 4, 5];
const LEVEL_FILTER_LABELS = {
  1: "แผนงาน",
  2: "โครงการ",
  3: "กิจกรรมหลัก",
  4: "กิจกรรมรอง",
  5: "รายการ",
};

const LOCATION_FIELDS = ["หมู่", "บ้าน", "ตำบล", "อำเภอ", "จังหวัด"];
const GF_CODE_FIELDS = ["GFรหัสแหล่งของเงิน", "GFรหัสงบประมาณ", "GFรหัสกิจกรรมหลัก"];
const OPTIONAL_TABLE_FIELDS = ["ลักษณะงาน/มิติ", "พื้นที่", "จำนวน", "หน่วยนับ", "งบรายจ่าย"];
const COMPACT_CODE_FIELDS = [
  "ปีงบประมาณ",
  "ประเภทเงินงบประมาณ",
  "สั่งจ่าย/โอน",
  "หน่วย นขต.นทพ.",
  "สนภ.(หน่วยเบิก)",
  "รหัสประจำจังหวัด",
  "กลุ่ม",
  "รายการย่อย",
  "ลำดับรายการย่อย",
];
const DETAIL_FIELDS = [
  "ลักษณะงาน/มิติ",
  "พื้นที่",
  "จำนวน",
  "หน่วยนับ",
  "งบรายจ่าย",
  "รหัส GF",
  "รหัสงบประมาณ บก.ทท.",
  "ปีงบประมาณ",
  "ประเภทเงินงบประมาณ",
  "สั่งจ่าย/โอน",
  "หน่วย นขต.นทพ.",
  "สนภ.(หน่วยเบิก)",
  "รหัสประจำจังหวัด",
  "กลุ่ม",
  "รายการย่อย",
  "ลำดับรายการย่อย",
  "งบประมาณจัดสรร",
  "หน่วย",
];

const wrapCellStyle = {
  whiteSpace: "normal",
  wordBreak: "break-word",
  overflowWrap: "anywhere",
};
const noWrapCellStyle = {
  whiteSpace: "nowrap",
  wordBreak: "normal",
  overflowWrap: "normal",
};

const normalizeHeader = (value) =>
  String(value ?? "")
    .replace(/\s+/g, "")
    .toLowerCase();

const compactCodeFieldNames = new Set(COMPACT_CODE_FIELDS.map(normalizeHeader));
const gfCodeFieldNames = new Set(GF_CODE_FIELDS.map(normalizeHeader));
const optionalTableFieldNames = new Set(OPTIONAL_TABLE_FIELDS.map(normalizeHeader));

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

const isWorkDimensionHeader = (value) =>
  normalizeHeader(value).includes("ลักษณะงาน/มิติ");

const isLocationHeader = (value) =>
  LOCATION_FIELDS.map(normalizeHeader).includes(normalizeHeader(value));

const isGfCodeField = (key) => gfCodeFieldNames.has(normalizeHeader(key));
const isCompactCodeField = (key) => compactCodeFieldNames.has(normalizeHeader(key));
const isOptionalTableField = (key) => optionalTableFieldNames.has(normalizeHeader(key));

const getFieldValue = (record, field) => {
  const normalizedField = normalizeHeader(field);
  const matchedEntry = Object.entries(record || {}).find(
    ([key]) => normalizeHeader(key) === normalizedField
  );

  return matchedEntry?.[1];
};

const getCombinedFieldValues = (record, fields) =>
  fields.map((field) => getFieldValue(record, field));

const getLocationText = (record) =>
  LOCATION_FIELDS.map((field) => String(getFieldValue(record, field) ?? "").trim())
    .filter(Boolean)
    .join(" ");

const getGfCodeText = (record) =>
  getCombinedFieldValues(record, GF_CODE_FIELDS)
    .map((value) => String(value ?? "").trim())
    .filter(Boolean)
    .join("-");

const getCompactCodeText = (record) =>
  getCombinedFieldValues(record, COMPACT_CODE_FIELDS)
    .map((value) => String(value ?? "").trim())
    .filter(Boolean)
    .join("-");

const getDetailValue = (record, field) => {
  if (field === "พื้นที่") return getLocationText(record);
  if (field === "รหัส GF") return getGfCodeText(record);
  return getFieldValue(record, field);
};

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const getColumnWidth = (key, data) => {
  if (key === "rowNo") return 60;
  if (isLevelHeader(key)) return 72;
  if (isWorkDimensionHeader(key)) return 300;
  if (isLocationHeader(key)) return 60;
  if (isCompactCodeField(key)) return 88;
  if (normalizeHeader(key) === normalizeHeader("รหัสงบประมาณ บก.ทท.")) return 180;
  if (isItemNameHeader(key)) return 420;

  const maxTextLength = data.reduce((maxLength, row) => {
    const textLength = String(row[key] ?? "").length;
    return Math.max(maxLength, textLength);
  }, String(key).length);

  return clamp(maxTextLength * 7 + 28, 80, 160);
};

const getNormalizedLevel = (value) => String(value ?? "").trim().replace(/\.0$/, "");

const formatItemNameDisplay = (value, level) => {
  const text = String(value ?? "").trim();

  if (level === "6") return `   ${text}`;
  if (level === "7") return `    - ${text.replace(/^-+\s*/, "")}`;

  return text;
};

const buildRowsWithLevelContext = (data) => {
  const dataFields = Object.keys(data[0] || {});
  const levelField = dataFields.find(isLevelHeader);
  const itemNameField = dataFields.find(isItemNameHeader);
  const currentLevelNames = {};

  return data.map((row) => {
    const level = Number(getNormalizedLevel(row[levelField]));
    const itemName = String(row[itemNameField] ?? "").trim();
    const nextRow = { ...row };

    if (Number.isInteger(level) && itemName) {
      currentLevelNames[level] = itemName;

      for (let childLevel = level + 1; childLevel <= 7; childLevel += 1) {
        delete currentLevelNames[childLevel];
      }
    }

    LEVEL_FILTERS.forEach((filterLevel) => {
      nextRow[`__level${filterLevel}`] = currentLevelNames[filterLevel] || "";
    });

    return nextRow;
  });
};

export default function BudgetListPages() {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({});
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [levelFilters, setLevelFilters] = useState({});
  const [pageSize, setPageSize] = useState(100);
  const [selectedDetailRecord, setSelectedDetailRecord] = useState(null);
  const [showOptionalColumns, setShowOptionalColumns] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const res = await fetch("/api/import/preview");
        const result = await res.json();

        if (!res.ok || !result.success) {
          throw new Error(result.message || "อ่านข้อมูลไม่สำเร็จ");
        }

        setMeta(result.data?.meta || {});
        setRows(Array.isArray(result.data?.rows) ? result.data.rows : []);
      } catch (err) {
        message.error(err.message || "เกิดข้อผิดพลาดในการอ่านข้อมูล");
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  const columns = useMemo(() => {
    const dataFields = Object.keys(rows[0] || {}).filter((key) => key !== "key");
    const levelField = dataFields.find(isLevelHeader);
    const itemNameField = dataFields.find(isItemNameHeader);
    const visibleFields = dataFields.filter(
      (key) =>
        !isLevelHeader(key) &&
        !isLocationHeader(key) &&
        !isGfCodeField(key) &&
        !isCompactCodeField(key) &&
        (showOptionalColumns || !isOptionalTableField(key))
    );

    const builtColumns = visibleFields.map((key) => {
      const isRowNoColumn = key === "rowNo";
      const isItemNameColumn = key === itemNameField;
      const isBudgetCodeColumn = normalizeHeader(key) === normalizeHeader("รหัสงบประมาณ บก.ทท.");
      const cellStyle = isBudgetCodeColumn ? noWrapCellStyle : wrapCellStyle;

      return {
        title: key,
        dataIndex: key,
        key,
        width: getColumnWidth(key, rows),
        ellipsis: false,
        fixed: key === "rowNo" ? "left" : undefined,
        align: key === "rowNo" ? "center" : "left",
        onCell: () => ({ style: cellStyle }),
        onHeaderCell: () => ({ style: cellStyle }),
        render:
          isRowNoColumn || isItemNameColumn
            ? (value, record) => {
                const level = getNormalizedLevel(record[levelField]);

                if (isRowNoColumn) {
                  return level === "7" ? record.__itemRowNo : "";
                }

                return (
              <span style={{ ...wrapCellStyle, whiteSpace: "pre-wrap" }}>
                    {formatItemNameDisplay(value, level)}
              </span>
                );
              }
            : undefined,
      };
    });

    const locationInsertIndex = dataFields.findIndex(
      (key) => normalizeHeader(key) === normalizeHeader("หมู่")
    );

    if (showOptionalColumns && locationInsertIndex >= 0) {
      const insertAt = dataFields
        .slice(0, locationInsertIndex)
        .filter(
          (key) =>
            !isLevelHeader(key) &&
            !isLocationHeader(key) &&
            !isGfCodeField(key) &&
            !isCompactCodeField(key)
        ).length;

      builtColumns.splice(insertAt, 0, {
        title: "พื้นที่",
        dataIndex: "__location",
        key: "__location",
        width: 220,
        ellipsis: false,
        onCell: () => ({ style: wrapCellStyle }),
        onHeaderCell: () => ({ style: wrapCellStyle }),
        render: (_value, record) => <span style={wrapCellStyle}>{getLocationText(record)}</span>,
      });
    }

    const compactCodeIndexes = COMPACT_CODE_FIELDS.map((field) =>
      dataFields.findIndex((key) => normalizeHeader(key) === normalizeHeader(field))
    ).filter((index) => index >= 0);

    if (compactCodeIndexes.length > 0) {
      const compactCodeInsertAt = dataFields
        .slice(0, Math.min(...compactCodeIndexes))
        .filter(
          (key) =>
            !isLevelHeader(key) &&
            !isLocationHeader(key) &&
            !isGfCodeField(key) &&
            !isCompactCodeField(key) &&
            (showOptionalColumns || !isOptionalTableField(key))
        ).length;

      builtColumns.splice(compactCodeInsertAt, 0, {
        title: "รหัสรายการย่อย",
        dataIndex: "__compactCode",
        key: "__compactCode",
        width: 220,
        ellipsis: false,
        onCell: () => ({ style: wrapCellStyle }),
        onHeaderCell: () => ({ style: wrapCellStyle }),
        render: (_value, record) => <span style={wrapCellStyle}>{getCompactCodeText(record)}</span>,
      });
    }

    const gfIndexes = GF_CODE_FIELDS.map((field) =>
      dataFields.findIndex((key) => normalizeHeader(key) === normalizeHeader(field))
    ).filter((index) => index >= 0);

    if (gfIndexes.length > 0) {
      const budgetBgIndex = dataFields.findIndex(
        (key) => normalizeHeader(key) === normalizeHeader("รหัสงบประมาณ บก.ทท.")
      );
      const budgetBgColumnIndex = builtColumns.findIndex(
        (column) => normalizeHeader(column.key) === normalizeHeader("รหัสงบประมาณ บก.ทท.")
      );
      const fallbackAnchorIndex = Math.min(...gfIndexes);
      const fallbackInsertAt = dataFields
        .slice(0, fallbackAnchorIndex)
        .filter(
          (key) =>
            !isLevelHeader(key) &&
            !isLocationHeader(key) &&
            !isGfCodeField(key) &&
            !isCompactCodeField(key)
        ).length;
      const resolvedInsertAt =
        budgetBgIndex >= 0 && budgetBgColumnIndex >= 0
          ? budgetBgColumnIndex
          : fallbackInsertAt;

      builtColumns.splice(resolvedInsertAt, 0, {
        title: "รหัส GF",
        dataIndex: "__gfCode",
        key: "__gfCode",
        width: 220,
        ellipsis: false,
        onCell: () => ({ style: wrapCellStyle }),
        onHeaderCell: () => ({ style: wrapCellStyle }),
        render: (_value, record) => <span style={wrapCellStyle}>{getGfCodeText(record)}</span>,
      });
    }

    builtColumns.unshift({
      title: "ข้อมูล",
      key: "__actions",
      width: 64,
      fixed: "left",
      align: "center",
      render: (_value, record) => {
        if (getNormalizedLevel(record[levelField]) !== "7") return "";

        return (
        <Tooltip title="ดูรายละเอียด">
          <Button
            type="text"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => setSelectedDetailRecord(record)}
          />
        </Tooltip>
        );
      },
    });

    return builtColumns;
  }, [rows, showOptionalColumns]);

  const rowsWithLevelContext = useMemo(() => buildRowsWithLevelContext(rows), [rows]);

  const levelOptions = useMemo(() => {
    return LEVEL_FILTERS.reduce((optionsByLevel, level) => {
      const availableRows = rowsWithLevelContext.filter((row) =>
        LEVEL_FILTERS.slice(0, level - 1).every((parentLevel) => {
          const selectedValue = levelFilters[parentLevel];
          return !selectedValue || row[`__level${parentLevel}`] === selectedValue;
        })
      );
      const uniqueValues = Array.from(
        new Set(availableRows.map((row) => row[`__level${level}`]).filter(Boolean))
      );

      optionsByLevel[level] = uniqueValues.map((value) => ({
        label: value,
        value,
      }));

      return optionsByLevel;
    }, {});
  }, [rowsWithLevelContext, levelFilters]);

  const handleLevelFilterChange = (level, value) => {
    setLevelFilters((prev) => {
      const next = { ...prev, [level]: value };

      LEVEL_FILTERS.filter((filterLevel) => filterLevel > level).forEach((filterLevel) => {
        delete next[filterLevel];
      });

      if (!value) {
        delete next[level];
      }

      return next;
    });
  };

  const filteredRows = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();
    const levelFilteredRows = rowsWithLevelContext.filter((row) =>
      LEVEL_FILTERS.every((level) => {
        const selectedValue = levelFilters[level];
        return !selectedValue || row[`__level${level}`] === selectedValue;
      })
    );

    if (!keyword) return levelFilteredRows;

    return levelFilteredRows.filter((row) =>
      Object.values(row).some((value) => String(value ?? "").toLowerCase().includes(keyword))
    );
  }, [rowsWithLevelContext, levelFilters, searchText]);

  const tableRows = useMemo(() => {
    let itemNo = 0;

    return filteredRows.map((row) => {
      if (getNormalizedLevel(row["ระดับ"]) !== "7") return row;

      itemNo += 1;
      return {
        ...row,
        __itemRowNo: itemNo,
      };
    });
  }, [filteredRows]);

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <Title level={4} style={{ margin: 0 }}>
            รายการงบประมาณจากการนำข้อมูลเข้าสู่ระบบ
          </Title>

          <Space wrap>
            <Tag color="blue">ทั้งหมด {rows.length.toLocaleString()} แถว</Tag>
            {meta.sourceFileName && <Tag color="geekblue">ไฟล์: {meta.sourceFileName}</Tag>}
            {meta.savedAt && (
              <Tag color="green">
                บันทึกล่าสุด: {new Date(meta.savedAt).toLocaleString("th-TH")}
              </Tag>
            )}
          </Space>

          <Text type="secondary">แสดงข้อมูลจากไฟล์ budget-api/data/import_preview.json</Text>

          {!loading && rows.length === 0 && (
            <Alert type="info" showIcon message="ยังไม่มีข้อมูลในไฟล์ JSON" />
          )}

          {rows.length > 0 && (
            <Space direction="vertical" size="small" style={{ width: "100%" }}>
              <Space wrap>
                {LEVEL_FILTERS.map((level) => (
                  <Select
                    key={level}
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    placeholder={LEVEL_FILTER_LABELS[level]}
                    value={levelFilters[level]}
                    onChange={(value) => handleLevelFilterChange(level, value)}
                    options={levelOptions[level] || []}
                    style={{ width: 220 }}
                  />
                ))}
              </Space>

              <div style={{ display: "flex", justifyContent: "flex-start" }}>
                <Space wrap>
                  <Input.Search
                    allowClear
                    placeholder="ค้นหาข้อมูลในตาราง"
                    value={searchText}
                    onChange={(event) => setSearchText(event.target.value)}
                    style={{ width: 320 }}
                  />
                  <Checkbox
                    checked={showOptionalColumns}
                    onChange={(event) => setShowOptionalColumns(event.target.checked)}
                  >
                    แสดง ลักษณะงาน/มิติ พื้นที่ จำนวน หน่วยนับ งบรายจ่าย
                  </Checkbox>
                </Space>
              </div>
            </Space>
          )}

          <Table
            bordered
            size="small"
            columns={columns}
            dataSource={tableRows}
            rowKey={(record) => record.key || record.rowNo}
            loading={loading}
            sticky
            scroll={{ x: "max-content" }}
            pagination={{
              pageSize,
              showSizeChanger: true,
              pageSizeOptions: [50, 100, 200, 500, 1000],
              onShowSizeChange: (_current, size) => setPageSize(size),
              onChange: (_page, size) => setPageSize(size),
              showTotal: (total) => `ทั้งหมด ${total.toLocaleString()} แถว`,
            }}
          />

          <Modal
            title="รายละเอียดข้อมูล"
            open={!!selectedDetailRecord}
            onCancel={() => setSelectedDetailRecord(null)}
            footer={null}
            width={900}
          >
            {selectedDetailRecord && (
              <Descriptions bordered size="small" column={1}>
                {DETAIL_FIELDS.map((field) => (
                  <Descriptions.Item key={field} label={field}>
                    {String(getDetailValue(selectedDetailRecord, field) ?? "-")}
                  </Descriptions.Item>
                ))}
              </Descriptions>
            )}
          </Modal>
        </Space>
      </Card>
    </div>
  );
}

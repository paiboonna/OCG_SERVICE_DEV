import React, { useEffect, useMemo, useState } from "react";
import { Alert, Button, Card, Dropdown, Input, Modal, Select, Space, Table, Typography, message } from "antd";
import { FileExcelOutlined, FileTextOutlined, ReloadOutlined } from "@ant-design/icons";
import * as XLSX from "xlsx-js-style";
import dayjs from "dayjs";
import buddhistEra from "dayjs/plugin/buddhistEra";
import "dayjs/locale/th";

const { Title, Text } = Typography;

dayjs.extend(buddhistEra);
dayjs.locale("th");

const DATA_URL = "/data/rtrf_budget_tree_filter.json";
const ORG_UNIT_URL = "/data/org_unit_tree.json";

const LEVEL_LABELS = {
  plan: "แผนงาน",
  product: "ผลผลิต",
  main_activity: "กิจกรรมหลัก",
  sub_activity: "กิจกรรมรอง",
  item: "รายการ",
  work_group: "กลุ่มงาน",
  sub_item: "รายการย่อย",
};

const toText = (value) => String(value ?? "").trim();

const toDisplayText = (value) => {
  const text = toText(value);
  return text && text !== "0" ? text : "";
};

const formatNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString("th-TH") : "";
};

const getDetailValue = (record, key) => record.detail?.[key] ?? record[key];

const padCode = (value, length) => {
  const text = toText(value);
  return text ? text.padStart(length, "0") : "";
};

const buildRtarfCode = (record) => {
  const parts = [
    padCode(getDetailValue(record, "budget_year"), 2),
    padCode(getDetailValue(record, "budget_type"), 2),
    padCode(getDetailValue(record, "pay_transfer"), 3),
    padCode(getDetailValue(record, "unit_nth"), 2),
    toText(getDetailValue(record, "paying_unit")),
    padCode(getDetailValue(record, "province_code"), 2),
    padCode(getDetailValue(record, "group_code"), 3),
    padCode(getDetailValue(record, "sub_item_code"), 3),
    padCode(getDetailValue(record, "sub_item_seq"), 3),
  ].filter(Boolean);

  return parts.length ? parts.join("-") : "";
};

const renderLeafPlaceholder = (_, record) => (record.__isLeaf ? "-" : "");

const controlColumns = [
  { title: "วันที่", dataIndex: "date", key: "date", width: 110 },
  { title: "รายการ", dataIndex: "item", key: "item", width: 320 },
  { title: "สั่งจ่าย", dataIndex: "orderedAmount", key: "orderedAmount", width: 100, align: "right" },
  { title: "โอนเพิ่ม/โอนลด", dataIndex: "transferAmount", key: "transferAmount", width: 130, align: "right" },
  { title: "ส่งคืน", dataIndex: "returnedAmount", key: "returnedAmount", width: 100, align: "right" },
  { title: "สุทธิ", dataIndex: "netAmount", key: "netAmount", width: 100, align: "right" },
  { title: "ขอใช้", dataIndex: "requestedAmount", key: "requestedAmount", width: 100, align: "right" },
  { title: "ผูกพัน", dataIndex: "committedAmount", key: "committedAmount", width: 100, align: "right" },
  { title: "วางเบิก", dataIndex: "claimAmount", key: "claimAmount", width: 100, align: "right" },
  { title: "เบิกจ่าย", dataIndex: "disbursedAmount", key: "disbursedAmount", width: 100, align: "right" },
  { title: "คงเหลือสุทธิ", dataIndex: "remainingNetAmount", key: "remainingNetAmount", width: 120, align: "right" },
];

const createControlRows = (count = 1) =>
  Array.from({ length: count }, (_, index) => ({
    key: `control-row-${index + 1}`,
  }));

const controlEntryTypeItems = [
   { key: "pay", label: "ได้รับสั่งจ่าย" },
  { key: "request", label: "ขอใช้" },
  { key: "commit", label: "ผูกพัน" },
  { key: "claim", label: "วางเบิก" },
  { key: "disburse", label: "เบิกจ่าย" },
  { key: "transfer-claim", label: "เบิกแทนกัน" },
  { key: "transfer-change", label: "โอนเปลี่ยนแปลง" },
  { key: "return", label: "ส่งคืน สปช." },
];

const fiscalMonthOptions = [
  { value: "10", label: "ต.ค." },
  { value: "11", label: "พ.ย." },
  { value: "12", label: "ธ.ค." },
  { value: "01", label: "ม.ค." },
  { value: "02", label: "ก.พ." },
  { value: "03", label: "มี.ค." },
  { value: "04", label: "เม.ย." },
  { value: "05", label: "พ.ค." },
  { value: "06", label: "มิ.ย." },
  { value: "07", label: "ก.ค." },
  { value: "08", label: "ส.ค." },
  { value: "09", label: "ก.ย." },
];

const buildPathOptions = (rows, pathKey, label, parentFilters = {}) => {
  const values = new Set();

  rows.forEach((row) => {
    const parentMatched = Object.entries(parentFilters).every(([key, value]) => {
      return value === "all" || row.path?.[key] === value;
    });
    const value = row.path?.[pathKey];

    if (parentMatched && value) {
      values.add(value);
    }
  });

  return [
    { value: "all", label },
    ...[...values].sort((a, b) => a.localeCompare(b, "th")).map((value) => ({ value, label: value })),
  ];
};

function flattenOrgUnitTree(nodes = [], rows = [], parent = null) {
  nodes.forEach((node) => {
    const { children, ...nodeWithoutChildren } = node;
    const row = {
      ...nodeWithoutChildren,
      __rowKey: node.id || `${node.level}-${node.parent_code || "root"}-${node.code}`,
      __level: Number(node.level) || 0,
      __parentId: parent?.id || null,
      __parentName: parent?.name || "",
    };

    rows.push(row);
    flattenOrgUnitTree(children || [], rows, row);
  });

  return rows;
}

function flattenBudgetTree(nodes = [], orgNameMap = new Map(), rows = []) {
  const visitNode = (node) => {
    const { children, ...nodeWithoutChildren } = node;
    const detail = node.detail || {};

    const row = {
      ...nodeWithoutChildren,
      detail,
      __rowKey: node.id,
      __level: Number(node.level) || 0,
      __isLeaf: node.level_key === "sub_item",
      __hierarchyText: [node.level_name || LEVEL_LABELS[node.level_key], node.name].filter(Boolean).join(" "),
      __searchText: [
        node.name,
        node.name_raw,
        node.level_name,
        node.budget_year,
        node.amount,
        ...Object.values(node.path || {}),
        ...Object.values(detail),
      ]
        .map(toText)
        .join(" ")
        .toLowerCase(),
    };

    rows.push(row);

    const branchUnits = new Set();
    const branchOrgUnitIds = new Set();
    const branchBudgetYears = new Set();
    const unit = toDisplayText(detail.unit);
    const orgUnit = orgNameMap.get(unit);
    const budgetYear = toText(node.budget_year);

    if (unit) branchUnits.add(unit);
    if (orgUnit?.id) branchOrgUnitIds.add(orgUnit.id);
    if (orgUnit?.parent_id) branchOrgUnitIds.add(orgUnit.parent_id);
    if (budgetYear) branchBudgetYears.add(budgetYear);

    (children || []).forEach((child) => {
      const childBranch = visitNode(child);
      childBranch.units.forEach((value) => branchUnits.add(value));
      childBranch.orgUnitIds.forEach((value) => branchOrgUnitIds.add(value));
      childBranch.budgetYears.forEach((value) => branchBudgetYears.add(value));
    });

    row.__branchUnits = [...branchUnits];
    row.__branchOrgUnitIds = [...branchOrgUnitIds];
    row.__branchBudgetYears = [...branchBudgetYears];

    return {
      units: branchUnits,
      orgUnitIds: branchOrgUnitIds,
      budgetYears: branchBudgetYears,
    };
  };

  nodes.forEach(visitNode);

  return rows;
}

export default function BudgetControlPage() {
  const [tree, setTree] = useState([]);
  const [orgTree, setOrgTree] = useState([]);
  const [metadata, setMetadata] = useState({});
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [budgetYearFilter, setBudgetYearFilter] = useState("2569");
  const [unitFilter, setUnitFilter] = useState("all");
  const [operatingUnitFilter, setOperatingUnitFilter] = useState("all");
  const [planFilter, setPlanFilter] = useState("all");
  const [productFilter, setProductFilter] = useState("all");
  const [mainActivityFilter, setMainActivityFilter] = useState("all");
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [selectedControlEntryType, setSelectedControlEntryType] = useState(null);
  const [controlRows, setControlRows] = useState(createControlRows());
  const [selectedFiscalMonth, setSelectedFiscalMonth] = useState(() => dayjs().format("MM"));
  const [pageSize, setPageSize] = useState(50);

  const handleAddControlRow = ({ key }) => {
    const entryType = controlEntryTypeItems.find((item) => item.key === key);

    if (entryType) {
      setSelectedControlEntryType(entryType);
    }
  };

  const handleExportControlExcel = () => {
    if (!selectedRecord) return;

    const selectedMonthLabel =
      fiscalMonthOptions.find((option) => option.value === selectedFiscalMonth)?.label || selectedFiscalMonth;
    const rtarfCode = buildRtarfCode(selectedRecord) || "-";
    const aoa = [
      ["รายการย่อย", rtarfCode, selectedRecord.name || "-", "หน่วย", toDisplayText(getDetailValue(selectedRecord, "unit")) || "-"],
      ["เดือน", selectedMonthLabel],
      ["แผนงาน", selectedRecord.path?.plan || "-"],
      ["ผลผลิต", selectedRecord.path?.product || "-"],
      ["กิจกรรมหลัก", selectedRecord.path?.main_activity || "-"],
      ["กิจกรรมรอง", selectedRecord.path?.sub_activity || "-"],
      ["รายการ", selectedRecord.path?.item || "-"],
      ["กลุ่มงาน", selectedRecord.path?.work_group || "-"],
      ["งบประมาณจัดสรร", formatNumber(getDetailValue(selectedRecord, "amount")) || "-"],
      [],
      controlColumns.map((column) => column.title),
      ...controlRows.map((row) =>
        controlColumns.map((column) => {
          const value = row[column.dataIndex];

          if (column.dataIndex === "date" && value) {
            return dayjs(value).format("DD/MM/BBBB");
          }

          return value || "";
        })
      ),
    ];

    const worksheet = XLSX.utils.aoa_to_sheet(aoa);
    worksheet["!cols"] = [
      { wch: 14 },
      { wch: 42 },
      { wch: 16 },
      { wch: 18 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "ทะเบียนคุม");
    const safeCode = rtarfCode.replace(/[\\/:*?"<>|]/g, "-");
    XLSX.writeFile(workbook, `budget-control-${safeCode}-${selectedFiscalMonth}.xlsx`);
  };

  const openControlModal = (record) => {
    setSelectedRecord(record);
    setSelectedControlEntryType(null);
    setControlRows(createControlRows(1));
  };

  const loadBudgetTree = async () => {
    try {
      setLoading(true);
      const [budgetRes, orgRes] = await Promise.all([fetch(DATA_URL), fetch(ORG_UNIT_URL)]);
      const [budgetResult, orgResult] = await Promise.all([budgetRes.json(), orgRes.json()]);

      if (!budgetRes.ok || !orgRes.ok) {
        throw new Error("โหลดข้อมูลทะเบียนคุมงบประมาณไม่สำเร็จ");
      }

      setTree(Array.isArray(budgetResult.tree) ? budgetResult.tree : []);
      setOrgTree(Array.isArray(orgResult.tree) ? orgResult.tree : []);
      setMetadata(budgetResult.meta || {});
    } catch (err) {
      message.error(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลทะเบียนคุมงบประมาณ");
      setTree([]);
      setOrgTree([]);
      setMetadata({});
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBudgetTree();
  }, []);

  const orgRows = useMemo(() => flattenOrgUnitTree(orgTree), [orgTree]);

  const orgNameMap = useMemo(() => {
    const nameMap = new Map();

    orgRows.forEach((row) => {
      const name = toDisplayText(row.name);
      if (name && !nameMap.has(name)) {
        nameMap.set(name, row);
      }
    });

    return nameMap;
  }, [orgRows]);

  const tableRows = useMemo(() => flattenBudgetTree(tree, orgNameMap), [orgNameMap, tree]);

  const budgetYearOptions = useMemo(() => {
    const years = [...new Set(tableRows.flatMap((row) => row.__branchBudgetYears || []))]
      .filter(Boolean)
      .sort((a, b) => Number(b) - Number(a));

    return [
      { value: "all", label: "ทุกปีงบประมาณ" },
      ...years.map((year) => ({ value: year, label: year })),
    ];
  }, [tableRows]);

  const unitOptions = useMemo(() => {
    const units = orgRows
      .filter((row) => row.__level === 2 && toDisplayText(row.name))
      .sort((a, b) => toText(a.code).localeCompare(toText(b.code), "th", { numeric: true }));

    return [
      { value: "all", label: "ทุกหน่วยงาน" },
      ...units.map((unit) => ({ value: unit.id, label: unit.name, unit })),
    ];
  }, [orgRows]);

  const operatingUnitOptions = useMemo(() => {
    const operatingUnits = orgRows
      .filter((row) => {
        if (row.__level !== 3 || !toDisplayText(row.name)) return false;
        return unitFilter === "all" || row.parent_id === unitFilter;
      })
      .sort((a, b) => toText(a.code).localeCompare(toText(b.code), "th", { numeric: true }));

    return [
      { value: "all", label: "ทุกหน่วยปฏิบัติ" },
      ...operatingUnits.map((unit) => ({ value: unit.id, label: unit.name, unit })),
    ];
  }, [orgRows, unitFilter]);

  useEffect(() => {
    if (unitFilter === "all") return;

    if (!unitOptions.some((option) => option.value === unitFilter)) {
      setUnitFilter("all");
    }
  }, [unitFilter, unitOptions]);

  useEffect(() => {
    if (operatingUnitFilter === "all") return;

    if (!operatingUnitOptions.some((option) => option.value === operatingUnitFilter)) {
      setOperatingUnitFilter("all");
    }
  }, [operatingUnitFilter, operatingUnitOptions]);

  const planOptions = useMemo(() => buildPathOptions(tableRows, "plan", "ทุกแผนงาน"), [tableRows]);

  const productOptions = useMemo(
    () => buildPathOptions(tableRows, "product", "ทุกผลผลิต", { plan: planFilter }),
    [planFilter, tableRows]
  );

  const mainActivityOptions = useMemo(
    () =>
      buildPathOptions(tableRows, "main_activity", "ทุกกิจกรรมหลัก", {
        plan: planFilter,
        product: productFilter,
      }),
    [planFilter, productFilter, tableRows]
  );

  useEffect(() => {
    if (productFilter !== "all" && !productOptions.some((option) => option.value === productFilter)) {
      setProductFilter("all");
      setMainActivityFilter("all");
    }
  }, [productFilter, productOptions]);

  useEffect(() => {
    if (
      mainActivityFilter !== "all" &&
      !mainActivityOptions.some((option) => option.value === mainActivityFilter)
    ) {
      setMainActivityFilter("all");
    }
  }, [mainActivityFilter, mainActivityOptions]);

  const filteredRows = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();

    return tableRows.filter((row) => {
      const budgetYearMatched =
        budgetYearFilter === "all" || (row.__branchBudgetYears || []).includes(String(budgetYearFilter));
      const unitMatched = unitFilter === "all" || (row.__branchOrgUnitIds || []).includes(unitFilter);
      const operatingUnitMatched =
        operatingUnitFilter === "all" || (row.__branchOrgUnitIds || []).includes(operatingUnitFilter);
      const planMatched = planFilter === "all" || row.path?.plan === planFilter;
      const productMatched = productFilter === "all" || row.path?.product === productFilter;
      const mainActivityMatched =
        mainActivityFilter === "all" || row.path?.main_activity === mainActivityFilter;
      const keywordMatched = !keyword || row.__searchText.includes(keyword);

      return (
        budgetYearMatched &&
        unitMatched &&
        operatingUnitMatched &&
        planMatched &&
        productMatched &&
        mainActivityMatched &&
        keywordMatched
      );
    });
  }, [
    budgetYearFilter,
    mainActivityFilter,
    operatingUnitFilter,
    planFilter,
    productFilter,
    searchText,
    tableRows,
    unitFilter,
  ]);

  const modalControlColumns = useMemo(
    () =>
      controlColumns.map((column) => ({
        ...column,
        render: (value) => {
          if (column.dataIndex === "date" && value) {
            return dayjs(value).format("DD/MM/BBBB");
          }

          return value || "";
        },
      })),
    []
  );

  const columns = useMemo(
    () => [
      {
        title: "รายการงบประมาณ",
        dataIndex: "__hierarchyText",
        key: "__hierarchyText",
        width: 360,
        fixed: "left",
        render: (value, record) => (
          <div
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 6,
              paddingLeft: Math.max(record.__level - 1, 0) * 8,
              fontWeight: record.__level >= 5 ? 400 : 600,
            }}
          >
            <span style={{ display: "block", flex: 1, whiteSpace: "normal", wordBreak: "break-word" }}>
              {record.__isLeaf ? (
                <>
                  <span style={{ display: "block" }}>
                    
                  {record.__isLeaf && (
                    <Button
                      type="text"
                      size="small"
                      icon={<FileTextOutlined />}
                      title="รายการทะเบียนคุม"
                      onClick={() => openControlModal(record)}
                      style={{ flex: "0 0 auto", marginTop: -2 }}
                    />
            )} 
                  {buildRtarfCode(record)}
                  </span>
                  <span style={{ display: "block", paddingLeft: 14 }}>{value}</span>
                </>
              ) : (
                record.__level > 1 ? `- ${value}` : value || LEVEL_LABELS[record.level_key] || ""
              )}
            </span>
           
          </div>
        ),
      },
      {
        title: "หน่วย",
        key: "unit",
        width: 100,
        render: (_, record) => toDisplayText(getDetailValue(record, "unit")),
      },
      {
        title: "ได้รับสั่งจ่าย",
        key: "ordered_amount",
        width: 100,
        align: "right",
        render: renderLeafPlaceholder,
      },
      {
        title: "ส่งคืน",
        key: "period_right_amount",
        width: 150,
        align: "right",
        render: renderLeafPlaceholder,
      },
      {
        title: "สุทธิ",
        key: "period_right_amount",
        width: 150,
        align: "right",
        render: renderLeafPlaceholder,
      },
      {
        title: "ขอใช้",
        key: "requested_amount",
        width: 100,
        align: "right",
        render: renderLeafPlaceholder,
      },
      {
        title: "ผูกพัน",
        key: "committed_amount",
        width: 100,
        align: "right",
        render: renderLeafPlaceholder,
      },
      {
        title: "เบิกสุทธิ",
        key: "disbursed_right_amount",
        width: 120,
        align: "right",
        render: renderLeafPlaceholder,
      },
      {
        title: "คงเหลือ",
        key: "remaining_allocated_amount",
        width: 140,
        align: "right",
        render: renderLeafPlaceholder,
      },
    ],
    []
  );

  const totalAmount = useMemo(() => tree.reduce((sum, item) => sum + (Number(item.amount) || 0), 0), [tree]);

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <Space direction="vertical" size="small" style={{ width: "100%" }}>
            <Space style={{ display: "flex", justifyContent: "space-between", width: "100%" }} wrap>
              <Space wrap>
                <Title level={4} style={{ margin: 0 }}>
                  ทะเบียนคุมงบประมาณ
                </Title>
                <Select
                  showSearch
                  value={budgetYearFilter}
                  onChange={setBudgetYearFilter}
                  style={{ width: 150 }}
                  optionFilterProp="label"
                  options={budgetYearOptions}
                />
                <Select
                  showSearch
                  value={unitFilter}
                  onChange={(value) => {
                    setUnitFilter(value);
                    setOperatingUnitFilter("all");
                  }}
                  style={{ width: 180 }}
                  optionFilterProp="label"
                  options={unitOptions}
                />
                <Select
                  showSearch
                  value={operatingUnitFilter}
                  onChange={setOperatingUnitFilter}
                  style={{ width: 180 }}
                  optionFilterProp="label"
                  options={operatingUnitOptions}
                />
              </Space>
              <Button icon={<ReloadOutlined />} onClick={loadBudgetTree} loading={loading}>
                รีเฟรช
              </Button>
            </Space>

            <Space wrap>
              <Select
                showSearch
                value={planFilter}
                onChange={(value) => {
                  setPlanFilter(value);
                  setProductFilter("all");
                  setMainActivityFilter("all");
                }}
                style={{ width: 220 }}
                optionFilterProp="label"
                options={planOptions}
              />
              <Select
                showSearch
                value={productFilter}
                onChange={(value) => {
                  setProductFilter(value);
                  setMainActivityFilter("all");
                }}
                style={{ width: 220 }}
                optionFilterProp="label"
                options={productOptions}
              />
              <Select
                showSearch
                value={mainActivityFilter}
                onChange={setMainActivityFilter}
                style={{ width: 240 }}
                optionFilterProp="label"
                options={mainActivityOptions}
              />
              <Input.Search
                allowClear
                placeholder="ค้นหารายการ รหัส หรือหน่วย"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                style={{ width: 300 }}
              />
            </Space>

            <Text type="secondary">
              แสดงข้อมูล {metadata.total_nodes?.toLocaleString("th-TH") || tableRows.length.toLocaleString("th-TH")} รายการ
              จาก {metadata.source_file || "rtrf_budget_tree_filter.json"} งบประมาณรวม {formatNumber(totalAmount)} บาท
            </Text>
          </Space>

          {!loading && tableRows.length === 0 && (
            <Alert type="info" showIcon message="ยังไม่มีข้อมูลทะเบียนคุมงบประมาณสำหรับแสดงผล" />
          )}

          <Table
            size="small"
            columns={columns}
            dataSource={filteredRows}
            rowKey={(record) => record.__rowKey}
            loading={loading}
            sticky
            tableLayout="fixed"
            scroll={{ x: 1000 }}
            pagination={{
              position: ["bottomLeft"],
              pageSize,
              showSizeChanger: true,
              pageSizeOptions: [25, 50, 100, 200],
              onShowSizeChange: (_current, size) => setPageSize(size),
              onChange: (_page, size) => setPageSize(size),
              showTotal: (total) => `ทั้งหมด ${total.toLocaleString("th-TH")} แถว`,
            }}
          />

          <Modal
            open={Boolean(selectedRecord)}
            title={null}
            onCancel={() => setSelectedRecord(null)}
            footer={null}
            width={1500}
            styles={{
              body: {
                maxHeight: "82vh",
                overflowY: "auto",
              },
            }}
          >
            {selectedRecord && (
              <div style={{ fontSize: 15, lineHeight: 1.55 }}>
                <div style={{ display: "flex", gap: 16, alignItems: "baseline", flexWrap: "wrap" }}>
                  <span>
                    รายการย่อย {buildRtarfCode(selectedRecord) || "-"}
                  </span>
                  <span>{selectedRecord.name || "-"}</span>
                  <span>หน่วย {toDisplayText(getDetailValue(selectedRecord, "unit")) || "-"}</span>
                </div>

                {[
                  ["แผนงาน", selectedRecord.path?.plan],
                  ["ผลผลิต", selectedRecord.path?.product],
                  ["กิจกรรมหลัก", selectedRecord.path?.main_activity],
                  ["กิจกรรมรอง", selectedRecord.path?.sub_activity],
                  ["รายการ", selectedRecord.path?.item],
                  ["กลุ่มงาน", selectedRecord.path?.work_group],
                ].map(([label, value]) => (
                  <div key={label} style={{ display: "grid", gridTemplateColumns: "150px 1fr", gap: 12 }}>
                    <span>{label}</span>
                    <span>{value || "-"}</span>
                  </div>
                ))}

                <div style={{ display: "grid", gridTemplateColumns: "150px 1fr", gap: 12 }}>
                  <span>งบประมาณจัดสรร</span>
                  <span>{formatNumber(getDetailValue(selectedRecord, "amount")) || "-"}</span>
                </div>

                <div style={{ marginTop: 24 }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "flex-start",
                      alignItems: "center",
                      gap: 12,
                      marginBottom: 8,
                    }}
                  >
                    <Space wrap>
                      <Select
                        value={selectedFiscalMonth}
                        onChange={setSelectedFiscalMonth}
                        style={{ width: 120 }}
                        options={fiscalMonthOptions}
                      />
                      <Button icon={<FileExcelOutlined />} onClick={handleExportControlExcel}>
                        Export Excel
                      </Button>
                      <Dropdown
                        menu={{
                          items: controlEntryTypeItems,
                          onClick: handleAddControlRow,
                        }}
                        trigger={["click"]}
                      >
                        <Button type="primary">เพิ่มรายการ</Button>
                      </Dropdown>
                    </Space>
                  </div>
                  <Table
                    size="small"
                    bordered
                    columns={modalControlColumns}
                    dataSource={controlRows}
                    rowKey={(record) => record.key}
                    pagination={false}
                    scroll={{ x: 1360 }}
                  />
                </div>
              </div>
            )}
          </Modal>
          <Modal
            open={Boolean(selectedControlEntryType)}
            title={selectedControlEntryType?.label}
            onCancel={() => setSelectedControlEntryType(null)}
            footer={null}
            width={900}
          >
            <div style={{ minHeight: 180 }} />
          </Modal>
        </Space>
      </Card>
    </div>
  );
}

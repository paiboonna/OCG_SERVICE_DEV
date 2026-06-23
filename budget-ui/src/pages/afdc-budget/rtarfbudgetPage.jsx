import React, { useEffect, useMemo, useState } from "react";
import { Alert, Button, Card, Checkbox, Input, Modal, Select, Space, Table, Tooltip, Typography, message } from "antd";
import { FileTextOutlined, ReloadOutlined } from "@ant-design/icons";

const { Title, Text } = Typography;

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

const FILTER_CONFIGS = [
  { key: "plan", label: "ทุกแผนงาน", width: 300 },
  { key: "product", label: "ทุกผลผลิต", width: 300 },
  { key: "main_activity", label: "ทุกกิจกรรมหลัก", width: 300 },
  { key: "sub_activity", label: "ทุกกิจกรรมรอง", width: 300 },
  //{ key: "item", label: "ทุกรายการ", width: 280 },
];

const FILTER_SOURCE_KEYS = {
  plan: "plans",
  product: "products",
  main_activity: "main_activities",
  sub_activity: "sub_activities",
  item: "items",
};

const FILTER_PARENT_KEYS = {
  plan: [],
  product: ["plan"],
  main_activity: ["plan", "product"],
  sub_activity: ["plan", "product", "main_activity"],
  item: ["plan", "product", "main_activity", "sub_activity"],
};

const toText = (value) => String(value ?? "").trim();

const formatNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString("th-TH") : "-";
};

const getDetailValue = (record, key) => record.detail?.[key] ?? record[key];

const getDetailValueLoose = (record, key) => {
  const normalizedKey = key.toLowerCase();
  const detailEntry = Object.entries(record.detail || {}).find(
    ([detailKey]) => detailKey.trim().toLowerCase() === normalizedKey
  );

  return detailEntry ? detailEntry[1] : getDetailValue(record, key);
};

const toDisplayText = (value) => {
  const text = toText(value);
  return text && text !== "0" ? text : "";
};

const getWorkDimension = (record) => toDisplayText(getDetailValueLoose(record, "work_dimension"));

const padCode = (value, length) => {
  const text = toText(value);
  return text ? text.padStart(length, "0") : "";
};

const joinParts = (parts, separator = " ") => parts.map(toText).filter(Boolean).join(separator);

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

  return parts.length ? parts.join("-") : "-";
};

const buildLocation = (record) => {
  const moo = toText(getDetailValue(record, "moo"));
  const place = joinParts([
    getDetailValue(record, "village"),
    getDetailValue(record, "tambon"),
    getDetailValue(record, "amphoe"),
    getDetailValue(record, "province"),
  ]);

  if (moo && place) return `${moo} - ${place}`;
  return moo || place || "-";
};

const buildMapQuery = (record) => {
  const location = buildLocation(record);
  return location === "-" ? "" : location;
};

const buildQuantity = (record) => {
  const quantity = getDetailValue(record, "quantity");
  const unitCount = toText(getDetailValue(record, "unit_count"));
  const formattedQuantity = Number.isFinite(Number(quantity)) ? formatNumber(quantity) : toText(quantity);

  return joinParts([formattedQuantity, unitCount]) || "-";
};

function flattenOrgUnitTree(nodes = [], rows = []) {
  nodes.forEach((node) => {
    const { children, ...nodeWithoutChildren } = node;

    rows.push({
      ...nodeWithoutChildren,
      __rowKey: node.id || `${node.level}-${node.parent_code || "root"}-${node.code}`,
      __level: Number(node.level) || 0,
    });

    flattenOrgUnitTree(children || [], rows);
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

function buildFilterOptions(filters = {}, filterKey, selectedFilters = {}) {
  const sourceKey = FILTER_SOURCE_KEYS[filterKey];
  const parentKeys = FILTER_PARENT_KEYS[filterKey] || [];

  const values = Array.isArray(filters[sourceKey]) ? filters[sourceKey] : [];

  return values
    .filter((item) =>
      parentKeys.every((parentKey) => {
        const selectedValue = selectedFilters[parentKey];
        return selectedValue === "all" || item.path?.[parentKey] === selectedValue;
      })
    )
    .map((item) => ({
      value: item.name,
      label: item.name,
    }));
}

function resetChildFilters(filters, changedKey) {
  const changedIndex = FILTER_CONFIGS.findIndex((config) => config.key === changedKey);

  return FILTER_CONFIGS.reduce(
    (nextFilters, config, index) => ({
      ...nextFilters,
      [config.key]: index > changedIndex ? "all" : nextFilters[config.key],
    }),
    { ...filters }
  );
}

function hasFilterMatch(record, filters) {
  return Object.entries(filters).every(([key, value]) => {
    if (value === "all") return true;
    return record.path?.[key] === value;
  });
}

export default function RtarfBudgetPage() {
  const [tree, setTree] = useState([]);
  const [orgTree, setOrgTree] = useState([]);
  const [filtersMeta, setFiltersMeta] = useState({});
  const [metadata, setMetadata] = useState({});
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [budgetYearFilter, setBudgetYearFilter] = useState("2569");
  const [unitFilter, setUnitFilter] = useState("all");
  const [operatingUnitFilter, setOperatingUnitFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");
  const [showAllAllocatedAmount, setShowAllAllocatedAmount] = useState(false);
  const [showRtarfCodeColumn, setShowRtarfCodeColumn] = useState(false);
  const [selectedSubItem, setSelectedSubItem] = useState(null);
  const [pathFilters, setPathFilters] = useState({
    plan: "all",
    product: "all",
    main_activity: "all",
    sub_activity: "all",
    item: "all",
  });
  const [pageSize, setPageSize] = useState(50);

  const loadBudgetTree = async () => {
    try {
      setLoading(true);
      const [budgetRes, orgRes] = await Promise.all([fetch(DATA_URL), fetch(ORG_UNIT_URL)]);
      const [budgetResult, orgResult] = await Promise.all([budgetRes.json(), orgRes.json()]);

      if (!budgetRes.ok || !orgRes.ok) {
        throw new Error("โหลดข้อมูลรายการงบประมาณไม่สำเร็จ");
      }

      setTree(Array.isArray(budgetResult.tree) ? budgetResult.tree : []);
      setOrgTree(Array.isArray(orgResult.tree) ? orgResult.tree : []);
      setFiltersMeta(budgetResult.filters || {});
      setMetadata(budgetResult.meta || {});
    } catch (err) {
      message.error(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลรายการงบประมาณ");
      setTree([]);
      setOrgTree([]);
      setFiltersMeta({});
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

  const levelOptions = useMemo(
    () => [
      { value: "all", label: "ทุกระดับ" },
      ...Object.entries(LEVEL_LABELS).map(([key, label], index) => ({
        value: index + 1,
        label,
        key,
      })),
    ],
    []
  );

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
      ...units.map((unit) => ({ value: unit.id, label: joinParts([unit.code, unit.name]), unit })),
    ];
  }, [orgRows]);

  const operatingUnitOptions = useMemo(() => {
    const selectedUnit = orgRows.find((row) => row.id === unitFilter);
    const operatingUnits = orgRows
      .filter((row) => {
        if (row.__level !== 3 || !toDisplayText(row.name)) return false;
        return unitFilter === "all" || row.parent_code === selectedUnit?.code;
      })
      .sort((a, b) => toText(a.code).localeCompare(toText(b.code), "th", { numeric: true }));

    return [
      { value: "all", label: "ทุกหน่วยปฏิบัติ" },
      ...operatingUnits.map((unit) => ({ value: unit.id, label: joinParts([unit.code, unit.name]), unit })),
    ];
  }, [orgRows, unitFilter]);

  useEffect(() => {
    if (unitFilter === "all") return;

    const hasSelectedUnit = unitOptions.some((option) => option.value === unitFilter);
    if (!hasSelectedUnit) {
      setUnitFilter("all");
    }
  }, [unitFilter, unitOptions]);

  useEffect(() => {
    if (operatingUnitFilter === "all") return;

    const hasSelectedUnit = operatingUnitOptions.some((option) => option.value === operatingUnitFilter);
    if (!hasSelectedUnit) {
      setOperatingUnitFilter("all");
    }
  }, [operatingUnitFilter, operatingUnitOptions]);

  const pathFilterOptions = useMemo(() => {
    return FILTER_CONFIGS.reduce((options, config) => {
      options[config.key] = [
        { value: "all", label: config.label },
        ...buildFilterOptions(filtersMeta, config.key, pathFilters),
      ];
      return options;
    }, {});
  }, [filtersMeta, pathFilters]);

  const filteredRows = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();

    return tableRows.filter((row) => {
      const budgetYearMatched =
        budgetYearFilter === "all" || (row.__branchBudgetYears || []).includes(String(budgetYearFilter));
      const unitMatched = unitFilter === "all" || (row.__branchOrgUnitIds || []).includes(unitFilter);
      const operatingUnitMatched =
        operatingUnitFilter === "all" || (row.__branchOrgUnitIds || []).includes(operatingUnitFilter);
      const keywordMatched = !keyword || row.__searchText.includes(keyword);
      const levelMatched = levelFilter === "all" || row.__level >= Number(levelFilter);

      return (
        budgetYearMatched &&
        unitMatched &&
        operatingUnitMatched &&
        keywordMatched &&
        levelMatched &&
        hasFilterMatch(row, pathFilters)
      );
    });
  }, [budgetYearFilter, levelFilter, operatingUnitFilter, pathFilters, searchText, tableRows, unitFilter]);

  const displayRows = useMemo(() => {
    let leafNo = 0;

    return filteredRows.map((row) => {
      if (!row.__isLeaf) {
        return {
          ...row,
          __leafNo: "",
        };
      }

      leafNo += 1;
      return {
        ...row,
        __leafNo: leafNo,
      };
    });
  }, [filteredRows]);

  const columns = useMemo(
    () => [
      {
        title: "ลำดับ",
        dataIndex: "__leafNo",
        key: "__leafNo",
        width: 70,
        align: "center",
        fixed: "left",
      },
      {
        title: (
          <span style={{ display: "block", whiteSpace: "normal", overflowWrap: "anywhere" }}>
            รายการงบประมาณ
          </span>
        ),
        dataIndex: "__hierarchyText",
        key: "__hierarchyText",
        width: 460,
        fixed: "left",
        render: (value, record) => (
          <span
            style={{
              display: "block",
              paddingLeft: Math.max(record.__level - 1, 0) * 8,
              fontWeight: record.__level >= 5 ? 400 : 600,
              whiteSpace: "normal",
              wordBreak: "break-word",
            }}
          >
            {record.__isLeaf ? (
              <>
                <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <Button
                    type="text"
                    size="small"
                    icon={<FileTextOutlined />}
                    title="รายละเอียดรายการย่อย"
                    onClick={() => setSelectedSubItem(record)}
                    style={{ width: 22, height: 22, padding: 0 }}
                  />
                  <span> รหัส {buildRtarfCode(record)}</span>
                </span>
                <span style={{ display: "block", paddingLeft: 12 }}>{value}</span>
              </>
            ) : (
              record.__level > 1 ? `- ${value}` : value
            )}
          </span>
        ),
      },
      {
        title: "หน่วย",
        key: "unit",
        width: 100,
        render: (_, record) => toDisplayText(getDetailValue(record, "unit")) || "",
      },
      {
        title: "รหัส นทพ.",
        key: "rtarf_code",
        width: 200,
        align: "center",
        hidden: !showRtarfCodeColumn,
        render: (_, record) => (
          <span style={{ whiteSpace: "nowrap" }}>
            {record.__isLeaf ? buildRtarfCode(record) : ""}
          </span>
        ),
      },
      {
        title: "งบประมาณจัดสรร",
        key: "amount",
        width: 150,
        align: "right",
        render: (_, record) =>
          showAllAllocatedAmount || record.__isLeaf ? formatNumber(getDetailValue(record, "amount")) : "",
      },
      {
        title: "ลักษณะงาน/มิติ",
        key: "work_dimension",
        width: 200,
        render: (_, record) => {
          const value = getWorkDimension(record) || "-";

          return (
            <Tooltip title={value === "-" ? "" : value}>
              <span
                style={{
                  display: "-webkit-box",
                  WebkitBoxOrient: "vertical",
                  WebkitLineClamp: 2,
                  overflow: "hidden",
                  whiteSpace: "normal",
                  wordBreak: "break-word",
                }}
              >
                {value}
              </span>
            </Tooltip>
          );
        },
      },
      {
        title: "จำนวน",
        key: "quantity",
        width: 80,
        render: (_, record) => buildQuantity(record),
      },
      {
        title: "ตำแหน่ง",
        key: "location",
        width: 200,
        render: (_, record) => buildLocation(record),
      },
    ],
    [showAllAllocatedAmount, showRtarfCodeColumn]
  );

  const totalAmount = useMemo(() => tree.reduce((sum, item) => sum + (Number(item.amount) || 0), 0), [tree]);

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <Space direction="vertical" size="small" style={{ width: "100%" }}>
            <Space style={{ display: "flex", justifyContent: "space-between", width: "100%" }} wrap>
              <Space wrap>
                <Title level={4} style={{ margin: 0, width: 300 }}>
                  รายการงบประมาณ นทพ.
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
              {FILTER_CONFIGS.map((config) => (
                <Select
                  key={config.key}
                  showSearch
                  value={pathFilters[config.key]}
                  onChange={(value) =>
                    setPathFilters((current) =>
                      resetChildFilters(
                        {
                          ...current,
                          [config.key]: value,
                        },
                        config.key
                      )
                    )
                  }
                  style={{ width: config.width }}
                  optionFilterProp="label"
                  options={pathFilterOptions[config.key] || []}
                />
              ))}
              <Select value={levelFilter} onChange={setLevelFilter} style={{ width: 150 }} options={levelOptions} />
              <Input.Search
                allowClear
                placeholder="ค้นหารายการ รหัส หน่วย หรือที่ตั้ง"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                style={{ width: 280 }}
              />
            </Space>
            <Text type="secondary">
              แสดงข้อมูล {metadata.total_nodes?.toLocaleString("th-TH") || tableRows.length.toLocaleString("th-TH")} รายการ
              จาก {metadata.source_file || "rtrf_budget_tree_filter.json"} งบประมาณรวม {formatNumber(totalAmount)} บาท
            </Text>
          </Space>

          {!loading && tableRows.length === 0 && (
            <Alert type="info" showIcon message="ยังไม่มีข้อมูลรายการงบประมาณสำหรับแสดงผล" />
          )}

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Space>
              <Checkbox
                checked={showRtarfCodeColumn}
                onChange={(event) => setShowRtarfCodeColumn(event.target.checked)}
              >
                แสดงรหัส นทพ.
              </Checkbox>
              <Checkbox
                checked={showAllAllocatedAmount}
                onChange={(event) => setShowAllAllocatedAmount(event.target.checked)}
              >
                แสดงงบประมาณจัดสรรทั้งหมด
              </Checkbox>
            </Space>
          </div>

          <Table
            size="small"
            columns={columns}
            dataSource={displayRows}
            rowKey={(record) => record.__rowKey}
            loading={loading}
            sticky
            tableLayout="fixed"
            scroll={{ x: showRtarfCodeColumn ? 1420 : 1220 }}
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
            open={Boolean(selectedSubItem)}
            title="รายละเอียดรายการย่อย"
            onCancel={() => setSelectedSubItem(null)}
            footer={null}
            width={1280}
            styles={{
              body: {
                maxHeight: "82vh",
                overflowY: "auto",
              },
            }}
          >
            {selectedSubItem && (
              <div style={{ fontSize: 16, lineHeight: 1.45 }}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "90px 330px 130px 1fr",
                    columnGap: 22,
                    rowGap: 2,
                    alignItems: "baseline",
                  }}
                >
                  <Text strong>รหัส นทพ.</Text>
                  <Text>{buildRtarfCode(selectedSubItem)}</Text>
                  <Text strong>รายการย่อย</Text>
                  <Text>{selectedSubItem.name || "-"}</Text>

                  <Text strong>หน่วย</Text>
                  <Text>{toDisplayText(getDetailValue(selectedSubItem, "unit")) || "-"}</Text>
                  <Text strong>งบประมาณจัดสรร</Text>
                  <Text>{formatNumber(getDetailValue(selectedSubItem, "amount"))}</Text>
                </div>

                <div style={{ display: "flex", gap: 12, marginTop: 2, alignItems: "baseline" }}>
                  <Text strong style={{ flex: "0 0 120px" }}>
                    ลักษณะงาน/มิติ
                  </Text>
                  <Text style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                    {joinParts([getWorkDimension(selectedSubItem) || "-", buildQuantity(selectedSubItem)])}
                  </Text>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "90px 1fr", gap: 12, marginTop: 2 }}>
                  <Text strong>ตำแหน่ง</Text>
                  <Text>{buildLocation(selectedSubItem)}</Text>
                </div>

                {/*<div style={{ display: "grid", gridTemplateColumns: "160px 1fr", gap: 12, marginTop: 4 }}>
                  <Text>work_dimension</Text>
                  <Text style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                    {getWorkDimension(selectedSubItem) || "-"}
                  </Text>
                </div>*/}

                <div style={{ display: "flex", gap: 14, marginTop: 2, alignItems: "baseline" }}>
                  <Text style={{ flex: "0 0 170px" }}>รหัส GFMIS</Text>
                  <Text>
                    {[
                      toDisplayText(getDetailValue(selectedSubItem, "gf_fund_source_code")),
                      toDisplayText(getDetailValue(selectedSubItem, "gf_budget_code")),
                      toDisplayText(getDetailValue(selectedSubItem, "gf_main_activity_code")),
                    ]
                      .filter(Boolean)
                      .join(" / ") || "-"}
                  </Text>
                </div>

                <div style={{ display: "flex", gap: 14, marginTop: 2, alignItems: "baseline" }}>
                  <Text style={{ flex: "0 0 170px" }}>rtarf_budget_code</Text>
                  <Text>{toDisplayText(getDetailValue(selectedSubItem, "rtarf_budget_code")) || "-"}</Text>
                  <Text style={{ flex: "0 0 60px" }}>รายการ</Text>
                  <Text>{selectedSubItem.path?.item || "-"}</Text>
                </div>

                <div style={{ display: "flex", gap: 14, marginTop: 2, alignItems: "baseline" }}>
                  <Text strong style={{ flex: "0 0 80px" }}>
                    กลุ่มงาน
                  </Text>
                  <Text>{selectedSubItem.path?.work_group || "-"}</Text>
                </div>

                <div style={{ marginTop: 28, borderTop: "1px dashed #333", paddingTop: 12 }}>
                  <Text style={{ display: "block", marginBottom: 8, textAlign: "center" }}>
                    แสดง google map จากข้อมูล ตำแหน่ง
                  </Text>
                  {buildMapQuery(selectedSubItem) ? (
                    <iframe
                      title="แผนที่ตำแหน่งรายการย่อย"
                      src={`https://maps.google.com/maps?q=${encodeURIComponent(
                        buildMapQuery(selectedSubItem)
                      )}&output=embed`}
                      style={{
                        width: "100%",
                        height: 360,
                        border: 0,
                        display: "block",
                      }}
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                  ) : (
                    <Text type="secondary" style={{ display: "block", textAlign: "center" }}>
                      ไม่มีข้อมูลตำแหน่งสำหรับแสดงแผนที่
                    </Text>
                  )}
                </div>
              </div>
            )}
          </Modal>
        </Space>
      </Card>
    </div>
  );
}

import React, { useEffect, useMemo, useState } from "react";
import { Alert, Button, Card, Checkbox, Input, Modal, Select, Space, Table, Tag, Tooltip, Typography, message } from "antd";
import { FileTextOutlined, ReloadOutlined } from "@ant-design/icons";

const { Title, Text } = Typography;

const DEFAULT_YEAR = "2569";
const ORG_UNIT_TREE_URL = `${import.meta.env.BASE_URL}data/org_unit_tree.json`;

const toText = (value) => String(value ?? "").trim();

const normalizeUnitNameKey = (value) =>
  toText(value)
    .replace(/\s+/g, "")
    .replace(/[.]/g, "")
    .toLowerCase();

const getUnitNameKeyVariants = (value) => {
  const key = normalizeUnitNameKey(value);
  return [key, key.replace(/นทพ/g, "")].filter(Boolean);
};

const getStrictUnitNameKeyVariants = (value) => {
  const key = normalizeUnitNameKey(value);
  const suffixlessKey = key.replace(/(นทพ|เธเธ—เธ)$/u, "");

  return [
    key,
    suffixlessKey && suffixlessKey.length >= 3 ? suffixlessKey : "",
  ].filter(Boolean);
};

const formatNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString("th-TH") : "";
};

const formatAfdcCode = (value) => {
  const digits = toText(value).replace(/\D/g, "");
  if (digits.length !== 21) return toText(value) || "-";

  return [
    digits.slice(0, 2),
    digits.slice(2, 4),
    digits.slice(4, 7),
    digits.slice(7, 9),
    `${digits.slice(9, 10)} ${digits.slice(10, 12)}`,
    digits.slice(12, 15),
    digits.slice(15, 18),
    digits.slice(18, 21),
  ].join("-");
};

const joinDisplayParts = (parts, separator = " ") => parts.map(toText).filter(Boolean).join(separator);

const buildBudgetItemQuantity = (record) =>
  joinDisplayParts([formatNumber(record?.quantity), record?.unit_count_name]) || "-";

const buildBudgetItemGfmis = (record) =>
  [
    ["รหัสแหล่งเงิน", record?.gf_fund_code],
    ["รหัสงบประมาณ", record?.gf_budget_code],
    ["รหัสกิจกรรมหลัก", record?.gf_activity_code],
  ]
    .map(([label, value]) => {
      const text = toText(value);
      return text ? `${label} ${text}` : "";
    })
    .filter(Boolean)
    .join("  |  ") || "-";

const buildBudgetItemMapQuery = (record) => toText(record?.addr);

const buildQueryString = (filters = {}) => {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    const text = toText(value);
    if (text && text !== "all") params.set(key, text);
  });

  return params.toString();
};

const hasSearchMatch = (row, keyword) => {
  if (!keyword) return true;

  return [
    row.afdc_code,
    row.budget_no,
    row.running_no,
    row.plan_name,
    row.product_name,
    row.main_activity_name,
    row.sub_activity_name,
    row.budget_name,
    row.group_name,
    row.item_name,
    row.work_description,
    row.addr,
    row.responsible_unit,
    row.expense_type,
    row.gf_activity_code,
    row.gf_budget_code,
    row.gf_fund_code,
  ]
    .map(toText)
    .join(" ")
    .toLowerCase()
    .includes(keyword);
};

const normalizeOptions = (items = [], allLabel) => [
  { value: "all", label: allLabel },
  ...items.map((item) => ({
    value: toText(item.value),
    label: toText(item.label || item.value),
  })),
];

const makeOrgUnitOptions = (items = [], allLabel) => [
  { value: "all", label: allLabel },
  ...items.map((item) => ({
    value: item.id,
    label: [item.code, item.name].filter(Boolean).join(" "),
  })),
];

const renderClamp = (value, lines = 2) => {
  const text = toText(value) || "-";

  return (
    <Tooltip title={text === "-" ? "" : text}>
      <span
        style={{
          display: "-webkit-box",
          WebkitBoxOrient: "vertical",
          WebkitLineClamp: lines,
          overflow: "hidden",
          whiteSpace: "normal",
          wordBreak: "break-word",
        }}
      >
        {text}
      </span>
    </Tooltip>
  );
};

const stripBudgetPrefix = (value) =>
  toText(value).replace(/^(รายการย่อย|รายการ|กลุ่มงาน|กลุ่ม)\s*/u, "");

const makeGroupKey = (...parts) => parts.map((part) => toText(part) || "-").join("|");

const hierarchyLevelMeta = {
  plan: { indent: 0, bold: true },
  product: { indent: 12, bold: true, dash: true },
  main_activity: { indent: 24, bold: true, dash: true },
  sub_activity: { indent: 36, bold: true, dash: true },
  budget_item: { indent: 48, dash: true },
  group: { indent: 58, dash: true },
  sub_item: { indent: 78 },
};

const levelOptions = [
  { value: "all", label: "ทุกระดับ" },
  { value: "plan", label: "แผนงาน" },
  { value: "product", label: "ผลผลิต" },
  { value: "main_activity", label: "กิจกรรมหลัก" },
  { value: "sub_activity", label: "กิจกรรมรอง" },
  { value: "budget_item", label: "รายการ" },
  { value: "group", label: "กลุ่มงาน" },
  { value: "sub_item", label: "รายการย่อย" },
];

const levelOrder = levelOptions.filter((option) => option.value !== "all").map((option) => option.value);

function buildHierarchyDisplayRows(rows = []) {
  const displayRows = [];
  const seen = new Set();
  let leafNo = 0;

  const pushGroupRow = (key, level, name, source = {}, ancestorKeys = []) => {
    if (seen.has(key)) return;
    seen.add(key);
    displayRows.push({
      ...source,
      __rowKey: key,
      __type: level,
      __name: name,
      __isLeaf: false,
      __ancestorKeys: ancestorKeys,
    });
  };

  rows.forEach((row, index) => {
    const planKey = makeGroupKey("plan", row.plan_code);
    const productKey = makeGroupKey("product", row.plan_code, row.product_code);
    const mainActivityKey = makeGroupKey("main", row.plan_code, row.product_code, row.main_activity_code);
    const subActivityKey = makeGroupKey(
      "sub",
      row.plan_code,
      row.product_code,
      row.main_activity_code,
      row.sub_activity_code
    );
    const budgetKey = makeGroupKey(
      "budget",
      row.plan_code,
      row.product_code,
      row.main_activity_code,
      row.sub_activity_code,
      row.running_no
    );
    const groupKey = makeGroupKey(
      "group",
      row.plan_code,
      row.product_code,
      row.main_activity_code,
      row.sub_activity_code,
      row.running_no,
      row.group_name
    );

    pushGroupRow(
      planKey,
      "plan",
      ["แผนงาน", row.plan_name].filter(Boolean).join(" "),
      row,
      []
    );
    pushGroupRow(
      productKey,
      "product",
      ["ผลผลิต", row.product_name].filter(Boolean).join(" "),
      row,
      [planKey]
    );
    pushGroupRow(
      mainActivityKey,
      "main_activity",
      ["กิจกรรมหลัก", row.main_activity_name].filter(Boolean).join(" "),
      row,
      [planKey, productKey]
    );
    pushGroupRow(
      subActivityKey,
      "sub_activity",
      ["กิจกรรมรอง", row.sub_activity_name].filter(Boolean).join(" "),
      row,
      [planKey, productKey, mainActivityKey]
    );
    pushGroupRow(
      budgetKey,
      "budget_item",
      ["รายการ", stripBudgetPrefix(row.budget_name)].filter(Boolean).join(" "),
      row,
      [planKey, productKey, mainActivityKey, subActivityKey]
    );
    pushGroupRow(
      groupKey,
      "group",
      ["กลุ่มงาน", stripBudgetPrefix(row.group_name)].filter(Boolean).join(" "),
      row,
      [planKey, productKey, mainActivityKey, subActivityKey, budgetKey]
    );

    leafNo += 1;
    displayRows.push({
      ...row,
      __rowKey: row.alc_items_id || `${row.afdc_code || row.running_no || "row"}-${index}`,
      __rowNo: leafNo,
      __type: "sub_item",
      __name: stripBudgetPrefix(row.item_name),
      __isLeaf: true,
      __ancestorKeys: [planKey, productKey, mainActivityKey, subActivityKey, budgetKey, groupKey],
    });
  });

  return displayRows;
}

export default function BudgetItemPage() {
  const [rows, setRows] = useState([]);
  const [filterOptions, setFilterOptions] = useState({});
  const [orgUnits, setOrgUnits] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filtersLoading, setFiltersLoading] = useState(false);
  const [orgUnitsLoading, setOrgUnitsLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [selectedRow, setSelectedRow] = useState(null);
  const [levelFilter, setLevelFilter] = useState("all");
  const [unitFilter, setUnitFilter] = useState("all");
  const [operatingUnitFilter, setOperatingUnitFilter] = useState("all");
  const [showWorkAndPositionColumns, setShowWorkAndPositionColumns] = useState(true);
  const [filters, setFilters] = useState({
    budget_year: DEFAULT_YEAR,
    plan_code: "all",
    product_code: "all",
    main_activity_code: "all",
    sub_activity_code: "all",
  });

  const fetchFilterOptions = async (nextFilters = filters) => {
    try {
      setFiltersLoading(true);
      const queryString = buildQueryString({
        budget_year: nextFilters.budget_year,
        plan_code: nextFilters.plan_code,
        product_code: nextFilters.product_code,
        main_activity_code: nextFilters.main_activity_code,
        sub_activity_code: nextFilters.sub_activity_code,
      });
      const res = await fetch(`/api/budget-alc-items/filters${queryString ? `?${queryString}` : ""}`);
      const result = await res.json();

      if (!res.ok || result.status !== "success") {
        throw new Error(result.message || "โหลดตัวกรองรายการงบประมาณไม่สำเร็จ");
      }

      setFilterOptions(result.data || {});
    } catch (err) {
      message.error(err.message || "เกิดข้อผิดพลาดในการโหลดตัวกรองรายการงบประมาณ");
      setFilterOptions({});
    } finally {
      setFiltersLoading(false);
    }
  };

  const fetchRows = async (nextFilters = filters) => {
    try {
      setLoading(true);
      const queryString = buildQueryString(nextFilters);
      const res = await fetch(`/api/budget-alc-items/flat${queryString ? `?${queryString}` : ""}`);
      const result = await res.json();

      if (!res.ok || result.status !== "success") {
        throw new Error(result.message || "โหลดรายการงบประมาณไม่สำเร็จ");
      }

      setRows(Array.isArray(result.data) ? result.data : []);
    } catch (err) {
      message.error(err.message || "เกิดข้อผิดพลาดในการโหลดรายการงบประมาณ");
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchOrgUnits = async () => {
    try {
      setOrgUnitsLoading(true);
      const res = await fetch(ORG_UNIT_TREE_URL);
      const result = await res.json();
      setOrgUnits(Array.isArray(result.flat) ? result.flat : []);
    } catch (err) {
      message.error(err.message || "โหลดข้อมูลหน่วยงานไม่สำเร็จ");
      setOrgUnits([]);
    } finally {
      setOrgUnitsLoading(false);
    }
  };

  const reload = async (nextFilters = filters) => {
    await Promise.all([fetchFilterOptions(nextFilters), fetchRows(nextFilters)]);
  };

  useEffect(() => {
    fetchOrgUnits();
    reload(filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setFilterValue = (key, value) => {
    setFilters((current) => {
      const next = { ...current, [key]: value };

      if (key === "budget_year") {
        next.plan_code = "all";
        next.product_code = "all";
        next.main_activity_code = "all";
        next.sub_activity_code = "all";
      }

      if (key === "plan_code") {
        next.product_code = "all";
        next.main_activity_code = "all";
        next.sub_activity_code = "all";
      }

      if (key === "product_code") {
        next.main_activity_code = "all";
        next.sub_activity_code = "all";
      }

      if (key === "main_activity_code") {
        next.sub_activity_code = "all";
      }

      reload(next);
      return next;
    });
  };

  const unitItems = useMemo(() => orgUnits.filter((item) => Number(item.level) === 2), [orgUnits]);

  const operatingUnitItems = useMemo(
    () =>
      orgUnits.filter(
        (item) => Number(item.level) === 3 && (unitFilter === "all" || item.parent_id === unitFilter)
      ),
    [orgUnits, unitFilter]
  );

  const selectedUnitNameKeys = useMemo(() => {
    const addUnitKeys = (keys, name) => {
      getStrictUnitNameKeyVariants(name).forEach((key) => keys.add(key));
    };

    if (operatingUnitFilter !== "all") {
      const selectedOperatingUnit = orgUnits.find((item) => item.id === operatingUnitFilter);
      const keys = new Set();
      addUnitKeys(keys, selectedOperatingUnit?.name);
      return keys;
    }

    if (unitFilter === "all") return null;

    const selectedUnit = orgUnits.find((item) => item.id === unitFilter);
    const keys = new Set();
    const childUnits = orgUnits.filter((item) => Number(item.level) === 3 && item.parent_id === unitFilter);

    if (childUnits.length > 0) {
      childUnits.forEach((item) => addUnitKeys(keys, item.name));
    } else {
      addUnitKeys(keys, selectedUnit?.name);
    }

    keys.delete("");
    return keys;
  }, [operatingUnitFilter, orgUnits, unitFilter]);

  const filteredRows = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();
    return rows.filter((row) => {
      if (!hasSearchMatch(row, keyword)) return false;
      if (!selectedUnitNameKeys) return true;
      return getStrictUnitNameKeyVariants(row.responsible_unit).some((key) => selectedUnitNameKeys.has(key));
    });
  }, [rows, searchText, selectedUnitNameKeys]);

  const tableRows = useMemo(() => {
    const displayRows = buildHierarchyDisplayRows(filteredRows);
    if (levelFilter === "all") return displayRows;

    const selectedIndex = levelOrder.indexOf(levelFilter);
    const visibleRowKeys = new Set();
    const hasKeyword = Boolean(searchText.trim());

    displayRows.forEach((row) => {
      if (levelOrder.indexOf(row.__type) < selectedIndex) return;

      visibleRowKeys.add(row.__rowKey);

      if (hasKeyword) {
        (row.__ancestorKeys || []).forEach((key) => visibleRowKeys.add(key));
      }
    });

    return displayRows.filter((row) => visibleRowKeys.has(row.__rowKey));
  }, [filteredRows, levelFilter, searchText]);

  const summaryAmount = useMemo(
    () => rows.reduce((sum, row) => sum + (Number(row.allocated_amount) || 0), 0),
    [rows]
  );

  const columns = useMemo(() => {
    const baseColumns = [
      {
        title: "ลำดับ",
        dataIndex: "__rowNo",
        key: "__rowNo",
        width: 64,
        align: "center",
        fixed: "left",
        render: (value, record) => (record.__isLeaf ? value : ""),
      },
      {
        title: "รายการงบประมาณ",
        dataIndex: "__name",
        key: "__name",
        width: 500,
        fixed: "left",
        render: (value, record) => (
          <div
            className={`budget-item-name budget-item-name-${record.__type}`}
            style={{ paddingLeft: hierarchyLevelMeta[record.__type]?.indent || 0 }}
          >
            {record.__isLeaf ? (
              <>
                <div className="budget-item-code-line">
                  <Button
                    type="text"
                    size="small"
                    icon={<FileTextOutlined />}
                    onClick={() => setSelectedRow(record)}
                    style={{ width: 24, height: 24, padding: 0 }}
                  />
                  <span>รหัส {formatAfdcCode(record.afdc_code)}</span>
                </div>
                <div>รายการย่อย {value || "-"}</div>
              </>
            ) : (
              <span>
                {hierarchyLevelMeta[record.__type]?.dash ? "- " : ""}
                {value || "-"}
              </span>
            )}
          </div>
        ),
      },
      {
        title: "หน่วย",
        dataIndex: "responsible_unit",
        key: "responsible_unit",
        width: 140,
        render: (value, record) => (record.__isLeaf ? value || "-" : ""),
      },
      ...(showWorkAndPositionColumns
        ? [
            {
              title: "ลักษณะงาน/มิติ / ตำแหน่ง",
              dataIndex: "work_description",
              key: "work_description",
              width: 260,
              render: (value, record) => {
                if (record.__type !== "sub_item") return "";

                const workDescription = toText(value) || "-";
                const position = toText(record.addr);

                return (
                  <Tooltip title={[workDescription, position && `- ${position}`].filter(Boolean).join("\n")}>
                    <span
                      style={{
                        display: "-webkit-box",
                        WebkitBoxOrient: "vertical",
                        WebkitLineClamp: 3,
                        overflow: "hidden",
                        whiteSpace: "normal",
                        wordBreak: "break-word",
                      }}
                    >
                      <span>{workDescription}</span>
                      {position && (
                        <span style={{ display: "block" }}>
                          - {position}
                        </span>
                      )}
                    </span>
                  </Tooltip>
                );
              },
            },
          ]
        : []),
      {
        title: "งบประมาณจัดสรร",
        dataIndex: "allocated_amount",
        key: "allocated_amount",
        width: 140,
        align: "right",
        render: (value, record) => (record.__isLeaf ? formatNumber(value) || "-" : ""),
      },
    ];

    return baseColumns;
  }, [showWorkAndPositionColumns]);

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-start", gap: 16, flexWrap: "wrap" }}>
            <Space direction="vertical" size={2} className="budget-item-title-block">
              <Title level={4} style={{ margin: 0 }}>
                <span>รายการงบประมาณ นทพ.</span>
                <span className="budget-item-title-original">
                รายการงบประมาณ
                </span>
              </Title>
              <Text type="secondary">แสดงข้อมูลจาก GET /api/budget-alc-items/flat</Text>
            </Space>

            <Space wrap className="budget-item-title-filters">
              <Select
                showSearch
                value={filters.budget_year}
                onChange={(value) => setFilterValue("budget_year", value)}
                style={{ width: 150 }}
                optionFilterProp="label"
                options={normalizeOptions(filterOptions.years, "ทุกปี")}
                loading={filtersLoading}
              />
              <Select
                showSearch
                value={unitFilter}
                onChange={(value) => {
                  setUnitFilter(value);
                  setOperatingUnitFilter("all");
                }}
                style={{ width: 250 }}
                optionFilterProp="label"
                options={makeOrgUnitOptions(unitItems, "ทุกหน่วยงาน")}
                loading={orgUnitsLoading}
              />
              <Select
                showSearch
                value={operatingUnitFilter}
                onChange={setOperatingUnitFilter}
                style={{ width: 250 }}
                optionFilterProp="label"
                options={makeOrgUnitOptions(operatingUnitItems, "ทุกหน่วยปฏิบัติ")}
                loading={orgUnitsLoading}
                disabled={unitFilter !== "all" && operatingUnitItems.length === 0}
              />
            </Space>

            {false && (
            <Space wrap className="budget-item-toolbar-top">
              
              <Input.Search
                allowClear
                placeholder="ค้นหาในตาราง"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                style={{ width: 280 }}
              />

              <Select
                showSearch
                value={levelFilter}
                onChange={setLevelFilter}
                style={{ width: 150 }}
                optionFilterProp="label"
                options={levelOptions}
              />

              <Button icon={<ReloadOutlined />} onClick={() => reload(filters)} loading={loading || filtersLoading}>
                รีเฟรช
              </Button>

            </Space>
            )}
          </div>

          <Space wrap className="budget-item-filter-row">
            <Select
              showSearch
              value={filters.budget_year}
              onChange={(value) => setFilterValue("budget_year", value)}
              style={{ width: 150 }}
              optionFilterProp="label"
              options={normalizeOptions(filterOptions.years, " ")}
              loading={filtersLoading}
            />
            <Select
              showSearch
              value={unitFilter}
              onChange={(value) => {
                setUnitFilter(value);
                setOperatingUnitFilter("all");
              }}
              style={{ width: 240 }}
              optionFilterProp="label"
              options={makeOrgUnitOptions(unitItems, "ทุกหน่วยงาน")}
              loading={orgUnitsLoading}
            />
            <Select
              showSearch
              value={operatingUnitFilter}
              onChange={setOperatingUnitFilter}
              style={{ width: 240 }}
              optionFilterProp="label"
              options={makeOrgUnitOptions(operatingUnitItems, "ทุกหน่วยปฏิบัติ")}
              loading={orgUnitsLoading}
              disabled={unitFilter !== "all" && operatingUnitItems.length === 0}
            />
            <Select
              showSearch
              value={filters.plan_code}
              onChange={(value) => setFilterValue("plan_code", value)}
              style={{ width: 280 }}
              optionFilterProp="label"
              options={normalizeOptions(filterOptions.plans, "ทุกแผนงาน")}
              loading={filtersLoading}
            />
            <Select
              showSearch
              value={filters.product_code}
              onChange={(value) => setFilterValue("product_code", value)}
              style={{ width: 260 }}
              optionFilterProp="label"
              options={normalizeOptions(filterOptions.products, "ทุกผลผลิต")}
              loading={filtersLoading}
            />
            <Select
              showSearch
              value={filters.main_activity_code}
              onChange={(value) => setFilterValue("main_activity_code", value)}
              style={{ width: 260 }}
              optionFilterProp="label"
              options={normalizeOptions(filterOptions.main_activities, "ทุกกิจกรรมหลัก")}
              loading={filtersLoading}
            />
            <Select
              showSearch
              value={filters.sub_activity_code}
              onChange={(value) => setFilterValue("sub_activity_code", value)}
              style={{ width: 260 }}
              optionFilterProp="label"
              options={normalizeOptions(filterOptions.sub_activities, "ทุกกิจกรรมรอง")}
              loading={filtersLoading}
            />
          </Space>

          <Space wrap className="budget-item-summary-tags">
            <Tag color="geekblue">ทั้งหมด {rows.length.toLocaleString("th-TH")} รายการ</Tag>
            {searchText.trim() && <Tag color="green">ผลค้นหา {filteredRows.length.toLocaleString("th-TH")} รายการ</Tag>}
            <Tag color="blue">เงินจัดสรร {formatNumber(summaryAmount)} บาท</Tag>
          </Space>

          <Space wrap className="budget-item-table-toolbar">
            <Select
              showSearch
              value={levelFilter}
              onChange={setLevelFilter}
              style={{ width: 256 }}
              optionFilterProp="label"
              options={levelOptions}
            />
            <Input.Search
              allowClear
              placeholder="ค้นหาในตาราง"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              style={{ width: 380 }}
            />
            <Button icon={<ReloadOutlined />} onClick={() => reload(filters)} loading={loading || filtersLoading}>
              รีเฟรช
            </Button>
            <Checkbox
              checked={showWorkAndPositionColumns}
              onChange={(event) => setShowWorkAndPositionColumns(event.target.checked)}
            >
              แสดง ลักษณะงาน/มิติ ตำแหน่ง
            </Checkbox>
          </Space>

          {!loading && rows.length === 0 && (
            <Alert type="info" showIcon message="ยังไม่มีข้อมูลรายการงบประมาณสำหรับแสดงผล" />
          )}

          <Table
            bordered
            size="small"
            columns={columns}
            dataSource={tableRows}
            rowKey={(record) => record.__rowKey}
            loading={loading}
            sticky
            tableLayout="fixed"
            scroll={{ x: showWorkAndPositionColumns ? 1104 : 844 }}
            rowClassName={(record) => `budget-item-row budget-item-row-${record.__type}`}
            pagination={{
              pageSize: 50,
              showSizeChanger: true,
              pageSizeOptions: [25, 50, 100, 200],
              showTotal: (total) => `ทั้งหมด ${total.toLocaleString("th-TH")} รายการ`,
            }}
          />

          <Modal
            open={Boolean(selectedRow)}
            title="รายละเอียดรายการย่อย"
            onCancel={() => setSelectedRow(null)}
            footer={null}
            width={1280}
            styles={{
              body: {
                maxHeight: "82vh",
                overflowY: "auto",
              },
            }}
          >
            {selectedRow && (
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
                  <Text>{formatAfdcCode(selectedRow.afdc_code)}</Text>
                  <Text strong>รายการย่อย</Text>
                  <Text>{stripBudgetPrefix(selectedRow.item_name) || selectedRow.__name || "-"}</Text>

                  <Text strong>หน่วย</Text>
                  <Text>{selectedRow.responsible_unit || "-"}</Text>
                  <Text strong>งบประมาณจัดสรร</Text>
                  <Text>{formatNumber(selectedRow.allocated_amount) || "-"}</Text>
                </div>

                <div style={{ display: "flex", gap: 12, marginTop: 2, alignItems: "baseline" }}>
                  <Text strong style={{ flex: "0 0 120px" }}>
                    ลักษณะงาน/มิติ
                  </Text>
                  <Text style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                    {joinDisplayParts([selectedRow.work_description || "-", buildBudgetItemQuantity(selectedRow)])}
                  </Text>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "90px 1fr", gap: 12, marginTop: 2 }}>
                  <Text strong>ตำแหน่ง</Text>
                  <Text>{selectedRow.addr || "-"}</Text>
                </div>

                <div style={{ display: "flex", gap: 14, marginTop: 2, alignItems: "baseline" }}>
                  <Text style={{ flex: "0 0 170px" }}>รหัส GFMIS</Text>
                  <Text>{buildBudgetItemGfmis(selectedRow)}</Text>
                </div>

                <div style={{ marginTop: 28, borderTop: "1px dashed #333", paddingTop: 12 }}>
                  <Text style={{ display: "block", marginBottom: 8, textAlign: "center" }}>
                    แสดง google map จากข้อมูล ตำแหน่ง
                  </Text>
                  {buildBudgetItemMapQuery(selectedRow) ? (
                    <iframe
                      title="แผนที่ตำแหน่งรายการย่อย"
                      src={`https://maps.google.com/maps?q=${encodeURIComponent(
                        buildBudgetItemMapQuery(selectedRow)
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

          <style>{`
            .budget-item-toolbar-top {
              display: none;
            }

            .budget-item-title-original {
              display: none;
            }

            .budget-item-title-original + .ant-typography,
            .budget-item-title-original ~ .ant-typography {
              display: none;
            }

            .budget-item-title-block .ant-typography-secondary {
              display: none;
            }

            .budget-item-title-filters {
              flex: 1;
              min-width: 640px;
            }

            .budget-item-filter-row > .ant-space-item:nth-child(-n + 3) {
              display: none;
            }

            .budget-item-summary-tags {
              display: none;
            }

            .budget-item-table-toolbar {
              width: 100%;
              justify-content: flex-start;
            }

            .budget-item-name {
              white-space: normal;
              word-break: break-word;
              line-height: 1.45;
            }

            .budget-item-row-plan td,
            .budget-item-row-product td,
            .budget-item-row-main_activity td,
            .budget-item-row-sub_activity td {
              background: #fafafa;
              font-weight: 700;
            }

            .budget-item-row-budget_item td,
            .budget-item-row-group td {
              background: #fff;
              font-weight: 600;
            }

            .budget-item-row-sub_item td {
              background: #fff;
              vertical-align: top;
            }

            .budget-item-code-line {
              display: flex;
              align-items: center;
              gap: 6px;
              color: #1f1f1f;
              white-space: nowrap;
            }
          `}</style>
        </Space>
      </Card>
    </div>
  );
}

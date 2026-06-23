import React, { useEffect, useMemo, useState } from "react";
import { Alert, Button, Checkbox, DatePicker, Input, InputNumber, Modal, Select, Space, Table, Tag, Tooltip, Typography, message } from "antd";
import thTH from "antd/es/date-picker/locale/th_TH";
import { PlusOutlined, ReloadOutlined } from "@ant-design/icons";

const { Text, Title } = Typography;

const DEFAULT_YEAR = "2569";
const PAYMENT_HEAD_TYPE = "PA";
const ORG_UNIT_TREE_URL = `${import.meta.env.BASE_URL}data/org_unit_tree.json`;

const toText = (value) => String(value ?? "").trim();

const formatNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString("th-TH") : "";
};

const formatDate = (value) => {
  const text = toText(value);
  if (!text) return "";

  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;

  return date.toLocaleDateString("th-TH", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
};

const formatThaiDatePickerValue = (value) => {
  if (!value) return "";

  return value.add(543, "year").format("DD/MM/YYYY");
};

const normalizeUnitNameKey = (value) =>
  toText(value)
    .replace(/\s+/g, "")
    .replace(/[.]/g, "")
    .toLowerCase();

const getUnitNameKeyVariants = (value) => {
  const key = normalizeUnitNameKey(value);
  const suffixlessKey = key.replace(/นทพ$/u, "");

  return [key, suffixlessKey && suffixlessKey.length >= 3 ? suffixlessKey : ""].filter(Boolean);
};

const buildQueryString = (filters = {}) => {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    const text = toText(value);
    if (text && text !== "all") params.set(key, text);
  });

  return params.toString();
};

const makeOption = (value, label = value) => ({
  value: toText(value),
  label: toText(label || value),
});

const makeAllOptions = (values, allLabel) => [
  { value: "all", label: allLabel },
  ...[...values]
    .filter(Boolean)
    .sort((a, b) => String(a).localeCompare(String(b), "th", { numeric: true }))
    .map((value) => makeOption(value)),
];

const makeOrgUnitOptions = (items = [], allLabel) => [
  { value: "all", label: allLabel },
  ...items.map((item) => ({
    value: item.id,
    label: [item.code, item.name].filter(Boolean).join(" "),
  })),
];

const makeGroupKey = (...parts) => parts.map((part) => toText(part) || "-").join("|");

const stripBudgetPrefix = (value) =>
  toText(value).replace(/^(รายการย่อย|รายการ|กลุ่มงาน|กลุ่ม)\s*/u, "");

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

const hierarchyLevelMeta = {
  plan: { indent: 0, bold: true },
  product: { indent: 12, bold: true, dash: true },
  main_activity: { indent: 24, bold: true, dash: true },
  sub_activity: { indent: 36, bold: true, dash: true },
  budget_item: { indent: 48, dash: true },
  sub_item: { indent: 60 },
};

const levelOptions = [
  { value: "all", label: "ทุกระดับ" },
  { value: "plan", label: "แผนงาน" },
  { value: "product", label: "ผลผลิต" },
  { value: "main_activity", label: "กิจกรรมหลัก" },
  { value: "sub_activity", label: "กิจกรรมรอง" },
  { value: "budget_item", label: "รายการ" },
  { value: "sub_item", label: "รายการย่อย" },
];

const levelOrder = levelOptions.filter((option) => option.value !== "all").map((option) => option.value);

function hasSearchMatch(row, keyword) {
  if (!keyword) return true;

  return [
    row.plan_name,
    row.product_name,
    row.main_activity_name,
    row.sub_activity_name,
    row.rtarf_code,
    row.budget_name,
    row.afdc_code,
    row.item_name,
    row.responsible_unit,
    row.head_book_no,
    row.work_description,
    row.addr,
    row.explain_detail,
  ]
    .map(toText)
    .join(" ")
    .toLowerCase()
    .includes(keyword);
}

function buildPaymentDisplayRows(rows = []) {
  const displayRows = [];
  const seen = new Set();
  let leafNo = 0;

  const pushGroupRow = (key, level, name, source = {}) => {
    if (seen.has(key)) return;
    seen.add(key);
    displayRows.push({
      ...source,
      __rowKey: key,
      __type: level,
      __name: name,
      __isLeaf: false,
    });
  };

  rows.forEach((row, index) => {
    const planKey = makeGroupKey("plan", row.plan_name);
    const productKey = makeGroupKey("product", row.plan_name, row.product_name);
    const mainActivityKey = makeGroupKey("main", row.plan_name, row.product_name, row.main_activity_name);
    const subActivityKey = makeGroupKey(
      "sub",
      row.plan_name,
      row.product_name,
      row.main_activity_name,
      row.sub_activity_name
    );
    const budgetItemKey = makeGroupKey(
      "budget",
      row.plan_name,
      row.product_name,
      row.main_activity_name,
      row.sub_activity_name,
      row.rtarf_code,
      row.budget_name
    );
    pushGroupRow(planKey, "plan", ["แผนงาน", row.plan_name].filter(Boolean).join(" "), row);
    pushGroupRow(productKey, "product", ["ผลผลิต", row.product_name].filter(Boolean).join(" "), row);
    pushGroupRow(
      mainActivityKey,
      "main_activity",
      ["กิจกรรมหลัก", row.main_activity_name].filter(Boolean).join(" "),
      row
    );
    pushGroupRow(
      subActivityKey,
      "sub_activity",
      ["กิจกรรมรอง", row.sub_activity_name].filter(Boolean).join(" "),
      row
    );
    pushGroupRow(
      budgetItemKey,
      "budget_item",
      ["รายการงบประมาณ บก.ทท.", stripBudgetPrefix(row.budget_name)].filter(Boolean).join(" "),
      row
    );
    leafNo += 1;
    displayRows.push({
      ...row,
      __rowKey: `${row.afdc_code || "afdc"}-${row.head_book_no || "book"}-${row.period_no || "period"}-${
        row.time_no || "time"
      }-${index}`,
      __rowNo: leafNo,
      __type: "sub_item",
      __name: stripBudgetPrefix(row.item_name),
      __isLeaf: true,
    });
  });

  return displayRows;
}

function buildBudgetItemPickerRows(rows = []) {
  const displayRows = [];
  const seen = new Set();
  let leafNo = 0;

  const pushGroupRow = (key, level, name, source = {}) => {
    if (seen.has(key)) return;
    seen.add(key);
    displayRows.push({
      ...source,
      __rowKey: key,
      __type: level,
      __name: name,
      __isLeaf: false,
    });
  };

  rows.forEach((row, index) => {
    const budgetItemKey = makeGroupKey(
      "picker-budget",
      row.plan_code,
      row.product_code,
      row.main_activity_code,
      row.sub_activity_code,
      row.running_no,
      row.budget_name
    );

    pushGroupRow(
      budgetItemKey,
      "budget_item",
      ["รายการงบประมาณ บก.ทท.", stripBudgetPrefix(row.budget_name)].filter(Boolean).join(" "),
      row
    );

    leafNo += 1;
    displayRows.push({
      ...row,
      __rowKey: `picker-${row.alc_items_id || row.afdc_code || index}`,
      __rowNo: leafNo,
      __type: "sub_item",
      __name: stripBudgetPrefix(row.item_name),
      __isLeaf: true,
    });
  });

  return displayRows;
}

export default function BudgetPaymentPage() {
  const [rows, setRows] = useState([]);
  const [orgUnits, setOrgUnits] = useState([]);
  const [loading, setLoading] = useState(false);
  const [orgUnitsLoading, setOrgUnitsLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [levelFilter, setLevelFilter] = useState("budget_item");
  const [budgetItemModalOpen, setBudgetItemModalOpen] = useState(false);
  const [budgetItemRows, setBudgetItemRows] = useState([]);
  const [budgetItemLoading, setBudgetItemLoading] = useState(false);
  const [budgetItemSearchText, setBudgetItemSearchText] = useState("");
  const [paymentDraft, setPaymentDraft] = useState({
    head_book_no: "",
    head_book_date: null,
    period_no: "",
    time_no: "",
    explain_detail: "",
  });
  const [selectedBudgetItemKeys, setSelectedBudgetItemKeys] = useState([]);
  const [paymentAmounts, setPaymentAmounts] = useState({});
  const [budgetItemFilters, setBudgetItemFilters] = useState({
    unit_id: "all",
    operating_unit_id: "all",
    plan_name: "all",
    product_name: "all",
    main_activity_name: "all",
    sub_activity_name: "all",
  });
  const [filters, setFilters] = useState({
    budget_year: DEFAULT_YEAR,
    unit_id: "all",
    operating_unit_id: "all",
    plan_name: "all",
    product_name: "all",
    main_activity_name: "all",
    sub_activity_name: "all",
    period_no: "all",
    time_no: "all",
    head_book_no: "all",
  });

  const fetchRows = async (nextFilters = filters) => {
    try {
      setLoading(true);
      const queryString = buildQueryString({
        budget_year: nextFilters.budget_year,
        head_type: PAYMENT_HEAD_TYPE,
      });
      const res = await fetch(`/api/budget-control-items/flat?${queryString}`);
      const result = await res.json();

      if (!res.ok || result.status !== "success") {
        throw new Error(result.message || "โหลดข้อมูลสั่งจ่ายไม่สำเร็จ");
      }

      setRows(Array.isArray(result.data) ? result.data : []);
    } catch (err) {
      message.error(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลสั่งจ่าย");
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

  const fetchBudgetItems = async () => {
    try {
      setBudgetItemLoading(true);
      const queryString = buildQueryString({
        budget_year: filters.budget_year,
      });
      const res = await fetch(`/api/budget-alc-items/flat?${queryString}`);
      const result = await res.json();

      if (!res.ok || result.status !== "success") {
        throw new Error(result.message || "โหลดรายการงบประมาณไม่สำเร็จ");
      }

      setBudgetItemRows(Array.isArray(result.data) ? result.data : []);
    } catch (err) {
      message.error(err.message || "เกิดข้อผิดพลาดในการโหลดรายการงบประมาณ");
      setBudgetItemRows([]);
    } finally {
      setBudgetItemLoading(false);
    }
  };

  const openBudgetItemModal = () => {
    setBudgetItemModalOpen(true);
    fetchBudgetItems();
  };

  const getBudgetItemKey = (record) => String(record?.alc_items_id || record?.afdc_code || "");

  const updatePaymentAmount = (record, value) => {
    const key = getBudgetItemKey(record);
    setPaymentAmounts((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const handleSavePaymentDraft = () => {
    const selectedCount = selectedBudgetItemKeys.length;
    if (!selectedCount) {
      message.warning("กรุณาเลือกรายการงบประมาณอย่างน้อย 1 รายการ");
      return;
    }

    message.success(`เตรียมบันทึกรายการสั่งจ่าย ${selectedCount.toLocaleString("th-TH")} รายการ (ยังไม่บันทึกจริง)`);
  };

  useEffect(() => {
    fetchOrgUnits();
    fetchRows(filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setFilterValue = (key, value) => {
    setFilters((current) => {
      const next = { ...current, [key]: value };

      if (key === "budget_year") {
        next.plan_name = "all";
        next.product_name = "all";
        next.main_activity_name = "all";
        next.sub_activity_name = "all";
        next.period_no = "all";
        next.time_no = "all";
        next.head_book_no = "all";
        fetchRows(next);
      }

      if (key === "unit_id") next.operating_unit_id = "all";
      if (key === "plan_name") {
        next.product_name = "all";
        next.main_activity_name = "all";
        next.sub_activity_name = "all";
      }
      if (key === "product_name") {
        next.main_activity_name = "all";
        next.sub_activity_name = "all";
      }
      if (key === "main_activity_name") next.sub_activity_name = "all";

      return next;
    });
  };

  const unitItems = useMemo(() => orgUnits.filter((item) => Number(item.level) === 2), [orgUnits]);

  const operatingUnitItems = useMemo(
    () =>
      orgUnits.filter(
        (item) => Number(item.level) === 3 && (filters.unit_id === "all" || item.parent_id === filters.unit_id)
      ),
    [filters.unit_id, orgUnits]
  );

  const selectedUnitNameKeys = useMemo(() => {
    const addKeys = (keys, name) => {
      getUnitNameKeyVariants(name).forEach((key) => keys.add(key));
    };

    if (filters.operating_unit_id !== "all") {
      const selectedOperatingUnit = orgUnits.find((item) => item.id === filters.operating_unit_id);
      const keys = new Set();
      addKeys(keys, selectedOperatingUnit?.name);
      return keys;
    }

    if (filters.unit_id === "all") return null;

    const selectedUnit = orgUnits.find((item) => item.id === filters.unit_id);
    const childUnits = orgUnits.filter((item) => Number(item.level) === 3 && item.parent_id === filters.unit_id);
    const keys = new Set();

    if (childUnits.length > 0) childUnits.forEach((item) => addKeys(keys, item.name));
    else addKeys(keys, selectedUnit?.name);

    keys.delete("");
    return keys;
  }, [filters.operating_unit_id, filters.unit_id, orgUnits]);

  const unitFilteredRows = useMemo(() => {
    if (!selectedUnitNameKeys) return rows;
    return rows.filter((row) =>
      getUnitNameKeyVariants(row.responsible_unit).some((key) => selectedUnitNameKeys.has(key))
    );
  }, [rows, selectedUnitNameKeys]);

  const budgetItemOperatingUnitItems = useMemo(
    () =>
      orgUnits.filter(
        (item) =>
          Number(item.level) === 3 &&
          (budgetItemFilters.unit_id === "all" || item.parent_id === budgetItemFilters.unit_id)
      ),
    [budgetItemFilters.unit_id, orgUnits]
  );

  const budgetItemSelectedUnitNameKeys = useMemo(() => {
    const addKeys = (keys, name) => {
      getUnitNameKeyVariants(name).forEach((key) => keys.add(key));
    };

    if (budgetItemFilters.operating_unit_id !== "all") {
      const selectedOperatingUnit = orgUnits.find((item) => item.id === budgetItemFilters.operating_unit_id);
      const keys = new Set();
      addKeys(keys, selectedOperatingUnit?.name);
      return keys;
    }

    if (budgetItemFilters.unit_id === "all") return null;

    const selectedUnit = orgUnits.find((item) => item.id === budgetItemFilters.unit_id);
    const childUnits = orgUnits.filter(
      (item) => Number(item.level) === 3 && item.parent_id === budgetItemFilters.unit_id
    );
    const keys = new Set();

    if (childUnits.length > 0) childUnits.forEach((item) => addKeys(keys, item.name));
    else addKeys(keys, selectedUnit?.name);

    keys.delete("");
    return keys;
  }, [budgetItemFilters.operating_unit_id, budgetItemFilters.unit_id, orgUnits]);

  const budgetItemUnitFilteredRows = useMemo(() => {
    if (!budgetItemSelectedUnitNameKeys) return budgetItemRows;
    return budgetItemRows.filter((row) =>
      getUnitNameKeyVariants(row.responsible_unit).some((key) => budgetItemSelectedUnitNameKeys.has(key))
    );
  }, [budgetItemRows, budgetItemSelectedUnitNameKeys]);

  const budgetItemOptionSources = useMemo(() => {
    return budgetItemUnitFilteredRows.reduce(
      (acc, row) => {
        acc.plans.add(toText(row.plan_name));
        if (budgetItemFilters.plan_name === "all" || row.plan_name === budgetItemFilters.plan_name) {
          acc.products.add(toText(row.product_name));
        }
        if (
          (budgetItemFilters.plan_name === "all" || row.plan_name === budgetItemFilters.plan_name) &&
          (budgetItemFilters.product_name === "all" || row.product_name === budgetItemFilters.product_name)
        ) {
          acc.mainActivities.add(toText(row.main_activity_name));
        }
        if (
          (budgetItemFilters.plan_name === "all" || row.plan_name === budgetItemFilters.plan_name) &&
          (budgetItemFilters.product_name === "all" || row.product_name === budgetItemFilters.product_name) &&
          (budgetItemFilters.main_activity_name === "all" ||
            row.main_activity_name === budgetItemFilters.main_activity_name)
        ) {
          acc.subActivities.add(toText(row.sub_activity_name));
        }
        return acc;
      },
      {
        plans: new Set(),
        products: new Set(),
        mainActivities: new Set(),
        subActivities: new Set(),
      }
    );
  }, [
    budgetItemFilters.main_activity_name,
    budgetItemFilters.plan_name,
    budgetItemFilters.product_name,
    budgetItemUnitFilteredRows,
  ]);

  const setBudgetItemFilterValue = (key, value) => {
    setBudgetItemFilters((current) => {
      const next = { ...current, [key]: value };

      if (key === "unit_id") next.operating_unit_id = "all";
      if (key === "plan_name") {
        next.product_name = "all";
        next.main_activity_name = "all";
        next.sub_activity_name = "all";
      }
      if (key === "product_name") {
        next.main_activity_name = "all";
        next.sub_activity_name = "all";
      }
      if (key === "main_activity_name") next.sub_activity_name = "all";

      return next;
    });
  };

  const filteredBudgetItemRows = useMemo(() => {
    const keyword = budgetItemSearchText.trim().toLowerCase();

    return budgetItemUnitFilteredRows.filter((row) => {
      if (!hasSearchMatch(row, keyword)) return false;
      if (budgetItemFilters.plan_name !== "all" && row.plan_name !== budgetItemFilters.plan_name) return false;
      if (budgetItemFilters.product_name !== "all" && row.product_name !== budgetItemFilters.product_name) return false;
      if (
        budgetItemFilters.main_activity_name !== "all" &&
        row.main_activity_name !== budgetItemFilters.main_activity_name
      ) {
        return false;
      }
      if (
        budgetItemFilters.sub_activity_name !== "all" &&
        row.sub_activity_name !== budgetItemFilters.sub_activity_name
      ) {
        return false;
      }
      return true;
    });
  }, [budgetItemFilters, budgetItemSearchText, budgetItemUnitFilteredRows]);

  const budgetItemModalRows = useMemo(
    () => buildBudgetItemPickerRows(filteredBudgetItemRows),
    [filteredBudgetItemRows]
  );

  const budgetItemLeafCount = useMemo(
    () => budgetItemModalRows.filter((row) => row.__isLeaf).length,
    [budgetItemModalRows]
  );

  const optionSources = useMemo(() => {
    return unitFilteredRows.reduce(
      (acc, row) => {
        acc.years.add(toText(row.budget_year));
        acc.plans.add(toText(row.plan_name));
        if (filters.plan_name === "all" || row.plan_name === filters.plan_name) {
          acc.products.add(toText(row.product_name));
        }
        if (
          (filters.plan_name === "all" || row.plan_name === filters.plan_name) &&
          (filters.product_name === "all" || row.product_name === filters.product_name)
        ) {
          acc.mainActivities.add(toText(row.main_activity_name));
        }
        if (
          (filters.plan_name === "all" || row.plan_name === filters.plan_name) &&
          (filters.product_name === "all" || row.product_name === filters.product_name) &&
          (filters.main_activity_name === "all" || row.main_activity_name === filters.main_activity_name)
        ) {
          acc.subActivities.add(toText(row.sub_activity_name));
        }
        acc.periods.add(toText(row.period_no));
        acc.times.add(toText(row.time_no));
        acc.headBooks.add(toText(row.head_book_no));
        return acc;
      },
      {
        years: new Set(),
        plans: new Set(),
        products: new Set(),
        mainActivities: new Set(),
        subActivities: new Set(),
        periods: new Set(),
        times: new Set(),
        headBooks: new Set(),
      }
    );
  }, [filters.main_activity_name, filters.plan_name, filters.product_name, unitFilteredRows]);

  const filteredRows = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();

    return unitFilteredRows.filter((row) => {
      if (!hasSearchMatch(row, keyword)) return false;
      if (filters.plan_name !== "all" && row.plan_name !== filters.plan_name) return false;
      if (filters.product_name !== "all" && row.product_name !== filters.product_name) return false;
      if (filters.main_activity_name !== "all" && row.main_activity_name !== filters.main_activity_name) return false;
      if (filters.sub_activity_name !== "all" && row.sub_activity_name !== filters.sub_activity_name) return false;
      if (filters.period_no !== "all" && String(row.period_no) !== filters.period_no) return false;
      if (filters.time_no !== "all" && String(row.time_no) !== filters.time_no) return false;
      if (filters.head_book_no !== "all" && row.head_book_no !== filters.head_book_no) return false;
      return true;
    });
  }, [filters, searchText, unitFilteredRows]);

  const tableRows = useMemo(() => {
    const displayRows = buildPaymentDisplayRows(filteredRows);
    if (levelFilter === "all") return displayRows;

    const selectedIndex = levelOrder.indexOf(levelFilter);
    return displayRows.filter((row) => levelOrder.indexOf(row.__type) >= selectedIndex);
  }, [filteredRows, levelFilter]);

  const totalAmount = useMemo(
    () => filteredRows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0),
    [filteredRows]
  );

  const columns = useMemo(
    () => [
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
        title: "รายการสั่งจ่าย",
        dataIndex: "__name",
        key: "__name",
        width: 430,
        fixed: "left",
        render: (value, record) => (
          <div
            className={`budget-payment-name budget-payment-name-${record.__type}`}
            style={{ paddingLeft: record.__isLeaf ? 20 : 0 }}
          >
            {record.__isLeaf ? (
              <>
                <div className="budget-payment-code-muted">รหัส {formatAfdcCode(record.afdc_code)}</div>
                <div className="budget-payment-code-line">รายการย่อย นทพ. {value || "-"}</div>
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
        width: 110,
        render: (value, record) => (record.__isLeaf ? value || "-" : ""),
      },
      {
        title: "สั่งจ่าย",
        dataIndex: "amount",
        key: "amount",
        width: 100,
        align: "right",
        render: (value, record) => (record.__isLeaf ? formatNumber(value) || "-" : ""),
      },
      {
        title: "หนังสือ / งวด / ครั้ง",
        key: "payment_meta",
        width: 170,
        render: (_, record) =>
          record.__isLeaf ? (
            <span>
              {record.head_book_no || "-"}
              <br />
              {[record.period_no && `งวด ${record.period_no}`, record.time_no && `ครั้ง ${record.time_no}`]
                .filter(Boolean)
                .join(" / ") || "-"}
              {formatDate(record.head_book_date) && (
                <>
                  <br />
                  {formatDate(record.head_book_date)}
                </>
              )}
            </span>
          ) : (
            ""
          ),
      },
      {
        title: "ลักษณะงาน/มิติ / ตำแหน่ง",
        key: "description",
        width: 470,
        render: (_, record) => {
          if (!record.__isLeaf) return "";

          const workDescription = [
            record.work_description || "-",
            record.quantity_text ? `จำนวน ${record.quantity_text}` : "",
          ]
            .filter(Boolean)
            .join(" ");
          const text = [
            workDescription,
            record.addr ? `- ${record.addr}` : "",
            record.explain_detail ? `หมายเหตุ ${record.explain_detail}` : "",
          ].filter(Boolean);

          return (
            <Tooltip title={text.join("\n")}>
              <span
                style={{
                  display: "-webkit-box",
                  WebkitBoxOrient: "vertical",
                  WebkitLineClamp: 4,
                  overflow: "hidden",
                  whiteSpace: "normal",
                  wordBreak: "break-word",
                }}
              >
                {text.map((line, index) => (
                  <span key={`${line}-${index}`} style={{ display: "block" }}>
                    {line}
                  </span>
                ))}
              </span>
            </Tooltip>
          );
        },
      },
    ],
    []
  );

  const budgetItemModalColumns = useMemo(
    () => [
      {
        title: "",
        key: "select",
        width: 48,
        align: "center",
        fixed: "left",
        render: (_, record) => {
          if (!record.__isLeaf) return "";

          const key = getBudgetItemKey(record);
          return (
            <Checkbox
              checked={selectedBudgetItemKeys.includes(key)}
              onChange={(event) => {
                setSelectedBudgetItemKeys((current) =>
                  event.target.checked ? [...new Set([...current, key])] : current.filter((item) => item !== key)
                );
              }}
            />
          );
        },
      },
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
        width: 360,
        fixed: "left",
        render: (value, record) => (
          <div
            className={`budget-payment-name budget-payment-name-${record.__type}`}
            style={{ paddingLeft: hierarchyLevelMeta[record.__type]?.indent || 0 }}
          >
            {record.__isLeaf ? (
              <>
                <div className="budget-payment-code-muted">รหัส {formatAfdcCode(record.afdc_code)}</div>
                <div className="budget-payment-code-line">รายการย่อย นทพ. {value || "-"}</div>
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
        width: 90,
        render: (value, record) => (record.__isLeaf ? value || "-" : ""),
      },
      {
        title: "จัดสรร",
        dataIndex: "allocated_amount",
        key: "allocated_amount",
        width: 110,
        align: "right",
        render: (value, record) => (record.__isLeaf ? formatNumber(value) || "-" : ""),
      },
      {
        title: "สั่งจ่ายแล้ว",
        key: "paid_amount",
        width: 120,
        align: "right",
        render: (_, record) => (record.__isLeaf ? "0" : ""),
      },
      {
        title: "สั่งจ่าย",
        key: "payment_amount",
        width: 130,
        align: "right",
        render: (_, record) =>
          record.__isLeaf ? (
            <InputNumber
              min={0}
              disabled={!selectedBudgetItemKeys.includes(getBudgetItemKey(record))}
              value={paymentAmounts[getBudgetItemKey(record)]}
              onChange={(value) => updatePaymentAmount(record, value)}
              controls={false}
              style={{ width: "100%" }}
              formatter={(value) => {
                if (value === null || value === undefined || value === "") return "";
                return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
              }}
              parser={(value) => String(value || "").replace(/,/g, "")}
            />
          ) : (
            ""
          ),
      },
      {
        title: "ลักษณะงาน/มิติ / ตำแหน่ง",
        key: "description",
        width: 360,
        render: (_, record) => {
          if (!record.__isLeaf) return "";

          const quantityText = [formatNumber(record.quantity), record.unit_count_name].filter(Boolean).join(" ");
          const text = [
            [record.work_description || "-", quantityText ? `จำนวน ${quantityText}` : ""].filter(Boolean).join(" "),
            record.addr ? `- ${record.addr}` : "",
          ].filter(Boolean);

          return (
            <Tooltip title={text.join("\n")}>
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
                {text.map((line, index) => (
                  <span key={`${line}-${index}`} style={{ display: "block" }}>
                    {line}
                  </span>
                ))}
              </span>
            </Tooltip>
          );
        },
      },
    ],
    [paymentAmounts, selectedBudgetItemKeys]
  );

  return (
    <div style={{ padding: 24 }}>
      <Space direction="vertical" size="middle" style={{ width: "100%" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <Space direction="vertical" size={2}>
            <Title level={4} style={{ margin: 0 }}>
              รายการสั่งจ่ายงบประมาณ
            </Title>
          </Space>
          <Space wrap>
            <Button type="primary" icon={<PlusOutlined />} onClick={openBudgetItemModal}>
              เพิ่มรายการสั่งจ่าย
            </Button>
            <Button icon={<ReloadOutlined />} onClick={() => fetchRows(filters)} loading={loading}>
              รีเฟรช
            </Button>
          </Space>
        </div>

        <Space wrap>
          <Select
            showSearch
            value={filters.budget_year}
            onChange={(value) => setFilterValue("budget_year", value)}
            style={{ width: 150 }}
            optionFilterProp="label"
            options={makeAllOptions(optionSources.years, "ทุกปี")}
          />
          <Select
            showSearch
            value={filters.unit_id}
            onChange={(value) => setFilterValue("unit_id", value)}
            style={{ width: 240 }}
            optionFilterProp="label"
            options={makeOrgUnitOptions(unitItems, "ทุกหน่วยงาน")}
            loading={orgUnitsLoading}
          />
          <Select
            showSearch
            value={filters.operating_unit_id}
            onChange={(value) => setFilterValue("operating_unit_id", value)}
            style={{ width: 240 }}
            optionFilterProp="label"
            options={makeOrgUnitOptions(operatingUnitItems, "ทุกหน่วยปฏิบัติ")}
            loading={orgUnitsLoading}
          />
          <Select
            showSearch
            value={filters.period_no}
            onChange={(value) => setFilterValue("period_no", value)}
            style={{ width: 120 }}
            optionFilterProp="label"
            options={makeAllOptions(optionSources.periods, "ทุกงวด")}
          />
          <Select
            showSearch
            value={filters.time_no}
            onChange={(value) => setFilterValue("time_no", value)}
            style={{ width: 120 }}
            optionFilterProp="label"
            options={makeAllOptions(optionSources.times, "ทุกครั้ง")}
          />
          <Select
            showSearch
            value={filters.head_book_no}
            onChange={(value) => setFilterValue("head_book_no", value)}
            style={{ width: 220 }}
            optionFilterProp="label"
            options={makeAllOptions(optionSources.headBooks, "ทุกเลขที่หนังสือ")}
          />
        </Space>

        <Space wrap>
          <Select
            showSearch
            value={filters.plan_name}
            onChange={(value) => setFilterValue("plan_name", value)}
            style={{ width: 300 }}
            optionFilterProp="label"
            options={makeAllOptions(optionSources.plans, "ทุกแผนงาน")}
          />
          <Select
            showSearch
            value={filters.product_name}
            onChange={(value) => setFilterValue("product_name", value)}
            style={{ width: 300 }}
            optionFilterProp="label"
            options={makeAllOptions(optionSources.products, "ทุกผลผลิต")}
          />
          <Select
            showSearch
            value={filters.main_activity_name}
            onChange={(value) => setFilterValue("main_activity_name", value)}
            style={{ width: 300 }}
            optionFilterProp="label"
            options={makeAllOptions(optionSources.mainActivities, "ทุกกิจกรรมหลัก")}
          />
          <Select
            showSearch
            value={filters.sub_activity_name}
            onChange={(value) => setFilterValue("sub_activity_name", value)}
            style={{ width: 300 }}
            optionFilterProp="label"
            options={makeAllOptions(optionSources.subActivities, "ทุกกิจกรรมรอง")}
          />
        </Space>

        <Space wrap style={{ width: "100%", justifyContent: "space-between" }}>
          <Space wrap>
            <Tag color="geekblue">รายการสั่งจ่าย {filteredRows.length.toLocaleString("th-TH")} รายการ</Tag>
            <Tag color="blue">รวมสั่งจ่าย {formatNumber(totalAmount)} บาท</Tag>
          </Space>
          <Space wrap>
            <Select
              showSearch
              value={levelFilter}
              onChange={setLevelFilter}
              style={{ width: 180 }}
              optionFilterProp="label"
              options={levelOptions}
            />
            <Input.Search
              allowClear
              placeholder="ค้นหารหัส รายการ หน่วย หนังสือ หรือที่ตั้ง"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              style={{ width: 360 }}
            />
          </Space>
        </Space>

        {!loading && rows.length === 0 && (
          <Alert type="info" showIcon message="ยังไม่มีข้อมูลรายการสั่งจ่ายสำหรับแสดงผล" />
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
          scroll={{ x: 1344 }}
          rowClassName={(record) => `budget-payment-row budget-payment-row-${record.__type}`}
          pagination={{
            pageSize: 50,
            showSizeChanger: true,
            pageSizeOptions: [25, 50, 100, 200],
            showTotal: (total) => `ทั้งหมด ${total.toLocaleString("th-TH")} แถว`,
          }}
        />

        <Modal
          open={budgetItemModalOpen}
          title="เพิ่มรายการสั่งจ่าย"
          onCancel={() => setBudgetItemModalOpen(false)}
          footer={null}
          width={1280}
          style={{ top: 24 }}
          styles={{
            body: {
              maxHeight: "82vh",
              overflowY: "auto",
            },
          }}
        >
          <Space direction="vertical" size="middle" style={{ width: "100%" }}>
            <div className="budget-payment-draft-header">
              <div>
                <Text strong>เลขที่หนังสือ</Text>
                <Input
                  value={paymentDraft.head_book_no}
                  onChange={(event) =>
                    setPaymentDraft((current) => ({ ...current, head_book_no: event.target.value }))
                  }
                  style={{ width: "100%" }}
                />
              </div>
              <div>
                <Text strong>วันที่</Text>
                <DatePicker
                  value={paymentDraft.head_book_date}
                  onChange={(value) => setPaymentDraft((current) => ({ ...current, head_book_date: value }))}
                  style={{ width: "100%" }}
                  locale={thTH}
                  format={formatThaiDatePickerValue}
                  placeholder="เลือกวันที่"
                />
              </div>
              <div>
                <Text strong>งวดที่</Text>
                <InputNumber
                  min={0}
                  value={paymentDraft.period_no}
                  onChange={(value) => setPaymentDraft((current) => ({ ...current, period_no: value }))}
                  style={{ width: "100%" }}
                  controls={false}
                />
              </div>
              <div>
                <Text strong>ครั้งที่</Text>
                <InputNumber
                  min={0}
                  value={paymentDraft.time_no}
                  onChange={(value) => setPaymentDraft((current) => ({ ...current, time_no: value }))}
                  style={{ width: "100%" }}
                  controls={false}
                />
              </div>
              <div>
                <Text strong>รายละเอียดการสั่งจ่าย</Text>
                <Input
                  value={paymentDraft.explain_detail}
                  onChange={(event) =>
                    setPaymentDraft((current) => ({ ...current, explain_detail: event.target.value }))
                  }
                  style={{ width: "100%" }}
                />
              </div>
              <div className="budget-payment-draft-actions">
                <Button type="primary" onClick={handleSavePaymentDraft}>
                  บันทึก
                </Button>
              </div>
            </div>

            <Space wrap>
              <Select
                showSearch
                value={budgetItemFilters.unit_id}
                onChange={(value) => setBudgetItemFilterValue("unit_id", value)}
                style={{ width: 240 }}
                optionFilterProp="label"
                options={makeOrgUnitOptions(unitItems, "ทุกหน่วยงาน")}
                loading={orgUnitsLoading}
              />
              <Select
                showSearch
                value={budgetItemFilters.operating_unit_id}
                onChange={(value) => setBudgetItemFilterValue("operating_unit_id", value)}
                style={{ width: 240 }}
                optionFilterProp="label"
                options={makeOrgUnitOptions(budgetItemOperatingUnitItems, "ทุกหน่วยปฏิบัติ")}
                loading={orgUnitsLoading}
              />
            </Space>

            <Space wrap>
              <Select
                showSearch
                value={budgetItemFilters.plan_name}
                onChange={(value) => setBudgetItemFilterValue("plan_name", value)}
                style={{ width: 240 }}
                optionFilterProp="label"
                options={makeAllOptions(budgetItemOptionSources.plans, "ทุกแผนงาน")}
              />
              <Select
                showSearch
                value={budgetItemFilters.product_name}
                onChange={(value) => setBudgetItemFilterValue("product_name", value)}
                style={{ width: 240 }}
                optionFilterProp="label"
                options={makeAllOptions(budgetItemOptionSources.products, "ทุกผลผลิต")}
              />
              <Select
                showSearch
                value={budgetItemFilters.main_activity_name}
                onChange={(value) => setBudgetItemFilterValue("main_activity_name", value)}
                style={{ width: 240 }}
                optionFilterProp="label"
                options={makeAllOptions(budgetItemOptionSources.mainActivities, "ทุกกิจกรรมหลัก")}
              />
              <Select
                showSearch
                value={budgetItemFilters.sub_activity_name}
                onChange={(value) => setBudgetItemFilterValue("sub_activity_name", value)}
                style={{ width: 240 }}
                optionFilterProp="label"
                options={makeAllOptions(budgetItemOptionSources.subActivities, "ทุกกิจกรรมรอง")}
              />
            </Space>

            <Space wrap style={{ width: "100%", justifyContent: "space-between" }}>
              <Space wrap>
                <Tooltip title="รีเฟรชรายการงบประมาณ">
                  <Button
                    icon={<ReloadOutlined />}
                    onClick={fetchBudgetItems}
                    loading={budgetItemLoading}
                    style={{ width: 32, padding: 0 }}
                  />
                </Tooltip>
                <Tag color="geekblue">
                  รายการงบประมาณ {budgetItemLeafCount.toLocaleString("th-TH")} รายการ
                </Tag>
              </Space>
              <Input.Search
                allowClear
                placeholder="ค้นหารหัส รายการ หน่วย หรือที่ตั้ง"
                value={budgetItemSearchText}
                onChange={(event) => setBudgetItemSearchText(event.target.value)}
                style={{ width: 360 }}
              />
            </Space>

            <Table
              bordered
              size="small"
              columns={budgetItemModalColumns}
              dataSource={budgetItemModalRows}
              rowKey={(record) => record.__rowKey}
              loading={budgetItemLoading}
              sticky
              tableLayout="fixed"
              scroll={{ x: 1412 }}
              rowClassName={(record) => `budget-payment-row budget-payment-row-${record.__type}`}
              pagination={{
                pageSize: 25,
                showSizeChanger: true,
                pageSizeOptions: [25, 50, 100],
                showTotal: (total) => `ทั้งหมด ${total.toLocaleString("th-TH")} แถว`,
              }}
            />
          </Space>
        </Modal>

        <style>{`
          .budget-payment-name {
            white-space: normal;
            word-break: break-word;
            line-height: 1.45;
          }

          .budget-payment-row-plan td,
          .budget-payment-row-product td,
          .budget-payment-row-main_activity td,
          .budget-payment-row-sub_activity td {
            background: #fafafa;
            font-weight: 700;
          }

          .budget-payment-row-budget_item td {
            background: #fff;
            font-weight: 600;
          }

          .budget-payment-row-sub_item td {
            background: #fff;
            vertical-align: top;
          }

          .budget-payment-code-line {
            color: #1f1f1f;
          }

          .budget-payment-code-muted {
            color: #595959;
            font-size: 12px;
          }

          .budget-payment-draft-header {
            display: grid;
            grid-template-columns: 140px 130px 80px 80px minmax(220px, 1fr) auto;
            gap: 12px;
            align-items: end;
            padding: 12px;
            border: 1px solid #f0f0f0;
            background: #fafafa;
          }

          .budget-payment-draft-header .ant-typography {
            display: block;
            margin-bottom: 4px;
          }

          .budget-payment-draft-actions {
            display: flex;
            align-items: end;
          }

          @media (max-width: 900px) {
            .budget-payment-draft-header {
              grid-template-columns: 1fr 1fr;
            }

            .budget-payment-draft-actions {
              grid-column: 1 / -1;
            }
          }
        `}</style>
      </Space>
    </div>
  );
}

import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Empty,
  Input,
  Row,
  Select,
  Space,
  Spin,
  Tabs,
  Typography,
  message,
} from "antd";

import { ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { yearOptions, orgOptions, monthOptions } from "../config/config";

import BudgetCtrlExportExcel from "../components/BudgetCtrlExportExcel";


const { Title, Text } = Typography;

const API_BASE = `${import.meta.env.VITE_API_URL ?? "http://localhost:3000"}/api`;

const moneyColumns = [
  { key: "pay_calc", title: "เงินจัดสรรที่ได้รับการสั่งจ่าย", subTitle: "(สั่งจ่าย+โอนเพิ่ม-โอนลด)" },
  { key: "send_back", title: "ส่งคืน" },
  { key: "net", title: "เงินจัดสรรสุทธิ" },
  { key: "request", title: "ขอใช้งบประมาณ" },
  { key: "ch", title: "ผูกพัน" },
  { key: "withdraw_net", title: "เบิกสุทธิ" },
  { key: "total_net", title: "เงินจัดสรรคงเหลือ" },
];

const reservedMoneyColumns = [
  { key: "net", title: "เงินจัดสรรสุทธิ" },
  { key: "reserved_pay", title: "กันไว้จ่าย" },
  { key: "withdraw_net", title: "เบิกสุทธิ" },
  { key: "total_net", title: "เงินจัดสรรคงเหลือ" },
];

const itemFilterOptions = [
  { value: "all", label: "รายการทั้งหมด" },
  { value: "additional", label: "รายการเพิ่มเติม" },
];

const levelInfo = {
  plan: { label: "แผนงาน", className: "row-plan", indent: 0 },
  product: { label: "ผลผลิต", className: "row-product", indent: 5 },
  main_activity: { label: "กิจกรรมหลัก", className: "row-main", indent: 10 },
  sub_activity: { label: "กิจกรรมรอง", className: "row-sub", indent: 15},
  budget: { label: "งบรายจ่าย", className: "row-budget", indent: 20 },
  item: { label: " -", className: "row-item", indent: 40 },
};

const normalizeOrgParam = (value) => {
  const v = String(value || "").trim();
  if (!v || v.toUpperCase() === "ALL") return "";
  return v;
};

const getOptionLabel = (options, value, fallback = "") => {
  const v = value === null || value === undefined ? "" : String(value);
  return options.find((item) => String(item.value) === v)?.label || fallback;
};

const formatMoney = (value) => {
  const n = Number(value || 0);
  if (!Number.isFinite(n) || Math.abs(n) < 0.000001) return "-";
  return n.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const formatMoneyWithZero = (value) => {
  const n = Number(value || 0);
  if (!Number.isFinite(n) || Math.abs(n) < 0.000001) return "0.00";
  return n.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const cleanNumber = (value) => {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.abs(n) < 0.000001 ? 0 : n;
};

const normalizeCode = (code) => String(code || "").replace(/\D/g, "");

const isAdditionalCode99 = (code) => {
  const raw = normalizeCode(code);
  // ตำแหน่ง 11-12 แบบนับจาก 1 = slice(10, 12) ใน JavaScript
  return raw.length >= 12 && raw.slice(10, 12) === "99";
};

const formatBudgetCode = (code) => {
  const raw = normalizeCode(code);

  // 69010401019950009004813 -> 69-01-04-01-01-99-5000-90048-13
  if (raw.length === 23) {
    return [
      raw.slice(0, 2),
      raw.slice(2, 4),
      raw.slice(4, 6),
      raw.slice(6, 8),
      raw.slice(8, 10),
      raw.slice(10, 12),
      raw.slice(12, 16),
      raw.slice(16, 21),
      raw.slice(21, 23),
    ].join("-");
  }

  return String(code || "");
};

const getMoney = (source, field) => {
  if (!source) return 0;
  if (source.summary && source.summary[field] !== undefined) {
    return cleanNumber(source.summary[field]);
  }
  if (source[field] !== undefined) return cleanNumber(source[field]);
  return 0;
};

const getMoneySet = (source) => {
  const pay = getMoney(source, "pay");
  const transIn = getMoney(source, "trans_in");
  const transOut = getMoney(source, "trans_out");

  return {
    pay,
    trans_in: transIn,
    trans_out: transOut,
    pay_calc: cleanNumber(pay + transIn - transOut),
    send_back: getMoney(source, "send_back"),
    net: getMoney(source, "net"),
    request: getMoney(source, "request"),
    ch: getMoney(source, "ch"),
    withdraw_net: getMoney(source, "withdraw_net"),
    total_net: getMoney(source, "total_net"),
  };
};

const normalizeApiPayload = (json) => {
  if (json?.data && !Array.isArray(json.data) && Array.isArray(json.data.data)) {
    return json.data;
  }
  return json;
};

const extractRows = (payload) => {
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.rows)) return payload.rows;
  if (Array.isArray(payload?.result)) return payload.result;
  if (Array.isArray(payload?.plans)) return payload.plans;
  return [];
};

const createRow = ({ key, level, code = "", name = "", source, itemSeq = "" }) => {
  const info = levelInfo[level] || levelInfo.item;
  const codeDisplay = level === "item" ? formatBudgetCode(code) : String(code || "");
  const isCode99 = level === "item" && isAdditionalCode99(code);

  return {
    key,
    level,
    className: info.className,
    label: info.label,
    indent: info.indent,
    code,
    codeDisplay,
    name: String(name || ""),
    itemSeq,
    isCode99,
    searchText: `${code} ${codeDisplay} ${name} ${info.label}`.toLowerCase(),
    ...getMoneySet(source),
  };
};

const flattenBudgetRows = (plans = []) => {
  const rows = [];
  let itemSeq = 0;

  if (!Array.isArray(plans)) return rows;

  plans.forEach((plan, planIndex) => {
    const planKey = `plan-${planIndex}-${plan.plan_no || ""}`;
    rows.push(
      createRow({
        key: planKey,
        level: "plan",
        code: plan.plan_no,
        name: plan.plan_name,
        source: plan,
      })
    );

    (plan.products || []).forEach((product, productIndex) => {
      const productKey = `${planKey}-product-${productIndex}-${product.product_no || ""}`;
      rows.push(
        createRow({
          key: productKey,
          level: "product",
          code: product.product_no,
          name: product.product_name,
          source: product,
        })
      );

      (product.main_activities || []).forEach((mainAct, mainIndex) => {
        const mainKey = `${productKey}-main-${mainIndex}-${mainAct.main_activity_no || ""}`;
        rows.push(
          createRow({
            key: mainKey,
            level: "main_activity",
            code: mainAct.main_activity_no,
            name: mainAct.main_activity_name,
            source: mainAct,
          })
        );

        (mainAct.sub_activities || []).forEach((subAct, subIndex) => {
          const subKey = `${mainKey}-sub-${subIndex}-${subAct.sub_activity_no || ""}`;
          rows.push(
            createRow({
              key: subKey,
              level: "sub_activity",
              code: subAct.sub_activity_no,
              name: subAct.sub_activity_name,
              source: subAct,
            })
          );

          (subAct.budgets || []).forEach((budget, budgetIndex) => {
            const budgetKey = `${subKey}-budget-${budgetIndex}-${budget.main_name || ""}`;
            rows.push(
              createRow({
                key: budgetKey,
                level: "budget",
                name: budget.main_name,
                source: budget,
              })
            );

            (budget.items || []).forEach((item, itemIndex) => {
              itemSeq += 1;
              rows.push(
                createRow({
                  key: `${budgetKey}-item-${itemIndex}-${item.running_no || ""}-${item.name || ""}`,
                  level: "item",
                  code: item.running_no,
                  name: item.name,
                  source: item,
                  itemSeq,
                })
              );
            });
          });
        });
      });
    });
  });

  return rows;
};

const sumMoneyFromRows = (rows) => {
  return rows.reduce(
    (acc, row) => {
      moneyColumns.forEach((col) => {
        acc[col.key] = cleanNumber(acc[col.key] + cleanNumber(row[col.key]));
      });
      return acc;
    },
    moneyColumns.reduce((acc, col) => ({ ...acc, [col.key]: 0 }), {})
  );
};

const getReservedMoneyValue = (row, key) => {
  if (!row) return 0;
  if (key === "reserved_pay") {
    return cleanNumber(cleanNumber(row.request) + cleanNumber(row.ch));
  }
  return cleanNumber(row[key]);
};

const sumReservedMoneyFromRows = (rows) => {
  return rows.reduce(
    (acc, row) => {
      reservedMoneyColumns.forEach((col) => {
        acc[col.key] = cleanNumber(acc[col.key] + getReservedMoneyValue(row, col.key));
      });
      return acc;
    },
    reservedMoneyColumns.reduce((acc, col) => ({ ...acc, [col.key]: 0 }), {})
  );
};

const filterRowsKeepStructure = (rows = [], { keyword = "", mode = "all" } = {}) => {
  const q = String(keyword || "").trim().toLowerCase();

  // ไม่ได้กรองอะไรเลย ให้แสดงทั้งหมดเร็วที่สุด
  if (mode === "all" && !q) return rows;

  const result = [];
  const addedKeys = new Set();
  const stack = [];

  const depthMap = {
    plan: 0,
    product: 1,
    main_activity: 2,
    sub_activity: 3,
    budget: 4,
  };

  const addRow = (row) => {
    if (!row || addedKeys.has(row.key)) return;
    result.push(row);
    addedKeys.add(row.key);
  };

  rows.forEach((row) => {
    if (row.level !== "item") {
      const depth = depthMap[row.level];

      if (depth !== undefined) {
        stack[depth] = row;
        stack.length = depth + 1;
      }

      return;
    }

    const matchMode = mode === "additional" ? row.isCode99 : true;
    const matchKeyword = q ? row.searchText.includes(q) : true;

    if (!matchMode || !matchKeyword) return;

    // เพิ่มโครงสร้างพ่อแม่ก่อน
    stack.forEach(addRow);

    // แล้วค่อยเพิ่มรายการลูก
    addRow(row);
  });

  return result;
};

const getCurrentMonthValue = () => {
  const currentMonth = String(new Date().getMonth() + 1).padStart(2, "0");

  const found = monthOptions.find((item) => {
    const value = String(item.value || "").padStart(2, "0");
    return value === currentMonth;
  });

  return found ? String(found.value) : currentMonth;
};


export default function BudgetCtrlDetailPage() {
  const { year: routeYear, orgId: routeOrgId } = useParams();

  const routeOrgRaw = String(routeOrgId || "").trim();
  const routeOrg = normalizeOrgParam(routeOrgRaw);
  const isOrgLockedByUrl = Boolean(routeOrgRaw && routeOrgRaw.toUpperCase() !== "ALL" && routeOrg);

  const [budgetYear, setBudgetYear] = useState(String(routeYear || "2569"));
  const [orgId, setOrgId] = useState(routeOrg);

  //const [toMonth, setToMonth] = useState("");
  const [toMonth, setToMonth] = useState(() => getCurrentMonthValue());

  const [rawData, setRawData] = useState(null);
  const [flatRows, setFlatRows] = useState([]);
  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [showGroupMoney, setShowGroupMoney] = useState(false);
  const [hideSequencedRows, setHideSequencedRows] = useState(false);

  //const [showOnlyCode99, setShowOnlyCode99] = useState(false);
  const [itemFilterMode, setItemFilterMode] = useState("all");

  const [showTotalRow, setShowTotalRow] = useState(true);

  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState("");
  const [loadedMs, setLoadedMs] = useState(null);

  const availableOrgOptions = useMemo(() => {
    if (!isOrgLockedByUrl) return orgOptions;

    const found = orgOptions.find((item) => String(item.value) === routeOrg);
    return [found || { value: routeOrg, label: routeOrg }];
  }, [isOrgLockedByUrl, routeOrg]);

  const fetchData = async (filters = {}) => {
    const start = performance.now();

    try {
      setLoading(true);
      setErrorText("");
      setKeyword("");
      setKeywordInput("");

      const year = String(filters.year ?? budgetYear ?? "").trim();
      const org = isOrgLockedByUrl ? routeOrg : normalizeOrgParam(filters.org ?? orgId);
      const month = String(filters.month ?? toMonth ?? "").trim();

      if (!year) throw new Error("กรุณาเลือกปีงบประมาณ");

      const params = new URLSearchParams();
      if (org) params.set("org_id", org);
      if (month) params.set("to_month", month);

      const queryString = params.toString();
      const url = `${API_BASE}/budget-ctrl_card_result/detail/${year}${queryString ? `?${queryString}` : ""}`;

      const res = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json" },
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`โหลดข้อมูลไม่สำเร็จ: HTTP ${res.status} ${text || ""}`);
      }

      const json = await res.json();
      const payload = normalizeApiPayload(json);

      if (payload?.success === false) {
        throw new Error(payload.message || "API ตอบกลับ success=false");
      }

      const rowsFromApi = extractRows(payload);
      const rows = flattenBudgetRows(rowsFromApi);

      setRawData(payload);
      setFlatRows(rows);
      setLoadedMs(Math.round(performance.now() - start));

      if (rows.length === 0) message.warning("API ตอบกลับสำเร็จ แต่ไม่พบข้อมูลใน data");
    } catch (err) {
      console.error("[BudgetCtrlDetail]", err);
      setRawData(null);
      setFlatRows([]);
      setLoadedMs(null);
      setErrorText(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล");
      message.error(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const yearFromUrl = String(routeYear || "2569").trim();
    const orgFromUrl = normalizeOrgParam(routeOrgId);

    setBudgetYear(yearFromUrl);
    setOrgId(orgFromUrl);
    fetchData({ year: yearFromUrl, org: orgFromUrl, month: toMonth });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeYear, routeOrgId]);


  const visibleRows = useMemo(() => {
  return filterRowsKeepStructure(flatRows, {
    keyword,
    mode: itemFilterMode,
  });
}, [flatRows, keyword, itemFilterMode]);



  const visibleTableRows = useMemo(
    () => (hideSequencedRows ? visibleRows.filter((row) => row.level !== "item") : visibleRows),
    [visibleRows, hideSequencedRows]
  );

  const visibleItemRows = useMemo(
    () => visibleRows.filter((row) => row.level === "item"),
    [visibleRows]
  );

  const itemCount = useMemo(
    () => flatRows.filter((row) => row.level === "item").length,
    [flatRows]
  );

  const code99Count = useMemo(
    () => flatRows.filter((row) => row.level === "item" && row.isCode99).length,
    [flatRows]
  );

  const totalMoney = useMemo(() => sumMoneyFromRows(visibleItemRows), [visibleItemRows]);

  const reservedTotalMoney = useMemo(
    () => sumReservedMoneyFromRows(visibleItemRows),
    [visibleItemRows]
  );

  const displayYear = rawData?.budget_year || budgetYear;
  const displayOrgId = rawData?.org_id ?? orgId;
  const displayMonth = rawData?.to_month ?? toMonth;
  const displayOrgName = getOptionLabel(orgOptions, displayOrgId, displayOrgId ? displayOrgId : " - ");
  const displayMonthName = getOptionLabel(monthOptions, displayMonth, displayMonth ? displayMonth : " - ");

  const renderMoneyCell = (row, col) => {
    if (row.level !== "item" && !showGroupMoney) return "";

    const value = cleanNumber(row[col.key]);
    const title =
      col.key === "pay_calc"
        ? `สั่งจ่าย ${formatMoneyWithZero(row.pay)} + โอนเพิ่ม ${formatMoneyWithZero(row.trans_in)} - โอนลด ${formatMoneyWithZero(row.trans_out)}`
        : "";

    return (
      <span className={value < 0 ? "money-negative" : ""} title={title}>
        {formatMoney(value)}
      </span>
    );
  };

  const renderReservedMoneyCell = (row, col) => {
    if (row.level !== "item" && !showGroupMoney) return "";

    const value = getReservedMoneyValue(row, col.key);
    const title =
      col.key === "reserved_pay"
        ? `ขอใช้ ${formatMoneyWithZero(row.request)} + ผูกพัน ${formatMoneyWithZero(row.ch)}`
        : "";

    return (
      <span className={value < 0 ? "money-negative" : ""} title={title}>
        {formatMoney(value)}
      </span>
    );
  };

  const renderNameCell = (row) => {
    const info = levelInfo[row.level] || levelInfo.item;

    if (row.level === "item") {
      return (
        <div className="item-cell" style={{ paddingLeft: info.indent }}>
          <div
            className="item-code-line"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 2,
              whiteSpace: "nowrap",
            }}
          >
            <span
              className="level-label"
              style={{
                display: "inline-block",
                width: 40,
                minWidth: 40,
                fontWeight: 700,
              }}
            >
              {row.label}
            </span>

            <span className="item-code" style={{ fontWeight: 700 }}>
              {row.codeDisplay}
            </span>
          </div>

          <div
            className="item-name"
            title={row.name}
            style={{
              paddingLeft: 42,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {row.name}
          </div>
        </div>
      );
    }

    return (
      <div
        className="group-cell"
        style={{
          paddingLeft: info.indent,
          display: "flex",
          alignItems: "center",
          gap: 1,
          whiteSpace: "nowrap",
        }}
        title={row.name}
      >
        <span
          className="level-label"
          style={{
            display: "inline-block",
            width: 72,
            minWidth: 72,
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          {row.label}
        </span>

        {row.codeDisplay ? (
          <span className="group-code" style={{ fontWeight: 700, flexShrink: 0 }}>
            {row.codeDisplay}
          </span>
        ) : null}

        <span
          className="group-name"
          style={{
            fontWeight: 700,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {row.name}
        </span>
      </div>
      
    );

  };


 

  const renderStatusTab = () => (
    <>
      <Row gutter={[10, 10]} align="middle" justify="space-between" style={{ marginBottom: 10 }}>
        <Col xs={24} lg={8}>
          <Input.Search
            allowClear
            prefix={<SearchOutlined />}
            placeholder="ค้นหารหัส / รายการ"
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            onSearch={(value) => setKeyword(value)}
            enterButton="ค้นหา"
          />
        </Col>

        <Col xs={24} lg={16}>
          <Space wrap style={{ width: "100%", justifyContent: "flex-end" }}>
            <Space size={6}>
              <Select
                style={{ width: 150 }}
                value={itemFilterMode}
                onChange={setItemFilterMode}
                options={itemFilterOptions}
              />
            </Space>

            <Checkbox checked={showGroupMoney} onChange={(e) => setShowGroupMoney(e.target.checked)}>
              แสดงข้อมูลทั้งหมด
            </Checkbox>

            <Checkbox checked={hideSequencedRows} onChange={(e) => setHideSequencedRows(e.target.checked)}>
              แสดงข้อมูลตามโครงสร้าง
            </Checkbox>

            

            <BudgetCtrlExportExcel
              rows={visibleRows}
              moneyColumns={moneyColumns}
              totalMoney={totalMoney}
              showTotalRow={showTotalRow}
              showGroupMoney={showGroupMoney}
              rawData={rawData}
              budgetYear={budgetYear}
              orgId={orgId}
              toMonth={toMonth}
              displayOrgName={displayOrgName}
              displayMonthName={displayMonthName}
              disabled={loading}
            />

            <Button icon={<ReloadOutlined />} onClick={fetchData} loading={loading}>
              รีเฟรช
            </Button>
          </Space>
        </Col>
      </Row>

      <Spin spinning={loading}>
        {visibleRows.length === 0 ? (
          <Empty
            description={
              itemFilterMode === "additional"
                ? "ไม่พบรายการเพิ่มเติมที่มีรหัสตำแหน่ง 11-12 เป็น 99"
                : "ไม่พบข้อมูล"
            }
          />
        ) : (
          <div className="budget-table-wrap">
            <table className="budget-table">
              <thead>
                <tr>
                  {!hideSequencedRows && <th className="seq-col">ลำดับ</th>}
                  <th className="name-col" style={{ width: 300, minWidth: 300 }}>
                    รายการ
                  </th>
                  {moneyColumns.map((col) => (
                    <th key={col.key} className="money-col">
                      <div>{col.title}</div>
                      {col.subTitle ? <small>{col.subTitle}</small> : null}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {visibleTableRows.map((row) => (
                  <tr key={row.key} className={row.className}>
                    {!hideSequencedRows && <td className="seq-col">{row.level === "item" ? row.itemSeq : ""}</td>}
                    <td className="name-col" style={{ width: 300, minWidth: 300 }}>
                      {renderNameCell(row)}
                    </td>
                    {moneyColumns.map((col) => (
                      <td key={col.key} className="money-col">
                        {renderMoneyCell(row, col)}
                      </td>
                    ))}
                  </tr>
                ))}

                {showTotalRow && (
                  <tr className="row-total">
                    {!hideSequencedRows && <td className="seq-col"></td>}
                    <td className="name-col">รวม</td>
                    {moneyColumns.map((col) => (
                      <td key={col.key} className="money-col">
                        <span className={cleanNumber(totalMoney[col.key]) < 0 ? "money-negative" : ""}>
                          {formatMoneyWithZero(totalMoney[col.key])}
                        </span>
                      </td>
                    ))}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Spin>
    </>
  );

  const renderReservedMoneyTab = () => (
    <>
      <Row gutter={[10, 10]} align="middle" justify="space-between" style={{ marginBottom: 10 }}>
        <Col xs={24} lg={8}>
          <Input.Search
            allowClear
            prefix={<SearchOutlined />}
            placeholder="ค้นหารหัส / รายการ"
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            onSearch={(value) => setKeyword(value)}
            enterButton="ค้นหา"
          />
        </Col>

        <Col xs={24} lg={16}>
          <Space wrap style={{ width: "100%", justifyContent: "flex-end" }}>
            <Select
              style={{ width: 150 }}
              value={itemFilterMode}
              onChange={setItemFilterMode}
              options={itemFilterOptions}
            />

            <Checkbox checked={showGroupMoney} onChange={(e) => setShowGroupMoney(e.target.checked)}>
              แสดงข้อมูลทั้งหมด
            </Checkbox>

            <Checkbox checked={hideSequencedRows} onChange={(e) => setHideSequencedRows(e.target.checked)}>
              แสดงข้อมูลตามโครงสร้าง
            </Checkbox>

            <BudgetCtrlExportExcel
                rows={visibleTableRows}
                moneyColumns={reservedMoneyColumns}
                totalMoney={reservedTotalMoney}
                showTotalRow={showTotalRow}
                showGroupMoney={showGroupMoney}
                rawData={rawData}
                budgetYear={budgetYear}
                orgId={orgId}
                toMonth={toMonth}
                displayOrgName={displayOrgName}
                displayMonthName={displayMonthName}
                hideSequencedRows={hideSequencedRows}
                reportTitle="งป.07"
                disabled={loading}
              />

            <Button icon={<ReloadOutlined />} onClick={fetchData} loading={loading}>
              รีเฟรช
            </Button>
          </Space>
        </Col>
      </Row>

      <Spin spinning={loading}>
        {visibleRows.length === 0 ? (
          <Empty
            description={
              itemFilterMode === "additional"
                ? "ไม่พบรายการเพิ่มเติมที่มีรหัสตำแหน่ง 11-12 เป็น 99"
                : "ไม่พบข้อมูล"
            }
          />
        ) : (
          <div className="budget-table-wrap">
            <table className="budget-table reserved-money-table">
              <thead>
                <tr>
                  {!hideSequencedRows && <th className="seq-col">ลำดับ</th>}
                  <th className="reserved-name-col">รายการ</th>
                  {reservedMoneyColumns.map((col) => (
                    <th key={col.key} className="reserved-money-col">
                      {col.title}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {visibleTableRows.map((row) => (
                  <tr key={row.key} className={row.className}>
                    {!hideSequencedRows && <td className="seq-col">{row.level === "item" ? row.itemSeq : ""}</td>}
                    <td className="reserved-name-col">{renderNameCell(row)}</td>
                    {reservedMoneyColumns.map((col) => (
                      <td key={col.key} className="reserved-money-col">
                        {renderReservedMoneyCell(row, col)}
                      </td>
                    ))}
                  </tr>
                ))}

                {showTotalRow && (
                  <tr className="row-total">
                    {!hideSequencedRows && <td className="seq-col"></td>}
                    <td className="reserved-name-col">รวม</td>
                    {reservedMoneyColumns.map((col) => (
                      <td key={col.key} className="reserved-money-col">
                        <span className={cleanNumber(reservedTotalMoney[col.key]) < 0 ? "money-negative" : ""}>
                          {formatMoneyWithZero(reservedTotalMoney[col.key])}
                        </span>
                      </td>
                    ))}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Spin>
    </>
  );

  const renderTransferPeriodTab = () => (
    <div className="tab-empty-box">
      <Empty description="ยังไม่มีข้อมูลการโอนเงินประจำงวด" />
    </div>
  );

  return (
    <div className="budget-detail-page">
      <Space direction="vertical" size={12} style={{ width: "100%" }}>
        <Card className="filter-card">
          <Row gutter={[10, 10]} align="bottom">
            <Col xs={24} lg={10} md={10}>
              <Title level={4} style={{ margin: 0 }}>
                สถานภาพการใช้จ่ายงบประมาณประจำปี
              </Title>
              <Text type="secondary">
                ปีงบประมาณ {displayYear} / เดือน  {displayMonthName}
              </Text>
            </Col>

            <Col xs={24} sm={8} md={3}>
              <Text strong>ปีงบประมาณ</Text>
              <Select
                style={{ width: "100%", marginTop: 4 }}
                value={budgetYear}
                onChange={setBudgetYear}
                options={yearOptions}
              />
            </Col>

            <Col xs={24} sm={8} md={3}>
              <Text strong>หน่วย</Text>
              <Select
                showSearch
                disabled={isOrgLockedByUrl}
                style={{ width: "100%", marginTop: 4 }}
                value={orgId}
                onChange={(value) => setOrgId(value || "")}
                optionFilterProp="label"
                options={availableOrgOptions}
              />
            </Col>

            <Col xs={24} sm={8} md={3}>
              <Text strong>เดือน</Text>
              <Select
                  style={{ width: "100%", marginTop: 4 }}
                  value={toMonth}
                  onChange={(value) => setToMonth(value || "")}
                  options={monthOptions}
                />
            </Col>

            <Col xs={24} md={2}>
              <Button type="primary" icon={<SearchOutlined />} onClick={() => fetchData()} loading={loading} block>
                ค้นหา
              </Button>
            </Col>
          </Row>
        </Card>

        {errorText && <Alert type="error" showIcon message="ไม่สามารถโหลดข้อมูลได้" description={errorText} />}

        <Card className="table-card">
          <Tabs
            defaultActiveKey="status"
            items={[
              {
                key: "status",
                label: "งป.06",
                children: renderStatusTab(),
              },
              {
                key: "reserved",
                label: "งป.07",
                children: renderReservedMoneyTab(),
              }
              /*,
              {
                key: "transfer",
                label: "การโอนเงินประจำงวด",
                children: renderTransferPeriodTab(),
              },*/
            ]}
          />
        </Card>
      </Space>

      <style>{`
        .budget-detail-page {
          min-height: 100vh;
          padding: 14px;
          background: #f5f7fb;
        }

        .filter-card,
        .table-card {
          border-radius: 16px;
          box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
        }

        .budget-table-wrap {
          width: 100%;
        }

        .table-card .ant-tabs-nav {
          margin-bottom: 12px;
        }

        .tab-empty-box {
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 240px;
          border: 1px dashed #cbd5e1;
          border-radius: 14px;
          background: #f8fafc;
        }

        .budget-table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
          font-size: 12px;
          background: #ffffff;
        }

        .budget-table th {
          position: sticky;
          top: 0;
          z-index: 1;
          color: #282727;
          background: #aed0f7e5;
          border: 1px solid #d9e2ec;
          padding: 7px 6px;
          text-align: center;
          font-weight: 700;
        }

        .budget-table th small {
          display: block;
          font-weight: 400;
          font-size: 10px;
          opacity: 0.9;
          line-height: 1.2;
        }

        .budget-table td {
          border: 1px solid #d9e2ec;
          padding: 5px 6px;
          vertical-align: top;
        }

        .seq-col {
          width: 48px;
          text-align: center;
          white-space: nowrap;
        }

        .name-col {
          width: 30%;
        }

        .money-col {
          width: 8.6%;
          text-align: right;
          white-space: normal;
          word-break: break-word;
        }

        .reserved-name-col {
          width: 50%;
        }

        .reserved-money-col {
          width: 12%;
          text-align: right;
          white-space: normal;
          word-break: break-word;
        }

        .row-plan td {
          background: #eaf2ff;
          font-weight: 600;
        }

        .row-product td {
          background: #e8fbff;
          font-weight: 600;
        }

        .row-main td {
          background: #f7edff;
          font-weight: 600;
        }

        .row-sub td {
          background: #f8fafc;
          font-weight: 600;
        }

        .row-budget td {
          background: #ffffff;
          font-weight: 600;
        }

        .row-item td {
          background: #ffffff;
        }

        .row-total td {
          background: #4b82f9;
          color: #ffffff;
          font-weight: 800;
        }

        .level-label {
          display: inline-block;
          min-width: 78px;
          margin-right: 4px;
          color: #475569;
          font-weight: 700;
        }

        .group-code {
          display: inline-block;
          margin-right: 4px;
          color: #1f2937;
          font-family: Consolas, Monaco, monospace;
        }

        .group-name {
          color: #111827;
        }

        .item-cell {
          min-width: 0;
        }

        .item-code-line {
          display: flex;
          align-items: center;
          min-width: 0;
          gap: 4px;
        }

        .item-code {
          color: #0f172a;
          font-family: Consolas, Monaco, monospace;
          font-weight: 700;
          white-space: nowrap;
        }

        .item-name {
          display: block;
          max-width: 100%;
          padding-left: 10px;
          color: #334155;
          font-weight: 400;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .money-negative {
          color: #cf1322;
          font-weight: 700;
        }

        @media (max-width: 1200px) {
          .budget-table {
            font-size: 11px;
          }

          .money-col {
            font-size: 11px;
          }

          .name-col {
            width: 38%;
          }
        }
      `}</style>
    </div>
  );
}

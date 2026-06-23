import React, { useEffect, useMemo, useState } from "react";
import {
  Card,
  Table,
  Select,
  Input,
  Button,
  Space,
  Typography,
  Row,
  Col,
  message,
  Checkbox,
} from "antd";
import {
  SearchOutlined,
  ReloadOutlined,
  PlusOutlined,
  MinusOutlined,
} from "@ant-design/icons";

const { Title, Text } = Typography;

const API_BASE =
  `${import.meta.env.VITE_API_URL || "http://localhost:3000"}/api`;

const money = (value) => {
  const n = Number(value || 0);
  return n.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const toNumber = (value) => {
  const n = Number(value || 0);
  return Number.isFinite(n) ? n : 0;
};

const uniqOptions = (rows, getter) => {
  const map = new Map();

  rows.forEach((row) => {
    const item = getter(row);
    if (!item?.code && !item?.name) return;

    const key = `${item.code || ""}|${item.name || ""}`;

    if (!map.has(key)) {
      map.set(key, {
        value: key,
        label: `${item.code || "-"} : ${item.name || "-"}`,
      });
    }
  });

  return Array.from(map.values());
};

const sumMoneyFields = (target, source) => {
  target.amount += toNumber(source.amount);
  target.pay += toNumber(source.pay);
  target.expense += toNumber(source.expense);
  target.net_balance += toNumber(source.net_balance);
};

const makeEmptyNode = ({ key, type, code, name }) => ({
  key,
  type,
  code,
  name,
  amount: 0,
  pay: 0,
  expense: 0,
  net_balance: 0,
  children: [],
});

const buildTreeData = (rows) => {
  const planMap = new Map();

  rows.forEach((row, index) => {
    const planCode = row.plan?.code || "NO_PLAN";
    const planName = row.plan?.name || "ไม่ระบุแผนงาน";

    const productCode = row.product?.code || "NO_PRODUCT";
    const productName = row.product?.name || "ไม่ระบุผลผลิต/โครงการ";

    const activityCode = row.activity?.code || "NO_ACTIVITY";
    const activityName = row.activity?.name || "ไม่ระบุกิจกรรมหลัก";

    const itemCode = row.budget_item?.code || "";
    const itemName = row.budget_item?.name || "ไม่ระบุรายการ";

    const planKey = `plan-${planCode}`;
    const productKey = `${planKey}-product-${productCode}`;
    const activityKey = `${productKey}-activity-${activityCode}`;
    const itemKey = `${activityKey}-item-${itemCode || index}`;

    let planNode = planMap.get(planKey);
    if (!planNode) {
      planNode = makeEmptyNode({
        key: planKey,
        type: "plan",
        code: planCode,
        name: planName,
      });

      planNode._productMap = new Map();
      planMap.set(planKey, planNode);
    }

    let productNode = planNode._productMap.get(productKey);
    if (!productNode) {
      productNode = makeEmptyNode({
        key: productKey,
        type: "product",
        code: productCode,
        name: productName,
      });

      productNode._activityMap = new Map();
      planNode._productMap.set(productKey, productNode);
      planNode.children.push(productNode);
    }

    let activityNode = productNode._activityMap.get(activityKey);
    if (!activityNode) {
      activityNode = makeEmptyNode({
        key: activityKey,
        type: "activity",
        code: activityCode,
        name: activityName,
      });

      productNode._activityMap.set(activityKey, activityNode);
      productNode.children.push(activityNode);
    }

    const itemNode = {
      key: itemKey,
      type: "item",
      seq: row.seq,
      code: itemCode,
      name: itemName,
      amount: toNumber(row.amount),
      pay: toNumber(row.pay),
      expense: toNumber(row.expense),
      net_balance: toNumber(row.net_balance),
      raw: row,
    };

    activityNode.children.push(itemNode);

    sumMoneyFields(planNode, row);
    sumMoneyFields(productNode, row);
    sumMoneyFields(activityNode, row);
  });

  const clearInternalMaps = (nodes) => {
    nodes.forEach((node) => {
      delete node._productMap;
      delete node._activityMap;

      if (Array.isArray(node.children) && node.children.length > 0) {
        clearInternalMaps(node.children);
      }

      if (Array.isArray(node.children) && node.children.length === 0) {
        delete node.children;
      }
    });
  };

  const tree = Array.from(planMap.values());
  clearInternalMaps(tree);

  return tree;
};

const collectExpandableKeys = (nodes) => {
  const keys = [];

  const walk = (items) => {
    items.forEach((item) => {
      if (Array.isArray(item.children) && item.children.length > 0) {
        keys.push(item.key);
        walk(item.children);
      }
    });
  };

  walk(nodes);

  return keys;
};

const getLevelLabel = (type) => {
  if (type === "plan") return "";
  if (type === "product") return "";
  if (type === "activity") return "";
  return "รายการ";
};

const getLevelIndent = (type) => {
  if (type === "plan") return 0;
  if (type === "product") return 36;
  if (type === "activity") return 72;
  return 108;
};

export default function BudgetGfmisPage() {
  const [budgetYear, setBudgetYear] = useState("2569");
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState([]);

  const [searchText, setSearchText] = useState("");
  const [planFilter, setPlanFilter] = useState("all");
  const [productFilter, setProductFilter] = useState("all");
  const [activityFilter, setActivityFilter] = useState("all");

  const [expandedRowKeys, setExpandedRowKeys] = useState([]);
  const [expandAll, setExpandAll] = useState(true);

  const fetchData = async () => {
    try {
      setLoading(true);

      const url = `${API_BASE}/budget-gfmis?year=${budgetYear}`;
      const res = await fetch(url);

      if (!res.ok) {
        throw new Error(`API Error ${res.status}`);
      }

      const json = await res.json();

      if (!json.success) {
        throw new Error("API success เป็น false");
      }

      const data = Array.isArray(json.data) ? json.data : [];

      setRows(
        data.map((item, index) => ({
          ...item,
          key:
            item.seq ||
            `${item.plan?.code || ""}-${item.product?.code || ""}-${
              item.activity?.code || ""
            }-${item.budget_item?.code || ""}-${index}`,
        }))
      );
    } catch (err) {
      console.error(err);
      message.error("โหลดข้อมูลไม่สำเร็จ ตรวจสอบ API หรือ endpoint อีกครั้ง");
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [budgetYear]);

  const planOptions = useMemo(() => {
    return [
      { value: "all", label: "ทั้งหมด" },
      ...uniqOptions(rows, (r) => r.plan),
    ];
  }, [rows]);

  const productOptions = useMemo(() => {
    const baseRows =
      planFilter === "all"
        ? rows
        : rows.filter((r) => {
            const key = `${r.plan?.code || ""}|${r.plan?.name || ""}`;
            return key === planFilter;
          });

    return [
      { value: "all", label: "ทั้งหมด" },
      ...uniqOptions(baseRows, (r) => r.product),
    ];
  }, [rows, planFilter]);

  const activityOptions = useMemo(() => {
    let baseRows = rows;

    if (planFilter !== "all") {
      baseRows = baseRows.filter((r) => {
        const key = `${r.plan?.code || ""}|${r.plan?.name || ""}`;
        return key === planFilter;
      });
    }

    if (productFilter !== "all") {
      baseRows = baseRows.filter((r) => {
        const key = `${r.product?.code || ""}|${r.product?.name || ""}`;
        return key === productFilter;
      });
    }

    return [
      { value: "all", label: "ทั้งหมด" },
      ...uniqOptions(baseRows, (r) => r.activity),
    ];
  }, [rows, planFilter, productFilter]);

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();

    return rows.filter((row) => {
      const planKey = `${row.plan?.code || ""}|${row.plan?.name || ""}`;
      const productKey = `${row.product?.code || ""}|${
        row.product?.name || ""
      }`;
      const activityKey = `${row.activity?.code || ""}|${
        row.activity?.name || ""
      }`;

      const matchPlan = planFilter === "all" || planKey === planFilter;
      const matchProduct =
        productFilter === "all" || productKey === productFilter;
      const matchActivity =
        activityFilter === "all" || activityKey === activityFilter;

      const searchTarget = [
        row.seq,
        row.plan?.code,
        row.plan?.name,
        row.product?.code,
        row.product?.name,
        row.activity?.code,
        row.activity?.name,
        row.budget_item?.code,
        row.budget_item?.name,
        row.amount,
      ]
        .join(" ")
        .toLowerCase();

      const matchSearch = !q || searchTarget.includes(q);

      return matchPlan && matchProduct && matchActivity && matchSearch;
    });
  }, [rows, searchText, planFilter, productFilter, activityFilter]);

  const treeData = useMemo(() => {
    return buildTreeData(filteredRows);
  }, [filteredRows]);

  const allExpandableKeys = useMemo(() => {
    return collectExpandableKeys(treeData);
  }, [treeData]);

  useEffect(() => {
    if (expandAll) {
      setExpandedRowKeys(allExpandableKeys);
    } else {
      setExpandedRowKeys([]);
    }
  }, [treeData, expandAll, allExpandableKeys]);

  const filteredSummary = useMemo(() => {
    return filteredRows.reduce(
      (acc, row) => {
        acc.amount += toNumber(row.amount);
        acc.pay += toNumber(row.pay);
        acc.expense += toNumber(row.expense);
        acc.net_balance += toNumber(row.net_balance);
        return acc;
      },
      {
        amount: 0,
        pay: 0,
        expense: 0,
        net_balance: 0,
      }
    );
  }, [filteredRows]);

  const resetFilters = () => {
    setSearchText("");
    setPlanFilter("all");
    setProductFilter("all");
    setActivityFilter("all");
  };

  const handlePlanChange = (value) => {
    setPlanFilter(value);
    setProductFilter("all");
    setActivityFilter("all");
  };

  const handleProductChange = (value) => {
    setProductFilter(value);
    setActivityFilter("all");
  };

  const handleExpandAllChange = (e) => {
    const checked = e.target.checked;

    setExpandAll(checked);

    if (checked) {
      setExpandedRowKeys(allExpandableKeys);
    } else {
      setExpandedRowKeys([]);
    }
  };

  const handleExpandedRowsChange = (keys) => {
    const nextKeys = Array.isArray(keys) ? keys : [];

    setExpandedRowKeys(nextKeys);
    setExpandAll(
      allExpandableKeys.length > 0 &&
        nextKeys.length === allExpandableKeys.length
    );
  };

  const toggleExpand = (row) => {
    const isExpanded = expandedRowKeys.includes(row.key);

    let nextKeys;

    if (isExpanded) {
      nextKeys = expandedRowKeys.filter((key) => key !== row.key);
    } else {
      nextKeys = [...expandedRowKeys, row.key];
    }

    setExpandedRowKeys(nextKeys);
    setExpandAll(
      allExpandableKeys.length > 0 &&
        nextKeys.length === allExpandableKeys.length
    );
  };

  const columns = [
    {
      title: "ลำดับ",
      dataIndex: "seq",
      width: 70,
      align: "center",
      render: (_, row) => {
        if (row.type !== "item") return "";
        return row.seq || "";
      },
    },
    {
      title: "โครงสร้างงบประมาณ",
      dataIndex: "name",
      render: (_, row) => {
        const hasChildren =
          Array.isArray(row.children) && row.children.length > 0;
        const isExpanded = expandedRowKeys.includes(row.key);
        const levelLabel = getLevelLabel(row.type);
        const indent = getLevelIndent(row.type);

        return (
          <div className="structure-cell" style={{ paddingLeft: indent }}>
            {hasChildren ? (
              <Button
                size="small"
                type="text"
                className="expand-btn"
                icon={isExpanded ? <MinusOutlined /> : <PlusOutlined />}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleExpand(row);
                }}
              />
            ) : (
              <span className="expand-placeholder" />
            )}

            <span className="level-label">{levelLabel}</span>

            <span className="structure-name">
              {row.name}
              {row.type === "item" && row.code ? (
                <span className="item-code"> {row.code}</span>
              ) : null}
            </span>
          </div>
        );
      },
    },
    {
      title: "วงเงิน",
      dataIndex: "amount",
      width: 160,
      align: "right",
      render: money,
      sorter: (a, b) => toNumber(a.amount) - toNumber(b.amount),
    },
    {
      title: "เงินประจำงวดสุทธิ",
      dataIndex: "pay",
      width: 120,
      align: "right",
      //render: money,
      sorter: (a, b) => toNumber(a.pay) - toNumber(b.pay),
    },
    {
      title: "ใช้จ่าย",
      dataIndex: "expense",
      width: 120,
      align: "right",
      //render: money,
      sorter: (a, b) => toNumber(a.expense) - toNumber(b.expense),
    },
    {
      title: "คงเหลือสุทธิ",
      dataIndex: "net_balance",
      width: 150,
      align: "right",
      //render: money,
      sorter: (a, b) => toNumber(a.net_balance) - toNumber(b.net_balance),
    },
  ];

  return (
    <div className="budget-gfmis-page">
      <Card className="main-card">
        <div className="page-title">
          <div>
            <Title level={4} style={{ margin: 0 }}>
              พ.ร.บ.งบประมาณรายจ่ายประจำปี พ.ศ. {budgetYear}
            </Title>
            <Text type="secondary">
              แสดงตามโครงสร้าง แผนงาน / ผลผลิต / กิจกรรมหลัก / รายการ
            </Text>
          </div>

          <Space wrap>
            <Select
              value={budgetYear}
              style={{ width: 130 }}
              onChange={(value) => {
                setBudgetYear(value);
                resetFilters();
              }}
              options={[
                { value: "2569", label: "2569" },
              ]}
            />

            <Button icon={<ReloadOutlined />} onClick={fetchData}>
              โหลดใหม่
            </Button>
          </Space>
        </div>

        <Card className="filter-card">
          <Row gutter={[12, 12]}>
            <Col xs={24} md={8}>
              <Text strong>แผนงาน</Text>
              <Select
                showSearch
                value={planFilter}
                onChange={handlePlanChange}
                options={planOptions}
                style={{ width: "100%", marginTop: 6 }}
                optionFilterProp="label"
              />
            </Col>

            <Col xs={24} md={8}>
              <Text strong>ผลผลิต/โครงการ</Text>
              <Select
                showSearch
                value={productFilter}
                onChange={handleProductChange}
                options={productOptions}
                style={{ width: "100%", marginTop: 6 }}
                optionFilterProp="label"
              />
            </Col>

            <Col xs={24} md={8}>
              <Text strong>กิจกรรมหลัก</Text>
              <Select
                showSearch
                value={activityFilter}
                onChange={setActivityFilter}
                options={activityOptions}
                style={{ width: "100%", marginTop: 6 }}
                optionFilterProp="label"
              />
            </Col>

            <Col xs={24} md={18}>
              <Text strong>ค้นหา</Text>
              <Input
                allowClear
                prefix={<SearchOutlined />}
                placeholder="ค้นหาแผนงาน / ผลผลิต / กิจกรรมหลัก / รายการ / รหัสงบประมาณ"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                style={{ marginTop: 6 }}
              />
            </Col>

            <Col xs={24} md={6}>
              <Text strong>&nbsp;</Text>
              <Button block onClick={resetFilters} style={{ marginTop: 6 }}>
                ล้างตัวกรอง
              </Button>
            </Col>
          </Row>
        </Card>

        <div className="table-toolbar">
          <Checkbox checked={expandAll} onChange={handleExpandAllChange}>
            ย่อ/ขยายทั้งหมด
          </Checkbox>
        </div>

        <Table
          bordered
          size="small"
          loading={loading}
          columns={columns}
          dataSource={treeData}
          pagination={false}
          expandable={{
            expandedRowKeys,
            onExpandedRowsChange: handleExpandedRowsChange,
            expandIcon: () => null,
            indentSize: 0,
          }}
          rowClassName={(row) => {
            if (row.type === "plan") return "row-plan";
            if (row.type === "product") return "row-product";
            if (row.type === "activity") return "row-activity";
            return "row-item";
          }}
          summary={() => (
            <Table.Summary>
              <Table.Summary.Row className="total-row">
                <Table.Summary.Cell index={0} colSpan={2} align="center">
                  รวม
                </Table.Summary.Cell>

                <Table.Summary.Cell index={2} align="right">
                  {money(filteredSummary.amount)}
                </Table.Summary.Cell>

                <Table.Summary.Cell index={3} align="right">
                  {money(filteredSummary.pay)}
                </Table.Summary.Cell>

                <Table.Summary.Cell index={4} align="right">
                  {money(filteredSummary.expense)}
                </Table.Summary.Cell>

                <Table.Summary.Cell index={5} align="right">
                  {money(filteredSummary.net_balance)}
                </Table.Summary.Cell>
              </Table.Summary.Row>
            </Table.Summary>
          )}
        />
      </Card>

      <style>{`
        .budget-gfmis-page {
          min-height: 100vh;
          padding: 16px;
          background: #f3f6fb;
        }

        .main-card {
          border-radius: 16px;
          box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
        }

        .page-title {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 4px;
          margin-bottom: 16px;
        }

        .filter-card {
          margin-bottom: 12px;
          border-radius: 14px;
          background: #ffffff;
          border: 1px solid #e5e7eb;
        }

        .table-toolbar {
          display: flex;
          justify-content: flex-start;
          align-items: center;
          margin: 0 0 10px 0;
          padding: 8px 12px;
          background: #ffffff;
          border: 1px solid #e5e7eb;
          border-radius: 10px;
        }

        .ant-table {
          width: 100%;
        }

        .ant-table-thead > tr > th {
          text-align: center !important;
          font-weight: 700;
          background: #fafafa !important;
          color: #111827;
          font-size: 13px;
        }

        .ant-table-cell {
          vertical-align: top;
        }

        .structure-cell {
          display: flex;
          align-items: flex-start;
          gap: 4px;
          line-height: 1.5;
          white-space: normal;
        }

        .expand-btn {
          flex: 0 0 24px;
          width: 24px;
          height: 24px;
          padding: 0;
          border: 1px solid #e5e7eb;
          background: #ffffff;
          color: #111827;
        }

        .expand-placeholder {
          flex: 0 0 24px;
          width: 24px;
          height: 24px;
        }

        .level-label {
          flex: 0 0 10px;
          font-weight: 700;
          color: #475569;
        }

        .structure-name {
          color: #111827;
          word-break: break-word;
        }

        .item-code {
          font-weight: 700;
          color: #000;
          white-space: nowrap;
        }

        .row-plan > td {
          background: #f8fafc !important;
          font-weight: 700;
        }

        .row-product > td {
          background: #ffffff !important;
          font-weight: 600;
        }

        .row-activity > td {
          background: #fdfdfd !important;
        }

        .row-item > td {
          background: #ffffff !important;
        }

        .total-row td {
          background: #fff7e6 !important;
          font-weight: 700;
        }

        @media (max-width: 768px) {
          .page-title {
            flex-direction: column;
          }

          .level-label {
            flex-basis: 92px;
          }
        }
      `}</style>
    </div>
  );
}

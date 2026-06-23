import React, { useEffect, useMemo, useState } from "react";
import { Alert, Button, Card, Form, Input, Space, Table, Tag, Typography, message } from "antd";
import { ReloadOutlined, SearchOutlined } from "@ant-design/icons";

const { Title, Text } = Typography;

const toText = (value) => String(value ?? "").trim();

function countRows(rows = []) {
  return rows.length;
}

function makeRowKey(record) {
  return [
    record.LEVEL_NO,
    record.RTARF_BUDGET_CODE,
    record.GROUP_CODE,
    record.NTD_UNIT,
    record.SORT_ORDER,
    record.BUDGET_ALC_ITEM_ID,
    record.ID,
  ]
    .map((value) => toText(value))
    .join("|");
}

function getItemName(record) {
  const nameFields = [
    "BUDGET_NAME",
    "BUDGET_ITEM_NAME",
    "ITEM_NAME",
    "ALC_ITEM_NAME",
    "NAME",
    "DESCRIPTION",
    "DETAIL",
  ];

  const foundField = nameFields.find((field) => toText(record[field]));
  return foundField ? record[foundField] : "-";
}

function getLevelColor(levelNo) {
  if (Number(levelNo) === 5) return "blue";
  if (Number(levelNo) === 6) return "geekblue";
  if (Number(levelNo) === 7) return "green";
  return "default";
}

function getLevelLabel(levelNo) {
  if (Number(levelNo) === 5) return "รายการหลัก";
  if (Number(levelNo) === 6) return "รายการกลุ่ม";
  if (Number(levelNo) === 7) return "รายการย่อย";
  return `ระดับ ${levelNo ?? "-"}`;
}

function hasSearchMatch(row, keyword) {
  if (!keyword) return true;

  return Object.entries(row)
    .filter(([key]) => key !== "children" && !key.startsWith("__"))
    .some(([_key, value]) => toText(value).toLowerCase().includes(keyword));
}

function filterRows(rows = [], keyword) {
  if (!keyword) return rows;

  return rows.filter((row) => hasSearchMatch(row, keyword));
}

function buildQueryString(values) {
  const params = new URLSearchParams();

  ["rtarf_budget_code", "group_code", "ntd_unit", "unit_code"].forEach((field) => {
    const value = toText(values[field]);
    if (value) params.set(field, value);
  });

  return params.toString();
}

function orderFields(fields) {
  const priorityFields = [
    "LEVEL_NO",
    "RTARF_BUDGET_CODE",
    "GROUP_CODE",
    "NTD_UNIT",
    "UNIT_CODE",
    "UNIT_NAME",
    "RTARF_CODE",
    "PARENT_UNIT_CODE",
    "SORT_ORDER",
  ];
  const fieldSet = new Set(fields);
  const prioritized = priorityFields.filter((field) => fieldSet.has(field));
  const rest = fields
    .filter((field) => !priorityFields.includes(field))
    .sort((a, b) => a.localeCompare(b));

  return [...prioritized, ...rest];
}

function getColumnWidth(field) {
  if (field === "LEVEL_NO") return 120;
  if (field === "RTARF_BUDGET_CODE") return 180;
  if (field === "UNIT_NAME") return 300;
  if (field === "PARENT_UNIT_CODE") return 160;
  if (field === "SORT_ORDER") return 100;
  if (field.includes("NAME") || field.includes("DESC") || field.includes("DETAIL")) return 320;
  return 150;
}

function renderCell(value, record, field) {
  if (field === "LEVEL_NO") {
    return <Tag color={getLevelColor(value)}>{getLevelLabel(value)}</Tag>;
  }

  if (field === "IS_ACTIVE") {
    return <Tag color={Number(value) === 1 ? "green" : "default"}>{value ?? "-"}</Tag>;
  }

  const text = value ?? "-";
  const alignRight = typeof value === "number" && field !== "LEVEL_NO";

  return (
    <span
      style={{
        display: "block",
        textAlign: alignRight ? "right" : "left",
        whiteSpace: "normal",
        wordBreak: "break-word",
      }}
    >
      {String(text)}
    </span>
  );
}

export default function BudgetItemPage() {
  const [form] = Form.useForm();
  const [rows, setRows] = useState([]);
  const [filters, setFilters] = useState({});
  const [searchText, setSearchText] = useState("");
  const [loading, setLoading] = useState(false);

  const loadBudgetItems = async (nextFilters = filters) => {
    try {
      setLoading(true);
      const queryString = buildQueryString(nextFilters);
      const url = `/api/budget-alc-items${queryString ? `?${queryString}` : ""}`;
      const res = await fetch(url);
      const result = await res.json();

      if (!res.ok || result.status !== "success") {
        throw new Error(result.message || "โหลดข้อมูลรายการงบประมาณไม่สำเร็จ");
      }

      setRows(Array.isArray(result.data) ? result.data : []);
      setFilters(nextFilters);
    } catch (err) {
      message.error(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลรายการงบประมาณ");
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBudgetItems({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tableRows = useMemo(
    () =>
      rows.map((row, index) => ({
        ...row,
        __rowKey: `${makeRowKey(row)}|${index}`,
      })),
    [rows]
  );

  const filteredRows = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();
    return filterRows(tableRows, keyword);
  }, [tableRows, searchText]);

  const totalRows = useMemo(() => countRows(rows), [rows]);
  const filteredTotal = filteredRows.length;

  const columns = useMemo(
    () => [
      {
        title: "ระดับ",
        dataIndex: "LEVEL_NO",
        key: "LEVEL_NO",
        width: 130,
        fixed: "left",
        render: (value) => <Tag color={getLevelColor(value)}>{getLevelLabel(value)}</Tag>,
      },
      {
        title: "รหัสรายการ",
        dataIndex: "RTARF_BUDGET_CODE",
        key: "RTARF_BUDGET_CODE",
        width: 170,
        fixed: "left",
      },
      {
        title: "รายการหลัก",
        dataIndex: "__mainItemName",
        key: "__mainItemName",
        width: 320,
        render: (_value, record) => (
          <span style={{ whiteSpace: "normal", wordBreak: "break-word" }}>
            {record.__mainItemName || "-"}
          </span>
        ),
      },
      {
        title: "รายการกลุ่ม",
        dataIndex: "__groupItemName",
        key: "__groupItemName",
        width: 320,
        render: (_value, record) => (
          <span style={{ whiteSpace: "normal", wordBreak: "break-word" }}>
            {record.__groupItemName || "-"}
          </span>
        ),
      },
      {
        title: "รายการย่อย",
        dataIndex: "__subItemName",
        key: "__subItemName",
        width: 360,
        render: (_value, record) => (
          <span style={{ whiteSpace: "normal", wordBreak: "break-word" }}>
            {record.__subItemName || "-"}
          </span>
        ),
      },
      {
        title: "กลุ่ม",
        dataIndex: "GROUP_CODE",
        key: "GROUP_CODE",
        width: 120,
        render: (value) => value || "-",
      },
      {
        title: "หน่วยงาน",
        dataIndex: "NTD_UNIT",
        key: "NTD_UNIT",
        width: 130,
        render: (value) => value || "-",
      },
      {
        title: "ชื่อหน่วยงาน",
        dataIndex: "UNIT_NAME",
        key: "UNIT_NAME",
        width: 300,
        render: (value) => value || "-",
      },
      {
        title: "หน่วยแม่",
        dataIndex: "PARENT_UNIT_CODE",
        key: "PARENT_UNIT_CODE",
        width: 130,
        render: (value) => value || "-",
      },
      {
        title: "ลำดับ",
        dataIndex: "SORT_ORDER",
        key: "SORT_ORDER",
        width: 100,
        align: "right",
        render: (value) => value ?? "-",
      },
    ],
    []
  );

  const apiColumns = useMemo(() => {
    const fields = orderFields(
      Object.keys(rows[0] || {}).filter((field) => field !== "children" && !field.startsWith("__"))
    );

    return fields.map((field, index) => ({
      title: field,
      dataIndex: field,
      key: field,
      width: getColumnWidth(field),
      fixed: index < 2 ? "left" : undefined,
      align: field === "SORT_ORDER" ? "right" : "left",
      render: (value, record) => renderCell(value, record, field),
    }));
  }, [rows]);

  const displayColumns = apiColumns.length ? apiColumns : columns;

  const handleFinish = (values) => {
    loadBudgetItems(values);
  };

  const handleReset = () => {
    form.resetFields();
    setSearchText("");
    loadBudgetItems({});
  };

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            <Space direction="vertical" size={2}>
              <Title level={4} style={{ margin: 0 }}>
                รายการงบประมาณ
              </Title>
              <Text type="secondary">แสดงข้อมูลจาก GET /api/budget-alc-items</Text>
            </Space>

            <Space wrap>
              <Input.Search
                allowClear
                placeholder="ค้นหาในตาราง"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                style={{ width: 260 }}
              />
              <Button icon={<ReloadOutlined />} onClick={() => loadBudgetItems(filters)} loading={loading}>
                รีเฟรช
              </Button>
            </Space>
          </div>

          <Form form={form} layout="inline" onFinish={handleFinish}>
            <Form.Item name="rtarf_budget_code" label="รหัสรายการ">
              <Input allowClear placeholder="เช่น 690100" style={{ width: 170 }} />
            </Form.Item>
            <Form.Item name="group_code" label="กลุ่ม">
              <Input allowClear placeholder="GROUP_CODE" style={{ width: 140 }} />
            </Form.Item>
            <Form.Item name="ntd_unit" label="NTD unit">
              <Input allowClear placeholder="NTD_UNIT" style={{ width: 140 }} />
            </Form.Item>
            <Form.Item name="unit_code" label="หน่วยงาน">
              <Input allowClear placeholder="รวมหน่วยลูก" style={{ width: 150 }} />
            </Form.Item>
            <Form.Item>
              <Space>
                <Button type="primary" htmlType="submit" icon={<SearchOutlined />} loading={loading}>
                  ค้นหา
                </Button>
                <Button onClick={handleReset}>ล้าง</Button>
              </Space>
            </Form.Item>
          </Form>

          <Space wrap>
            <Tag color="geekblue">ทั้งหมด {totalRows.toLocaleString()} แถว</Tag>
            {searchText.trim() && <Tag color="green">ผลค้นหา {filteredTotal.toLocaleString()} แถว</Tag>}
            {toText(filters.unit_code) && <Tag color="blue">หน่วยงาน {filters.unit_code}</Tag>}
          </Space>

          {!loading && totalRows === 0 && (
            <Alert type="info" showIcon message="ยังไม่มีข้อมูลรายการงบประมาณสำหรับแสดงผล" />
          )}

          <Table
            bordered
            size="small"
            columns={displayColumns}
            dataSource={filteredRows}
            rowKey={(record) => record.__rowKey}
            loading={loading}
            sticky
            scroll={{ x: 1800 }}
            pagination={{
              pageSize: 50,
              showSizeChanger: true,
              pageSizeOptions: [25, 50, 100, 200],
              showTotal: (total) => `ทั้งหมด ${total.toLocaleString()} แถว`,
            }}
          />
        </Space>
      </Card>
    </div>
  );
}

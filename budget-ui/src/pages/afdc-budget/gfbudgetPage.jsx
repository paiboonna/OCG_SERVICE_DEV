import React, { useEffect, useMemo, useState } from "react";
import { Alert, Button, Card, Input, Select, Space, Table, Typography, message } from "antd";
import { ReloadOutlined } from "@ant-design/icons";

const { Title, Text } = Typography;

const DATA_URL = "/data/gf_budget_items_2569.json";
const toText = (value) => String(value ?? "").trim();

function hasSearchMatch(row, keyword) {
  if (!keyword) return true;

  return [
    row.budget_year,
    row.main_gf_code,
    row.main_gf_name,
    row.child_gf_code,
    row.child_gf_name,
    row.gf_level,
    row.item_type,
    row.source_excel_row,
  ].some((value) => toText(value).toLowerCase().includes(keyword));
}

function buildGroupedRows(rows = []) {
  const displayRows = [];

  rows.forEach((row, index) => {
    const isMain = Number(row.gf_level) === 2 || row.item_type === "MAIN";
    const code = isMain ? row.main_gf_code : row.child_gf_code;
    const name = isMain ? row.main_gf_name : row.child_gf_name;

    displayRows.push({
      ...row,
      __rowKey: `${row.row_order ?? index}-${row.main_gf_code ?? ""}-${row.child_gf_code ?? ""}`,
      __isMain: isMain,
      __displayCode: code,
      __displayName: name,
    });
  });

  return displayRows;
}

export default function GfBudgetPage() {
  const [rows, setRows] = useState([]);
  const [metadata, setMetadata] = useState({});
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [yearFilter, setYearFilter] = useState("2569");
  const [mainFilter, setMainFilter] = useState("all");
  const [pageSize, setPageSize] = useState(50);

  const loadGfBudgetItems = async () => {
    try {
      setLoading(true);
      const res = await fetch(DATA_URL);
      const result = await res.json();

      if (!res.ok) {
        throw new Error("โหลดข้อมูลรายการงบประมาณ GF ไม่สำเร็จ");
      }

      setRows(Array.isArray(result.table_rows) ? result.table_rows : []);
      setMetadata(result.metadata || {});
    } catch (err) {
      message.error(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลรายการงบประมาณ GF");
      setRows([]);
      setMetadata({});
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGfBudgetItems();
  }, []);

  const tableRows = useMemo(() => buildGroupedRows(rows), [rows]);

  const yearOptions = useMemo(() => {
    const years = [...new Set(rows.map((row) => row.budget_year).filter(Boolean))].sort((a, b) => b - a);

    return [
      { value: "all", label: "ทุกปี" },
      ...years.map((year) => ({ value: String(year), label: String(year) })),
    ];
  }, [rows]);

  const mainOptions = useMemo(() => {
    const mainRows = rows.filter((row) => Number(row.gf_level) === 2 || row.item_type === "MAIN");

    return [
      { value: "all", label: "ทุกรายการ" },
      ...mainRows.map((row) => ({
        value: row.main_gf_code,
        label: row.main_gf_name,
      })),
    ];
  }, [rows]);

  const filteredRows = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();

    return tableRows.filter((row) => {
      const yearMatched = yearFilter === "all" || String(row.budget_year) === String(yearFilter);
      const mainMatched = mainFilter === "all" || row.main_gf_code === mainFilter;
      const keywordMatched = hasSearchMatch(row, keyword);

      return yearMatched && mainMatched && keywordMatched;
    });
  }, [mainFilter, searchText, tableRows, yearFilter]);

  const totalRows = rows.length;
  const budgetYear = Array.isArray(metadata.budget_years) ? metadata.budget_years.join(", ") : "2569";

  const columns = useMemo(
    () => [
      {
        title: "รหัสงบประมาณ GF",
        dataIndex: "__displayCode",
        key: "__displayCode",
        width: 290,
        render: (value, record) => (
          <span
            style={{
              display: "block",
              paddingLeft: record.__isMain ? 0 : 18,
              fontWeight: record.__isMain ? 600 : 400,
              whiteSpace: "normal",
              wordBreak: "break-word",
            }}
          >
            {record.__isMain ? toText(value) || "-" : `- ${toText(value) || "-"}`}
          </span>
        ),
      },
      {
        title: "รายการงานงบประมาณ ",
        dataIndex: "__displayName",
        key: "__displayName",
        render: (value, record) => (
          <span
            style={{
              display: "block",
              paddingLeft: record.__isMain ? 0 : 48,
              fontWeight: record.__isMain ? 600 : 400,
              whiteSpace: "normal",
              wordBreak: "break-word",
            }}
          >
            {record.__isMain ? toText(value) || "-" : `- ${toText(value) || "-"}`}
          </span>
        ),
      },
      {
        title: "วงเงินงบประมาณ พรบ.",
        key: "budget_act_amount",
        width: 160,
        align: "right",
        render: () => "",
      },
      {
        title: "เบิกจ่าย",
        key: "disbursed_amount",
        width: 130,
        align: "right",
        render: () => "",
      },
      {
        title: "คงเหลือ",
        key: "remaining_amount",
        width: 130,
        align: "right",
        render: () => "",
      },
    ],
    []
  );

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            <Space direction="vertical" size={2}>
              <Title level={4} style={{ margin: 0 }}>
                รายการงบประมาณ GF {metadata.source_file || "gf_budget_items_2569.json"}
              </Title>
              <Text type="secondary"> 
                แสดงข้อมูลปีงบประมาณ {budgetYear} 
                {/*จาก {metadata.source_file || "gf_budget_items_2569.json"} */}
              </Text>
            </Space>

            <Space wrap>
              <Select
                showSearch
                value={yearFilter}
                onChange={setYearFilter}
                style={{ width: 130 }}
                optionFilterProp="label"
                options={yearOptions}
              />
              <Select
                showSearch
                value={mainFilter}
                onChange={setMainFilter}
                style={{ width: 560 }}
                optionFilterProp="label"
                options={mainOptions}
              />
              <Input.Search
                allowClear
                placeholder="ค้นหารหัสหรือชื่อรายการ GF"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                style={{ width: 300 }}
              />
              <Button icon={<ReloadOutlined />} onClick={loadGfBudgetItems} loading={loading}>
                รีเฟรช
              </Button>
            </Space>
          </div>

          {!loading && totalRows === 0 && (
            <Alert type="info" showIcon message="ยังไม่มีข้อมูลรายการงบประมาณ GF สำหรับแสดงผล" />
          )}

          <Table
            size="small"
            columns={columns}
            dataSource={filteredRows}
            rowKey={(record) => record.__rowKey}
            loading={loading}
            sticky
            tableLayout="fixed"
            scroll={{ x: 1300 }}
            pagination={{
              position: ["bottomLeft"],
              pageSize,
              showSizeChanger: true,
              pageSizeOptions: [25, 50, 100, 200],
              onShowSizeChange: (_current, size) => setPageSize(size),
              onChange: (_page, size) => setPageSize(size),
              showTotal: (total) => `ทั้งหมด ${total.toLocaleString()} แถว`,
            }}
          />
        </Space>
      </Card>
    </div>
  );
}

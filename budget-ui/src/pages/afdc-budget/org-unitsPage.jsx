import React, { useEffect, useMemo, useState } from "react";
import { Alert, Button, Card, Input, Space, Table, Tag, Typography, message } from "antd";

const { Title, Text } = Typography;

const toText = (value) => String(value ?? "").trim();

function countUnits(units = []) {
  return units.reduce((total, unit) => total + 1 + countUnits(unit.children || []), 0);
}

function hasSearchMatch(unit, keyword) {
  if (!keyword) return true;

  const currentMatch = [
    unit.UNIT_CODE,
    unit.UNIT_NAME,
    unit.RTARF_CODE,
    unit.PARENT_UNIT_CODE,
    unit.LEVEL_NO,
    unit.SORT_ORDER,
  ].some((value) => toText(value).toLowerCase().includes(keyword));

  return currentMatch || (unit.children || []).some((child) => hasSearchMatch(child, keyword));
}

function filterUnitTree(units = [], keyword) {
  if (!keyword) return units;

  return units
    .filter((unit) => hasSearchMatch(unit, keyword))
    .map((unit) => ({
      ...unit,
      children: filterUnitTree(unit.children || [], keyword),
    }));
}

export default function OrgUnitsPage() {
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");

  const loadOrgUnits = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/org-units/");
      const result = await res.json();

      if (!res.ok || result.status !== "success") {
        throw new Error(result.message || "โหลดข้อมูลหน่วยงานไม่สำเร็จ");
      }

      setUnits(Array.isArray(result.data) ? result.data : []);
    } catch (err) {
      message.error(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลหน่วยงาน");
      setUnits([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrgUnits();
  }, []);

  const filteredUnits = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();
    return filterUnitTree(units, keyword);
  }, [units, searchText]);

  const totalUnits = useMemo(() => countUnits(units), [units]);
  const filteredTotal = useMemo(() => countUnits(filteredUnits), [filteredUnits]);

  const columns = useMemo(
    () => [
      {
        title: "รหัสหน่วยงาน",
        dataIndex: "UNIT_CODE",
        key: "UNIT_CODE",
        width: 160,
        fixed: "left",
      },
      {
        title: "ชื่อหน่วยงาน",
        dataIndex: "UNIT_NAME",
        key: "UNIT_NAME",
        width: 360,
        render: (value) => <span style={{ whiteSpace: "normal" }}>{value || "-"}</span>,
      },
      {
        title: "RTARF Code",
        dataIndex: "RTARF_CODE",
        key: "RTARF_CODE",
        width: 140,
      },
      {
        title: "รหัสหน่วยงานแม่",
        dataIndex: "PARENT_UNIT_CODE",
        key: "PARENT_UNIT_CODE",
        width: 160,
        render: (value) => value || "-",
      },
      {
        title: "ระดับ",
        dataIndex: "LEVEL_NO",
        key: "LEVEL_NO",
        width: 90,
        align: "center",
        render: (value) => <Tag color="blue">{value ?? "-"}</Tag>,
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

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            <Space direction="vertical" size={2}>
              <Title level={4} style={{ margin: 0 }}>
                ข้อมูลหน่วยงาน
              </Title>
              <Text type="secondary">แสดงข้อมูลจาก GET /api/org-units/</Text>
            </Space>

            <Space wrap>
              <Input.Search
                allowClear
                placeholder="ค้นหารหัสหรือชื่อหน่วยงาน"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                style={{ width: 280 }}
              />
              <Button onClick={loadOrgUnits} loading={loading}>
                รีเฟรช
              </Button>
            </Space>
          </div>

          <Space wrap>
            <Tag color="geekblue">ทั้งหมด {totalUnits.toLocaleString()} หน่วยงาน</Tag>
            {searchText.trim() && <Tag color="green">ผลค้นหา {filteredTotal.toLocaleString()} หน่วยงาน</Tag>}
          </Space>

          {!loading && totalUnits === 0 && (
            <Alert type="info" showIcon message="ยังไม่มีข้อมูลหน่วยงานสำหรับแสดงผล" />
          )}

          <Table
            bordered
            size="small"
            columns={columns}
            dataSource={filteredUnits}
            rowKey={(record) => String(record.UNIT_CODE)}
            loading={loading}
            sticky
            scroll={{ x: 1010 }}
            expandable={{
              defaultExpandAllRows: false,
              childrenColumnName: "children",
            }}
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

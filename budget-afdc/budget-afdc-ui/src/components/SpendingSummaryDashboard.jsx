// src/components/SpendingSummaryDashboard.jsx
import React, { useState, useMemo } from "react";
import { Card, Row, Col, Statistic, Segmented, Table, Button } from "antd";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as ReTooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
//import SpendingGauge from "./SpendingGauge";
import SpendingGaugeNeedle from "./SpendingGaugeNeedle";
import SpendingGaugeDualColor from "./SpendingGaugeDualColor";

const fmt = (n) =>
  new Intl.NumberFormat("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n ?? 0);

const DONUT_COLORS = ["#52c41a", "#faad14", "#1890ff", "#ff4d4f"];

export default function SpendingSummaryDashboard({ title, items, onEditClick }) {
  const [donutMode, setDonutMode] = useState("overall"); // overall | byType

  const data = useMemo(
    () =>
      (items || []).map((it) => ({
        id: it.id,
        code: it.expense_type_code,
        name: it.expense_type_name,
        isSummary: !!it.is_summary,
        budget: Number(it.budget_allocation || 0),
        spent: Number(it.spent_amount || 0),
        spentPercent: Number(it.spent_percent || 0),
        remaining: Number(it.remaining_amount || 0),
        targetPercent: Number(it.target_percent_daily || 0),
        diffPercent: Number(it.diff_from_target_percent || 0),
      })),
    [items]
  );

  const totalBudget = data.reduce((s, d) => s + d.budget, 0);
  const totalSpent = data.reduce((s, d) => s + d.spent, 0);
  const remainingAll = Math.max(totalBudget - totalSpent, 0);

  const avgSpentPercent =
    data.length > 0
      ? data.reduce((s, d) => s + d.spentPercent, 0) / data.length
      : 0;
  const avgTargetPercent =
    data.length > 0
      ? data.reduce((s, d) => s + d.targetPercent, 0) / data.length
      : 0;

  // Donut data ตามโหมด
  const donutData = useMemo(() => {
    if (donutMode === "overall") {
      return [
        { name: "เบิกจ่ายแล้ว", value: totalSpent },
        { name: "คงเหลือ", value: remainingAll },
      ];
    }
    return data.map((d) => ({
      name: d.name,
      value: d.spent,
    }));
  }, [donutMode, totalSpent, remainingAll, data]);

  // ตารางสรุปด้านล่าง
  const columns = [
    {
      title: "ประเภทค่าใช้จ่าย",
      dataIndex: "name",
      key: "name",
    },
    {
      title: "วงเงิน (ลบ.)",
      dataIndex: "budget",
      key: "budget",
      align: "right",
      render: (v) => fmt(v),
    },
    {
      title: "เบิกจ่ายแล้ว/ใช้จ่ายแล้ว (ลบ.)",
      dataIndex: "spent",
      key: "spent",
      align: "right",
      render: (v) => fmt(v),
    },
    {
      title: "คงเหลือ (ลบ.)",
      dataIndex: "remaining",
      key: "remaining",
      align: "right",
      render: (v) => fmt(v),
    },
    {
      title: "ร้อยละเบิกจ่าย/ใช้จ่าย",
      dataIndex: "spentPercent",
      key: "spentPercent",
      align: "right",
      render: (v) => `${fmt(v)} %`,
    },
    {
      title: "เป้าหมายสะสม (%)",
      dataIndex: "targetPercent",
      key: "targetPercent",
      align: "right",
      render: (v) => `${fmt(v)} %`,
    },
    {
      title: "ต่างจากเป้าหมาย (จุด %)",
      dataIndex: "diffPercent",
      key: "diffPercent",
      align: "right",
      render: (v) => `${fmt(v)} จุด`,
    },
  ];

  return (
    <Card
      title={title}
      extra={
        onEditClick && (
          <Button size="small" type="primary" onClick={onEditClick}>
            เพิ่ม / แก้ไข
          </Button>
        )
      }
    >

      {/* ===================== GAUGE CHARTS ===================== */}
     
  {title === "การเบิกจ่ายงบประมาณ" && (
  <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>

    
    <Col xs={24} md={8}>

      <SpendingGaugeDualColor
        title="รายจ่ายประจำ"
        spentPercent={item.spent_percent}
        targetPercent={item.target_percent_daily}
      />

      <SpendingGaugeNeedle
        title="ภาพรวม"
        spentPercent={
          data.find((d) => d.code === "TOTAL")?.spentPercent || 0
        }
        targetPercent={
          data.find((d) => d.code === "TOTAL")?.targetPercent || 0
        }
      />
    </Col>

    <Col xs={24} md={8}>
      <SpendingGaugeNeedle
        title="รายจ่ายประจำ"
        spentPercent={
          data.find((d) => d.code === "CURRENT")?.spentPercent || 0
        }
        targetPercent={
          data.find((d) => d.code === "CURRENT")?.targetPercent || 0
        }
      />
    </Col>

    <Col xs={24} md={8}>
      <SpendingGaugeNeedle
        title="รายจ่ายลงทุน"
        spentPercent={
          data.find((d) => d.code === "CAPITAL")?.spentPercent || 0
        }
        targetPercent={
          data.find((d) => d.code === "CAPITAL")?.targetPercent || 0
        }
      />
    </Col>
  </Row>
)}




      {/* Summary Cards */}
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} md={8}>
          <Statistic title="วงเงินรวม (ลบ.)" value={fmt(totalBudget)} />
        </Col>
        <Col xs={24} md={8}>
          <Statistic
            title="เบิกจ่ายรวม / ใช้จ่ายรวม (ลบ.)"
            value={fmt(totalSpent)}
          />
        </Col>
        <Col xs={24} md={8}>
          <Statistic
            title="เฉลี่ย % เบิกจ่าย/ใช้จ่าย / เป้าหมาย"
            value={`${fmt(avgSpentPercent)} / ${fmt(avgTargetPercent)} %`}
          />
        </Col>
      </Row>

      {/* แถวกลาง: ซ้าย Bar, ขวา Donut + toggle */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        {/* Bar chart ด้านซ้าย */}
        <Col xs={24} lg={14}>
          <div style={{ width: "100%", height: 320 }}>
            <ResponsiveContainer>
              <BarChart
                data={data}
                margin={{ top: 10, right: 20, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <ReTooltip
                  formatter={(value, name) => {
                    if (name === "ร้อยละเบิกจ่าย") return [`${fmt(value)} %`, name];
                    if (name === "เป้าหมาย (%)") return [`${fmt(value)} %`, name];
                    return [fmt(value), name];
                  }}
                />
                <Legend />
                {/* เป้าหมายวาดก่อน */}
                <Bar
                  dataKey="targetPercent"
                  name="เป้าหมาย (%)"
                  fill="#1890ff"
                />
                {/* เบิกจ่ายจริงวาดทีหลัง */}
                <Bar
                  dataKey="spentPercent"
                  name="ร้อยละเบิกจ่าย"
                  fill="#52c41a"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Col>

        {/* Donut ด้านขวา */}
        <Col xs={24} lg={10}>
          <Row justify="center" style={{ marginBottom: 8 }}>
            <Segmented
              options={[
                { label: "รวมทั้งระบบ", value: "overall" },
                { label: "แยกตามประเภท", value: "byType" },
              ]}
              value={donutMode}
              onChange={(val) => setDonutMode(val)}
              size="small"
            />
          </Row>
          <div style={{ width: "100%", height: 260 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  data={donutData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={3}
                  label={(entry) =>
                    `${entry.name} (${fmt(entry.value)} ลบ.)`
                  }
                >
                  {donutData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={DONUT_COLORS[index % DONUT_COLORS.length]}
                    />
                  ))}
                </Pie>
                <ReTooltip formatter={(v) => `${fmt(v)} ล้านบาท`} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Col>
      </Row>

      {/* ตารางสรุปด้านล่าง */}
      <Row>
        <Col xs={24}>
          <Table
            dataSource={data}
            columns={columns}
            size="small"
            rowKey={(row) => row.id || row.code || row.name}
            pagination={false}
          />
        </Col>
      </Row>
    </Card>
  );
}

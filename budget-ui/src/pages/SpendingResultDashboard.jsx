SpendingResultDashboard.jsx// src/pages/SpendingResultDashboard.jsx
import React, { useEffect, useState } from "react";
import { Row, Col, Typography, Spin, Alert, Card, Divider } from "antd";
import axiosClient from "../config/axiosClient";

import ReservedSpendingDonut from "../components/budget-execution/ReservedSpendingDonut";
import ReservedSpendingTable from "../components/budget-execution/ReservedSpendingTable";
import SpendingSummaryDashboard from "../components/budget-execution/SpendingSummaryDashboard";

const { Title, Text } = Typography;

// รวมยอด PO/CX/OX/TOTAL จากทุกประเภทงบ
const aggregateBalancesByDocType = (items) => {
  const sums = {};
  items.forEach((it) => {
    (it.balances || []).forEach((b) => {
      const val = Number(b.amount || 0);
      sums[b.doc_type] = (sums[b.doc_type] || 0) + val;
    });
  });

  const LABELS = {
    PO: "PO",
    CX: "CX",
    OX: "OX",
    TOTAL: "รวมคงเหลือ",
  };

  return Object.entries(sums).map(([docType, amount]) => ({
    name: LABELS[docType] || docType,
    value: amount,
  }));
};

export default function SpendingResultDashboard() {
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        setError("");

        const res = await axiosClient.get("/api/budget-execution");
        const records = res.data?.budget_execution || [];

        if (!records.length) {
          setError("ไม่พบข้อมูลในระบบ");
          return;
        }

        const sorted = [...records].sort((a, b) =>
          String(a.as_of_date).localeCompare(String(b.as_of_date))
        );
        setRecord(sorted[sorted.length - 1]);
      } catch (err) {
        console.error(err);
        setError("ดึงข้อมูลไม่สำเร็จ");
      } finally {
        setLoading(false);
      }
    };

    load();
  }, []);

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: 40 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (error) {
    return <Alert type="error" message={error} showIcon />;
  }

  if (!record) return null;

  const {
    fiscal_year,
    as_of_date_display,
    reserved_fund = { title: "", items: [] },
    spending_summary = { title: "", items: [] },
    expense_usage = { title: "", items: [] },
  } = record;

  const reservedItems = reserved_fund.items || [];
  const spendingItems = spending_summary.items || [];
  const expenseItems = expense_usage.items || [];

  const donutByBudgetType = reservedItems.map((it) => ({
    name: it.budget_type_name,
    value: Number(it.spent_amount || 0),
  }));

  const donutByDocType = aggregateBalancesByDocType(reservedItems);

  return (
    <div>
      <Title level={3} style={{ marginBottom: 4 }}>
        สถานภาพการใช้จ่ายงบประมาณ
      </Title>
      <Text type="secondary">
        ปีงบประมาณ {fiscal_year} | {as_of_date_display}
      </Text>

      {/* SECTION 1 — เงินกัน */}
      <Card style={{ marginTop: 16 }} title={reserved_fund.title}>
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={12}>
            <ReservedSpendingDonut
              title="สัดส่วนยอดเบิกจ่ายเงินกันตามประเภทงบ"
              data={donutByBudgetType}
            />
          </Col>
          <Col xs={24} lg={12}>
            <ReservedSpendingDonut
              title="สัดส่วนเงินกันคงเหลือแยกตามประเภทเอกสาร (PO / CX / OX / TOTAL)"
              data={donutByDocType}
            />
          </Col>
        </Row>

        <Divider />

        <ReservedSpendingTable items={reservedItems} />
      </Card>

      {/* SECTION 2 — การเบิกจ่ายงบประมาณ */}
      <Card style={{ marginTop: 20 }}>
        <SpendingSummaryDashboard
          title={spending_summary.title || "การเบิกจ่ายงบประมาณ"}
          items={spendingItems}
        />
      </Card>

      {/* SECTION 3 — การใช้จ่ายงบประมาณ */}
      <Card style={{ marginTop: 20 }}>
        <SpendingSummaryDashboard
          title={expense_usage.title || "การใช้จ่ายงบประมาณ"}
          items={expenseItems}
        />
      </Card>
    </div>
  );
}

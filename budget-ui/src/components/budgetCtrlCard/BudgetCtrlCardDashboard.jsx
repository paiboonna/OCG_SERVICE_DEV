import React, { useEffect, useState } from "react";
import { Row, Col, Card, Statistic } from "antd";
import axios from "axios";
import budgetActByYear from "../../data/budgetActByYear.json";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api";

const formatNumber = (num) =>
  Number(num || 0).toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function BudgetCtrlCardDashboard({
  budgetYear = "2569",
}) {
  const [summary, setSummary] = useState({});

  useEffect(() => {
    loadSummary();
  }, [budgetYear]);

  const loadSummary = async () => {
    try {
      const res = await axios.get(
        `${API_BASE_URL}/budget-ctrl_card_result/summary/${budgetYear}`
      );

      setSummary(res.data?.summary || {});
    } catch (err) {
      console.error(err);
    }
  };

  const actBudget =
    budgetActByYear?.[budgetYear]?.budget?.appropriation?.amount || 0;

  const netPeriod =
    Number(summary?.pay || 0) +
    Number(summary?.trans_in || 0) -
    Number(summary?.trans_out || 0);

  const dashboardItems = [
    {
      title: "เงินประจำงวดสุทธิ",
      value: netPeriod,
    },
    {
      title: "ส่งคืน",
      value: summary?.send_back,
    },
    {
      title: "ขอใช้",
      value: summary?.request,
    },
    {
      title: "ผูกพัน",
      value: summary?.ch,
    },
    {
      title: "เบิกจ่ายสุทธิ",
      value: summary?.withdraw_net,
    },
    {
      title: "คงเหลือสุทธิ",
      value: summary?.total_net,
    },
  ];

  return (
    <>

      {/* ===== แถว พรบ. + คงเหลือ ===== */}
<Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
  <Col xs={24} sm={12} md={8} lg={6}>
    <Card
      bordered={false}
      style={{
        borderRadius: 12,
        boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
      }}
    >
      <Statistic
        title="พรบ."
        value={actBudget}
        formatter={(value) => formatNumber(value)}
        valueStyle={{
          fontSize: 22,
          fontWeight: 700,
          color: "#1677ff",
        }}
      />
    </Card>
  </Col>

  <Col xs={24} sm={12} md={8} lg={6}>
    <Card
      bordered={false}
      style={{
        borderRadius: 12,
        boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
      }}
    >
      <Statistic
        title="คงเหลือ"
        value={
          budgetActByYear?.[budgetYear]?.budget
            ?.management_remaining?.amount || 0
        }
        formatter={(value) => formatNumber(value)}
        valueStyle={{
          fontSize: 22,
          fontWeight: 700,
          color: "#52c41a",
        }}
      />
    </Card>
  </Col>
</Row>

      {/* ===== แถว Dashboard Summary ===== */}
      <Row gutter={[16, 16]}>
        {dashboardItems.map((item) => (
          <Col xs={24} sm={12} md={8} lg={4} key={item.title}>
            <Card
              bordered={false}
              style={{
                borderRadius: 12,
                boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
              }}
            >
              <Statistic
                title={item.title}
                value={item.value || 0}
                formatter={(value) => formatNumber(value)}
                valueStyle={{
                  fontSize: 18,
                  fontWeight: 700,
                }}
              />
            </Card>
          </Col>
        ))}
      </Row>
    </>
  );
}

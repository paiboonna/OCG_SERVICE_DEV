// src/components/SpendingSummarySection.jsx
import React, { useEffect, useState } from "react";
import { Row, Col, Spin } from "antd";
import axios from "axios";
import SpendingGaugeDualColor from "./SpendingGaugeDualColor";

export default function SpendingSummarySection({ apiUrl }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios
      .get(`${apiUrl}/budget-execution`)
      .then((res) => {
        const summary = res.data?.spending_summary?.items || [];
        setItems(summary);
      })
      .finally(() => setLoading(false));
  }, [apiUrl]);

  if (loading) return <Spin />;

  return (
    <>
      <h2 style={{ marginBottom: 16 }}>การเบิกจ่ายงบประมาณ</h2>
      <Row gutter={[16, 16]}>
        {items.map((item) => (
          <Col xs={24} md={8} key={item.id}>
            <SpendingGaugeDualColor
              title={item.expense_type_name}
              spentPercent={item.spent_percent}
              targetPercent={item.target_percent_daily}
            />
          </Col>
        ))}
      </Row>
    </>
  );
}

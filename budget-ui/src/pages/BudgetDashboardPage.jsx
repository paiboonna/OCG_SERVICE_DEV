import React from "react";
import { Typography } from "antd";

const { Title } = Typography;

export default function BudgetDashboardPage() {
  return (
    <div style={{ minHeight: 360, padding: 16 }}>
      <Title level={4} style={{ margin: 0 }}>
        Dashboard
      </Title>
    </div>
  );
}

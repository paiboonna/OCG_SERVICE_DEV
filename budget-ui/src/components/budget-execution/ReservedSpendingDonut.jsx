// src/components/budget-execution/ReservedSpendingDonut.jsx
import React from "react";
import { Typography } from "antd";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as ReTooltip,
  Legend,
} from "recharts";

const { Text } = Typography;

const fmt = (n) =>
  new Intl.NumberFormat("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n ?? 0);

const COLORS = ["#1890ff", "#52c41a", "#faad14", "#ff4d4f", "#722ed1"];

export default function ReservedSpendingDonut({ title, data }) {
  const donutData = data || [];

  return (
    <div>
      {title && (
        <Text strong style={{ display: "block", marginBottom: 8 }}>
          {title}
        </Text>
      )}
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
              label={(entry) => `${entry.name} (${fmt(entry.value)} ลบ.)`}
            >
              {donutData.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={COLORS[index % COLORS.length]}
                />
              ))}
            </Pie>
            <ReTooltip formatter={(value) => `${fmt(value)} ล้านบาท`} />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

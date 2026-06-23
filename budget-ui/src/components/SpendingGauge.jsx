// src/components/SpendingGauge.jsx
import React from "react";
import { Card } from "antd";
import {
  ResponsiveContainer,
  RadialBarChart,
  RadialBar,
  Legend,
} from "recharts";

const fmt = (n) =>
  new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2 }).format(n);

export default function SpendingGauge({ title, percent }) {
  const data = [
    {
      name: title,
      value: percent,
      fill: percent >= 100 ? "#f5222d" : percent >= 50 ? "#faad14" : "#52c41a",
    },
  ];

  return (
    <Card size="small" style={{ textAlign: "center" }}>
      <div style={{ width: "100%", height: 200 }}>
        <ResponsiveContainer>
          <RadialBarChart
            cx="50%"
            cy="50%"
            innerRadius="60%"
            outerRadius="100%"
            barSize={16}
            data={data}
            startAngle={180}
            endAngle={0}
          >
            <RadialBar minAngle={5} background dataKey="value" />
            <Legend
              layout="vertical"
              verticalAlign="middle"
              align="right"
              iconType="circle"
              formatter={() => `${fmt(percent)}%`}
            />
          </RadialBarChart>
        </ResponsiveContainer>
      </div>
      <div style={{ marginTop: -10, fontWeight: "bold" }}>{title}</div>
    </Card>
  );
}

// src/components/SpendingGaugeNoNeedle.jsx
import React from "react";
import { Card } from "antd";
import {
  ResponsiveContainer,
  RadialBarChart,
  RadialBar,
  PolarAngleAxis,
} from "recharts";

const fmt = (n) =>
  new Intl.NumberFormat("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);

export default function SpendingGaugeNoNeedle({
  title,
  spentPercent = 0,
  targetPercent = 0,
}) {
  const spent = Math.max(0, Math.min(spentPercent, 100));
  const target = Math.max(0, Math.min(targetPercent, 100));

  // สีตามสัดส่วนเบิกจ่ายเทียบกับเป้า
  const ratio = target > 0 ? spent / target : 0;
  const gaugeColor =
    ratio >= 1 ? "#52c41a" : ratio >= 0.7 ? "#faad14" : "#ff4d4f";

  // Data เฉพาะ value ของเบิกจ่าย
  const chartData = [{ name: "spent", value: spent, fill: gaugeColor }];

  return (
    <Card size="small" style={{ textAlign: "center" }}>
      <div style={{ width: "100%", height: 200 }}>
        <ResponsiveContainer>
          <RadialBarChart
            data={chartData}
            startAngle={180}
            endAngle={0}
            innerRadius="70%"
            outerRadius="100%"
          >
            <PolarAngleAxis domain={[0, 100]} tick={false} type="number" />

            {/* ส่วนที่เป็นสีเทา = 100% */}
            <RadialBar
              dataKey="value"
              background={{ fill: "#e8e8e8" }}
              clockWise={false}
              cornerRadius={10}
            />
          </RadialBarChart>
        </ResponsiveContainer>
      </div>

      <div style={{ marginTop: -10 }}>
        <strong>{title}</strong>
        <div>
          <span style={{ color: gaugeColor }}>
            เบิกจ่าย: {fmt(spent)}%
          </span>
          {" | "}
          เป้าหมาย: {fmt(target)}%
        </div>
      </div>
    </Card>
  );
}

// src/components/SpendingGaugeDualColor.jsx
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

export default function SpendingGaugeDualColor({
  title,
  spentPercent = 0,
  targetPercent = 0,
}) {
  const spent = Math.min(Math.max(spentPercent, 0), 100);
  const target = Math.min(Math.max(targetPercent, 0), 100);

  const dataTarget = [{ name: "target", value: target, fill: "#40a9ff" }];
  const dataSpent = [{ name: "spent", value: spent, fill: "#ff4d4f" }];

  return (
    <Card size="small" style={{ textAlign: "center" }}>
      <div style={{ width: "100%", height: 200 }}>
        <ResponsiveContainer>
          <RadialBarChart
            startAngle={180}
            endAngle={0}
            innerRadius="65%"
            outerRadius="100%"
          >
            <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />

            {/* TARGET – ฟ้า */}
            <RadialBar
              data={dataTarget}
              dataKey="value"
              clockWise={false}
              cornerRadius={8}
              fill="#40a9ff"
            />

            {/* SPENT – แดง */}
            <RadialBar
              data={dataSpent}
              dataKey="value"
              clockWise={false}
              cornerRadius={8}
              fill="#ff4d4f"
            />
          </RadialBarChart>
        </ResponsiveContainer>
      </div>

      <strong>{title}</strong>
      <div style={{ marginTop: 6 }}>
        <span style={{ color: "#ff4d4f", fontWeight: 600 }}>
          เบิกจ่าย: {fmt(spent)}%
        </span>{" "}
        |{" "}
        <span style={{ color: "#40a9ff" }}>
          เป้าหมาย: {fmt(target)}%
        </span>
      </div>
    </Card>
  );
}

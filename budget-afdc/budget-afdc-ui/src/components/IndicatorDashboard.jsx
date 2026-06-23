// src/components/IndicatorDashboard.jsx
import React, { useMemo, useState } from "react";
import { Card, Typography, Progress, Radio, Empty } from "antd";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const { Title, Text } = Typography;

// 🎨 สีประจำ "มิติตัวชี้วัด"
const DIM_COLORS = {
  "มิติที่ 1": "#4472C4",
  "มิติที่ 2": "#ED7D31",
  "มิติที่ 3": "#A5A5A5",
  "มิติที่ 4": "#FFC000",
};

// ✅ รอบที่ใช้ในหน้า Dashboard ให้ใช้มาตรฐานเดียวกันเสมอ
// ปี 2568: 2,3,4
// ปี 2569: 101,102,103 → แปลงเป็น 2,3,4 จากหน้าหลักแล้ว
const CYCLE_LABEL_MAP = {
  2: "รอบ 6 เดือน",
  3: "รอบ 9 เดือน",
  4: "รอบ 12 เดือน",
};

const normalizeCycle = (cycle) => {
  const c = Number(cycle);
  if (c === 101) return 2;
  if (c === 102) return 3;
  if (c === 103) return 4;
  return c;
};

const getCycleFromText = (value) => {
  const text = String(value ?? "");
  if (text.includes("6")) return 2;
  if (text.includes("9")) return 3;
  if (text.includes("12")) return 4;
  return normalizeCycle(value);
};

export default function IndicatorDashboard({
  loading = false,
  chartData = [],
  chartSeries = [],
  gaugeData = [],
}) {
  // ✅ default เป็นรอบ 6 เดือน
  const [selectedCycle, setSelectedCycle] = useState(2);

  const safeChartData = Array.isArray(chartData) ? chartData : [];
  const safeChartSeries = Array.isArray(chartSeries) ? chartSeries : [];
  const safeGaugeData = Array.isArray(gaugeData) ? gaugeData : [];

  // ✅ เตรียมข้อมูล Gauge ให้รองรับ cycle 101/102/103 ด้วย
  const normalizedGaugeData = useMemo(() => {
    return safeGaugeData.map((g) => {
      const cycle = normalizeCycle(g?.cycle);
      return {
        ...g,
        cycle,
        label: g?.label || CYCLE_LABEL_MAP[cycle] || "คะแนนเฉลี่ย",
        value: Number(g?.value || 0),
      };
    });
  }, [safeGaugeData]);

  const selectedGauge = useMemo(() => {
    return (
      normalizedGaugeData.find((g) => g.cycle === selectedCycle) || {
        cycle: selectedCycle,
        label: CYCLE_LABEL_MAP[selectedCycle],
        value: 0,
      }
    );
  }, [normalizedGaugeData, selectedCycle]);

  // ✅ หา row ของ Bar/Donut ตามรอบที่เลือกเท่านั้น
  // ไม่ fallback ไปแถวแรก เพราะจะทำให้กดรอบ 9/12 แต่ Donut ยังแสดงรอบ 6
  const cycleRow = useMemo(() => {
    return (
      safeChartData.find((row) => getCycleFromText(row?.cycle) === selectedCycle) || {
        cycle: CYCLE_LABEL_MAP[selectedCycle],
      }
    );
  }, [safeChartData, selectedCycle]);

  // ✅ Donut ผลการประเมินแยกตามมิติ ต้องอิง selectedCycle
  const donutData = useMemo(() => {
    return safeChartSeries
      .map((key) => ({
        name: key,
        value: Number(cycleRow?.[key] || 0),
      }))
      .filter((item) => item.value > 0);
  }, [safeChartSeries, cycleRow]);

  const donutTotal = useMemo(() => {
    return donutData.reduce((sum, item) => sum + item.value, 0);
  }, [donutData]);

  if (!safeChartData.length) {
    return (
      <Card loading={loading}>
        <Empty description="ไม่มีข้อมูลสำหรับแสดงรายงานการประเมินผล" />
      </Card>
    );
  }

  return (
    <Card loading={loading}>
      <Title level={5} style={{ textAlign: "center", marginBottom: 8 }}>
        แผนภูมิสรุปผลการปฏิบัติราชการตามรอบการประเมิน
      </Title>

      <div
        style={{
          width: "100%",
          minHeight: 240,
          display: "flex",
          gap: 16,
          flexWrap: "wrap",
          alignItems: "stretch",
          justifyContent: "center",
        }}
      >
        {/* 🔹 ซ้าย: Bar Chart */}
        <div style={{ flex: "0 0 360px", height: 220 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={safeChartData}
              margin={{ top: 5, right: 5, left: -15, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="cycle" tick={{ fontSize: 10 }} tickMargin={4} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 10, paddingTop: 2 }} />
              {safeChartSeries.map((key) => (
                <Bar
                  key={key}
                  dataKey={key}
                  barSize={14}
                  radius={[3, 3, 0, 0]}
                  fill={DIM_COLORS[key] || "#8884d8"}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* 🔹 กลาง: Gauge */}
        <div
          style={{
            flex: "0 0 300px",
            minWidth: 280,
            height: 240,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            borderLeft: "1px solid #eee",
            borderRight: "1px solid #eee",
            padding: "0 12px",
          }}
        >
          <div style={{ marginBottom: 8, textAlign: "center" }}>
            <Title level={5} style={{ textAlign: "center", marginBottom: 4 }}>
              รายงานการประเมินผล
            </Title>

            <div style={{ marginBottom: 6, fontSize: 12 }}>
              เลือกรอบการประเมิน
            </div>

            <Radio.Group
              size="small"
              value={selectedCycle}
              onChange={(e) => setSelectedCycle(e.target.value)}
            >
              <Radio.Button value={2}>รอบ 6 เดือน</Radio.Button>
              <Radio.Button value={3}>รอบ 9 เดือน</Radio.Button>
              <Radio.Button value={4}>รอบ 12 เดือน</Radio.Button>
            </Radio.Group>
          </div>

          <Progress
            type="dashboard"
            percent={Number(Number(selectedGauge?.value || 0).toFixed(2))}
            size={145}
            strokeWidth={10}
          />

          <div style={{ fontSize: 12, marginTop: 4 }}>
            {selectedGauge?.label || CYCLE_LABEL_MAP[selectedCycle]}
          </div>

          <div style={{ fontSize: 11, color: "#888" }}>
            คะแนนเฉลี่ย {Number(selectedGauge?.value || 0).toFixed(2)}
          </div>
        </div>

        {/* 🔹 ขวา: Donut ตามรอบที่เลือก */}
        <div style={{ flex: "0 0 280px", minWidth: 260, height: 220 }}>
          <Title level={5} style={{ textAlign: "center", marginBottom: 4 }}>
            <br />
          </Title>

          <div style={{ marginBottom: 6, fontSize: 12, textAlign: "center" }}>
            ผลการประเมินแยกตามมิติ
          </div>

          {donutData.length ? (
            <ResponsiveContainer width="100%" height={190}>
              <PieChart>
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Pie
                  data={donutData}
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={72}
                  dataKey="value"
                >
                  {donutData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={DIM_COLORS[entry.name] || "#8884d8"}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value, name) => [
                    `${Number(value || 0).toFixed(2)}%`,
                    name,
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div
              style={{
                height: 190,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="ไม่มีข้อมูลในรอบนี้"
              />
            </div>
          )}

          <div style={{ textAlign: "center", marginTop: -6 }}>
            <Text type="secondary" style={{ fontSize: 11 }}>
              รอบที่เลือก: {CYCLE_LABEL_MAP[selectedCycle]}
            </Text>
            {donutTotal > 0 && (
              <>
                <br />
                <Text type="secondary" style={{ fontSize: 11 }}>
                  รวมค่าทุกมิติ {donutTotal.toFixed(2)}
                </Text>
              </>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

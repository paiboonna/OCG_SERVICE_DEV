// src/components/budget-calendar/TimelineSection.jsx
import React, { useMemo, useState, useEffect } from "react";
import { Card, Table, Tag, Typography, Space, Progress, Select } from "antd";

const { Text } = Typography;

function parseDate(str) {
  if (!str) return null;
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

function diffInDaysInclusive(start, end) {
  const s = parseDate(start);
  const e = parseDate(end);
  if (!s || !e) return null;
  const ms = e.getTime() - s.getTime();
  // +1 เพื่อให้นับรวมวันสิ้นสุด
  return Math.floor(ms / (1000 * 60 * 60 * 24)) + 1;
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function statusColor(code) {
  switch (code) {
    case "PLANNED":
      return "blue";
    case "IN_PROGRESS":
      return "orange";
    case "DONE":
      return "green";
    case "DELAYED":
      return "red";
    default:
      return "default";
  }
}

function statusLabel(code) {
  switch (code) {
    case "PLANNED":
      return "วางแผน";
    case "IN_PROGRESS":
      return "กำลังดำเนินการ";
    case "DONE":
      return "แล้วเสร็จ";
    case "DELAYED":
      return "ล่าช้า";
    default:
      return code || "-";
  }
}

export default function TimelineSection({
  year,
  loading,
  tableData = [], // ควรเป็นรายการ events ที่ถูกกรองแล้ว (จาก BudgetCalendar.jsx)
}) {
  // ✅ page control
  const [pageSize, setPageSize] = useState(10);
  const [current, setCurrent] = useState(1);

  // ถ้าข้อมูล/ปีเปลี่ยน → กลับหน้า 1
  useEffect(() => {
    setCurrent(1);
  }, [year, tableData?.length]);

  // ✅ เรียงตาม PHASE_SEQ
  const sorted = useMemo(() => {
    const arr = Array.isArray(tableData) ? [...tableData] : [];
    return arr.sort((a, b) => (a.PHASE_SEQ || 0) - (b.PHASE_SEQ || 0));
  }, [tableData]);

  // ✅ หา min/max เพื่อทำ “ระยะเวลาเชิงเวลา”
  const { minDate, maxDate, totalDays } = useMemo(() => {
    const dates = sorted
      .map((e) => [parseDate(e.START_DATE), parseDate(e.END_DATE)])
      .flat()
      .filter(Boolean);

    if (!dates.length) return { minDate: null, maxDate: null, totalDays: 0 };

    const min = new Date(Math.min(...dates.map((d) => d.getTime())));
    const max = new Date(Math.max(...dates.map((d) => d.getTime())));
    const ms = max.getTime() - min.getTime();
    const days = Math.max(1, Math.floor(ms / (1000 * 60 * 60 * 24)) + 1);

    return { minDate: min, maxDate: max, totalDays: days };
  }, [sorted]);

  // ✅ สร้างคอลัมน์
  const columns = useMemo(
    () => [
      {
        title: "ลำดับ",
        width: 70,
        align: "center",
        render: (_, __, idx) => idx + 1 + (current - 1) * pageSize,
      },
      {
        title: "PHASE_SEQ",
        dataIndex: "PHASE_SEQ",
        width: 110,
        align: "center",
        sorter: (a, b) => (a.PHASE_SEQ || 0) - (b.PHASE_SEQ || 0),
      },
      {
        title: "ชื่อขั้นตอน",
        dataIndex: "PHASE_NAME",
        ellipsis: true,
      },
      {
        title: "ช่วงเวลา",
        width: 220,
        render: (_, r) => (
          <Text>
            {r.START_DATE || "-"} — {r.END_DATE || "-"}
          </Text>
        ),
      },
      {
        title: "หน่วยงานรับผิดชอบ",
        width: 220,
        render: (_, r) => (
          <Space direction="vertical" size={0}>
            <Text>{r.ORG_NAME || "-"}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {r.RESPONSIBLE_UNIT_NAME || "-"}
            </Text>
          </Space>
        ),
      },
      {
        title: "สถานะ",
        dataIndex: "STATUS_CODE",
        width: 130,
        align: "center",
        render: (code) => <Tag color={statusColor(code)}>{statusLabel(code)}</Tag>,
      },
      {
        title: "ระยะเวลา (วัน)",
        width: 120,
        align: "center",
        render: (_, r) => {
          const d = diffInDaysInclusive(r.START_DATE, r.END_DATE);
          return <Text>{d != null ? d : "-"}</Text>;
        },
      },
      {
        title: "ระยะเวลาเชิงเวลา",
        width: 260,
        render: (_, r) => {
          if (!minDate || !maxDate || !totalDays) return "-";

          const s = parseDate(r.START_DATE);
          const e = parseDate(r.END_DATE);
          if (!s || !e) return "-";

          const offsetDays = Math.floor((s.getTime() - minDate.getTime()) / (1000 * 60 * 60 * 24));
          const spanDays = Math.max(1, diffInDaysInclusive(r.START_DATE, r.END_DATE) || 1);

          // แปลงเป็น %
          const leftPct = clamp((offsetDays / totalDays) * 100, 0, 100);
          const widthPct = clamp((spanDays / totalDays) * 100, 0, 100);

          // แสดงเป็น bar แบบง่าย (ไม่ล็อกสี)
          return (
            <div
              style={{
                position: "relative",
                height: 16,
                background: "#fafafa",
                border: "1px solid #f0f0f0",
                borderRadius: 999,
                overflow: "hidden",
              }}
              title={`เริ่มหลังจากจุดเริ่มต้นรวม ${offsetDays} วัน | กินเวลา ${spanDays} วัน`}
            >
              <div
                style={{
                  position: "absolute",
                  left: `${leftPct}%`,
                  width: `${widthPct}%`,
                  top: 0,
                  bottom: 0,
                  background: "rgba(24, 144, 255, 0.55)",
                  borderRadius: 999,
                }}
              />
            </div>
          );
        },
      },
    ],
    [current, pageSize, minDate, maxDate, totalDays]
  );

  // ✅ pagination + เลือก pageSize
  const pageSizeOptions = [10, 15, 20, 30, 50];

  return (
    <div style={{ padding: 16, paddingTop: 8 }}>
      <Card
        title={`สรุปขั้นตอนงบประมาณ ปี ${year} (เรียงตาม PHASE_SEQ)`}
        extra={
          <Space>
            <Text type="secondary">แสดงต่อหน้า:</Text>
            <Select
              size="small"
              value={pageSize}
              style={{ width: 90 }}
              options={pageSizeOptions.map((n) => ({ value: n, label: `${n}` }))}
              onChange={(n) => {
                setPageSize(n);
                setCurrent(1);
              }}
            />
          </Space>
        }
        bodyStyle={{ padding: 16 }}
      >
        <Table
          loading={loading}
          columns={columns}
          dataSource={sorted.map((r, idx) => ({
            key: r.EVENT_ID || `${r.PHASE_SEQ}-${idx}`,
            ...r,
          }))}
          pagination={{
            current,
            pageSize,
            total: sorted.length,
            onChange: (p) => setCurrent(p),
            showSizeChanger: false,
            showTotal: (t, range) => `แสดง ${range[0]}-${range[1]} จากทั้งหมด ${t} รายการ`,
          }}
          bordered
          size="small"
        />

        {minDate && maxDate && (
          <div style={{ marginTop: 8 }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              ช่วงเวลาอ้างอิงของ timeline:{" "}
              {minDate.toISOString().slice(0, 10)} — {maxDate.toISOString().slice(0, 10)}
            </Text>
          </div>
        )}
      </Card>
    </div>
  );
}

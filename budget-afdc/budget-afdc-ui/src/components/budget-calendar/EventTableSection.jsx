// src/components/budget-calendar/EventTableSection.jsx
import React from "react";
import { Table, Tag, Typography } from "antd";
import { statusColorMap, statusLabelMap } from "../../pages/BudgetCalendar";

const { Text } = Typography;

export default function EventTableSection({
  events = [],
  loading = false,
  statusColorMap,
  statusLabelMap,
  onEventClick,
}) {
  const columns = [
    {
      title: "รหัส",
      dataIndex: "EVENT_ID",
      key: "EVENT_ID",
      width: 120,
      render: (v, row) => (
        <a onClick={() => onEventClick(row.EVENT_ID)}>{v}</a>
      ),
    },
    {
      title: "ขั้นตอน",
      dataIndex: "PHASE_NAME",
      key: "PHASE_NAME",
      width: 250,
      render: (v) => <Text strong>{v}</Text>,
    },
    {
      title: "กลุ่มขั้นตอน",
      dataIndex: "PHASE_GROUP",
      key: "PHASE_GROUP",
      width: 200,
    },
    {
      title: "วันที่เริ่ม",
      dataIndex: "START_DATE",
      key: "START_DATE",
      width: 140,
    },
    {
      title: "วันที่สิ้นสุด",
      dataIndex: "END_DATE",
      key: "END_DATE",
      width: 140,
    },
    {
      title: "สถานะ",
      dataIndex: "STATUS_CODE",
      key: "STATUS_CODE",
      width: 140,
      render: (status) => (
        <Tag color={statusColorMap[status] || "default"}>
          {statusLabelMap[status] || status}
        </Tag>
      ),
    },
    {
      title: "หน่วยงาน",
      key: "ORG_ID",
      width: 160,
      render: (row) => (
        <div>
          <Text>{row.ORG_NAME ?? "-"}</Text>
        </div>
      ),
    },
    {
      title: "หน่วยรับผิดชอบ",
      key: "RESPONSIBLE_UNIT_ID",
      width: 180,
      render: (row) => (
        <div>
          <Text>{row.UNIT_NAME ?? "-"}</Text>
        </div>
      ),
    },
  ];

  return (
    <div style={{ marginTop: 24 }}>
      <Typography.Title level={4}>ตารางรายการกิจกรรม</Typography.Title>

      <Table
        rowKey="EVENT_ID"
        columns={columns}
        dataSource={events}
        loading={loading}
        pagination={{ pageSize: 10 }}
        size="small"
        bordered
      />
    </div>
  );
}

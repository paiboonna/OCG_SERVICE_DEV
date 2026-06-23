import React, { useMemo } from "react";
import { Card, Table, Typography } from "antd";

const { Text } = Typography;

// แสดงจุดสีในคอลัมน์รอบการประเมิน
function renderResultDot(result) {
  if (!result) return null;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <span
        style={{
          width: 14,
          height: 14,
          borderRadius: "50%",
          background: result.RESULT_STATUS_COLOR || "#d9d9d9",
          display: "inline-block",
        }}
      />
      <span style={{ fontSize: 12 }}>{result.RESULT_CAL ?? "-"}</span>
    </div>
  );
}

export default function IndicatorTable({ loading, rows, dimRowSpan }) {
  const columns = useMemo(
    () => [
      {
        title: "มิติ",
        dataIndex: "dimensionName",
        width: 100,
        align: "center",
        className: "cell-top-center",
        render: (text, record, index) => {
          const obj = {
            children: text,
            props: {},
          };
          obj.props.rowSpan = dimRowSpan[index] ?? 0;
          return obj;
        },
      },
      {
        title: "รูปแบบตัวชี้วัด",
        dataIndex: "headerTypeName",
        width: 160,
        align: "center",
      },
      {
        title: "รหัส",
        dataIndex: "indCode",
        width: 90,
        align: "center",
      },
      {
        title: "ชื่อตัวชี้วัด",
        dataIndex: "indName",
        width: 400,
      },
      ,
      {
        title: "น้ำหนัก (ร้อยละ)",
        dataIndex: "weight",
        width: 110,
        align: "center",
      }
      ,
      {
        title: "รอบการประเมิน",
        children: [
          {
            title: "6",
            dataIndex: "r6",
            width: 90,
            align: "center",
            render: renderResultDot,
          },
          {
            title: "9",
            dataIndex: "r9",
            width: 90,
            align: "center",
            render: renderResultDot,
          },
          {
            title: "12",
            dataIndex: "r12",
            width: 90,
            align: "center",
            render: renderResultDot,
          },
        ],
      },
      {
        title: "สถานะ",
        dataIndex: "statusText",
        width: 100,
        render: (val) =>
          val ? <Text></Text> : <Text type="secondary">-</Text>,
      },
      {
        title: "หน่วยงาน",
        dataIndex: "orgName",
        width: 140,
        align: "center",
      },
    ],
    [dimRowSpan]
  );

  return (
    <Card>
      <Table
        size="small"
        bordered
        loading={loading}
        columns={columns}
        dataSource={rows}
        pagination={false}
        scroll={{ x: 1000 }}
      />

      {/* Legend สี */}
      <div
        style={{
          marginTop: 24,
          display: "flex",
          gap: 32,
          alignItems: "center",
          fontSize: 13,
        }}
      >
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span
            style={{
              width: 12,
              height: 12,
              borderRadius: "50%",
              background: "#FF0000",
              display: "inline-block",
            }}
          />
          <span>ร้อยละ 0-49</span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span
            style={{
              width: 12,
              height: 12,
              borderRadius: "50%",
              background: "#FFC000",
              display: "inline-block",
            }}
          />
          <span>ร้อยละ 50-74</span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span
            style={{
              width: 12,
              height: 12,
              borderRadius: "50%",
              background: "#92D050",
              display: "inline-block",
            }}
          />
          <span>ร้อยละ 75.00-75.99</span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span
            style={{
              width: 12,
              height: 12,
              borderRadius: "50%",
              background: "#006400",
              display: "inline-block",
            }}
          />
          <span>ร้อยละ 76-100</span>
        </div>
      </div>
    </Card>
  );
}

// src/components/BudgetControls.jsx
import React from "react";
import { Row, Col, Input, Select, Space, Typography } from "antd";

const { Text } = Typography;

export default function BudgetControls({
  q,
  setQ,
  pageSize,
  setPageSize,
  setCurrent,
}) {
  return (
    <Row gutter={[12, 12]} align="middle">
      <Col xs={24}>
        <div
          style={{
            display: "flex",
            gap: 12,
            alignItems: "center",
          }}
        >
          {/* ช่องค้นหารายการ */}
          <Input.Search
            allowClear
            placeholder="ค้นหารหัสงบ / ชื่อรายการ"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setCurrent(1);
            }}
            onSearch={(value) => {
              setQ(value);
              setCurrent(1);
            }}
            style={{ flex: 1 }}
          />

          {/* แสดงต่อหน้า ด้านขวาสุด */}
          <Space align="center">
            <Text type="secondary">แสดงต่อหน้า:</Text>
            <Select
              value={pageSize}
              onChange={(value) => {
                setPageSize(value);
                setCurrent(1);
              }}
              options={[
                { value: 10, label: "10" },
                { value: 20, label: "20" },
                { value: 50, label: "50" },
                { value: 100, label: "100" },
              ]}
              style={{ width: 100 }}
            />
          </Space>
        </div>
      </Col>
    </Row>
  );
}

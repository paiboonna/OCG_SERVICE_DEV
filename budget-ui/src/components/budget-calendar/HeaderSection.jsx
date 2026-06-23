// src/components/budget-calendar/HeaderSection.jsx
import React from "react";
import { Row, Col, Select, Typography, Space } from "antd";

const { Title, Text } = Typography;

/**
 * ส่วนหัวของหน้า ปฏิทินงบประมาณ
 * - ชื่อระบบ
 * - คำอธิบายสั้น ๆ
 * - ตัวเลือกปีงบประมาณ
 */
export default function HeaderSection({ year, yearOptions, onYearChange }) {
  return (
    <Space
      direction="vertical"
      size="large"
      style={{ display: "flex", padding: 16, paddingBottom: 0 }}
    >
      <Row align="middle" justify="space-between" gutter={[12, 12]}>
        <Col>
          <Space direction="vertical" size={0}>
            <Title level={4} style={{ margin: 0 }}>
              ปฏิทินตารางปฏิบัติงาน สปช.ทหาร
            </Title>
            <Text type="secondary">
              ภาพรวมตารางการปฏิบัติงานด้านงบประมาณผ่าน Dashboard และปฏิทิน
            </Text>
          </Space>
        </Col>
        <Col>
          <Space wrap>
            <Space size={4} align="center">
              <Text type="secondary">ปีงบประมาณ:</Text>
              <Select
                style={{ minWidth: 140 }}
                options={yearOptions}
                value={year}
                onChange={onYearChange}
                placeholder="เลือกปีงบประมาณ"
              />
            </Space>
          </Space>
        </Col>
      </Row>
    </Space>
  );
}

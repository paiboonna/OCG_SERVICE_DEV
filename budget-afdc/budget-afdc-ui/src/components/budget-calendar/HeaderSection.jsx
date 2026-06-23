import React from "react";
import { Col, Row, Space, Typography } from "antd";

const { Title, Text } = Typography;

export default function HeaderSection({ year }) {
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
              ปฏิทินตารางปฏิบัติงาน
            </Title>
            <Text type="secondary">ปีงบประมาณ {year}</Text>
          </Space>
        </Col>
      </Row>
    </Space>
  );
}

import React, { useMemo } from "react";
import { Row, Col, Card, Statistic, Badge, Typography, Space, List, Collapse, Tag } from "antd";

const { Text } = Typography;

const STATUS_LABEL_TH = {
  PLANNED: "แผนงาน",
  DONE: "แล้วเสร็จ",
  DELAYED: "ล้าช้า",
};

const STATUS_COLOR = {
  PLANNED: "#1677ff",
  DONE: "#52c41a",
  DELAYED: "#f5222d",
};

export default function SummarySection({
  loading,
  summaryStats,
  spotlightSource, // ✅ ใหม่
  decoratedRawEvents, // ✅ ของเก่า (fallback)
}) {
  // ✅ ใช้ข้อมูลหลังกรองเป็นหลัก + ตัด PHASE_GROUP = "ไม่ระบุ"
  // ✅ และคุมให้เหลือเฉพาะ 3 สถานะ: PLANNED / DONE / DELAYED
  const source = useMemo(() => {
    const arr = spotlightSource ?? decoratedRawEvents ?? [];
    return arr
      .filter((e) => e.PHASE_GROUP && e.PHASE_GROUP !== "ไม่ระบุ")
      .filter((e) => ["PLANNED", "DONE", "DELAYED"].includes(String(e.STATUS_CODE || "").trim()));
  }, [spotlightSource, decoratedRawEvents]);

  // ✅ คำนวณ Summary ใหม่จาก source ที่กรองแล้ว
  const filteredSummary = useMemo(() => {
    const total = source.length;

    const planned = source.filter((e) => e.STATUS_CODE === "PLANNED").length;
    const done = source.filter((e) => e.STATUS_CODE === "DONE").length;
    const delayed = source.filter((e) => e.STATUS_CODE === "DELAYED").length;

    const donePercent = total > 0 ? Math.round((done / total) * 100) : 0;

    return { total, planned, done, delayed, donePercent };
  }, [source]);

  // (คงไว้) Spotlight ตาม time flag แต่จะได้เฉพาะ 3 สถานะตามที่กรองแล้ว
  const currentEvents = useMemo(() => source.filter((e) => e._timeFlag === "current"), [source]);
  const upcomingEvents = useMemo(() => source.filter((e) => e._timeFlag === "upcoming"), [source]);
  const spotlightEvents = useMemo(() => [...currentEvents, ...upcomingEvents], [currentEvents, upcomingEvents]);

  const currentCount = currentEvents.length;
  const upcomingCount = upcomingEvents.length;

  return (
    <Space direction="vertical" size="middle" style={{ width: "100%" }}>
      <Row gutter={[16, 16]}>
        <Col xs={24} md={6}>
          <Card size="small" loading={loading}>
            <Statistic title="จำนวนขั้นตอนทั้งหมด" value={filteredSummary.total} />
          </Card>
        </Col>

        <Col xs={24} md={6}>
          <Card size="small" loading={loading}>
            <Statistic
              title="แผนงาน"
              value={filteredSummary.planned}
              valueStyle={{ color: STATUS_COLOR.PLANNED }}
            />
          </Card>
        </Col>

        <Col xs={24} md={6}>
          <Card size="small" loading={loading}>
            <Statistic
              title="แล้วเสร็จ"
              value={filteredSummary.done}
              suffix={filteredSummary.total > 0 ? `(${filteredSummary.donePercent}%)` : undefined}
              valueStyle={{ color: STATUS_COLOR.DONE }}
            />
          </Card>
        </Col>

        <Col xs={24} md={6}>
          <Card size="small" loading={loading}>
            <Statistic
              title="ล้าช้า"
              value={filteredSummary.delayed}
              valueStyle={{ color: STATUS_COLOR.DELAYED }}
            />
          </Card>
        </Col>
      </Row>

      <Row>
        <Col span={24}>
          <Card size="small" loading={loading}>
            <Space wrap>
              <Badge color="#f5222d" text={`อยู่ในช่วงปัจจุบัน: ${currentCount} ขั้นตอน`} />
              <Badge color="#faad14" text={`ใกล้ถึงกำหนด (ภายใน 30 วัน): ${upcomingCount} ขั้นตอน`} />
              <Text type="secondary">* แสดงเฉพาะสถานะ: แผนงาน / แล้วเสร็จ / ล้าช้า (ไม่รวม “ไม่ระบุ”)</Text>
            </Space>
          </Card>
        </Col>
      </Row>

      {spotlightEvents.length > 0 && (
        <Row>
          <Col span={24}>
            <Collapse
              defaultActiveKey={["spotlight"]}
              expandIconPosition="end"
              items={[
                {
                  key: "spotlight",
                  label: "รายละเอียดขั้นตอน (ปัจจุบัน + ใกล้ถึงกำหนด)",
                  children: (
                    <List
                      dataSource={spotlightEvents}
                      pagination={{ pageSize: 5, size: "small" }}
                      renderItem={(item) => (
                        <List.Item>
                          <Space direction="vertical" style={{ width: "100%" }}>
                            <Space wrap>
                              {/* time flag */}
                              {item._timeFlag === "current" && <Badge color="#f5222d" text="อยู่ในช่วงปัจจุบัน" />}
                              {item._timeFlag === "upcoming" && <Badge color="#faad14" text="ใกล้ถึงกำหนด" />}

                              {/* status (เหลือ 3 สถานะเท่านั้น) */}
                              <Tag color={STATUS_COLOR[item.STATUS_CODE]}>
                                {STATUS_LABEL_TH[item.STATUS_CODE] || item.STATUS_CODE}
                              </Tag>

                              <Text strong>{item.PHASE_NAME}</Text>
                            </Space>

                            <Space size="small" wrap style={{ fontSize: 12, color: "#666" }}>
                              {item.RESPONSIBLE_UNIT_NAME && (
                                <span>หน่วยรับผิดชอบ: {item.RESPONSIBLE_UNIT_NAME}</span>
                              )}
                              {item.START_DATE && item.END_DATE && (
                                <span>ช่วงเวลา: {item.START_DATE} - {item.END_DATE}</span>
                              )}
                              {item.ORG_NAME && <span>หน่วยงาน: {item.ORG_NAME}</span>}
                            </Space>
                          </Space>
                        </List.Item>
                      )}
                    />
                  ),
                },
              ]}
            />
          </Col>
        </Row>
      )}
    </Space>
  );
}

import React, { useEffect, useMemo, useState } from "react";
import { Calendar, Card, Typography, Space, Button, message, Modal } from "antd";
import dayjs from "dayjs";
import DutyManage from "./DutyManage";
import { dutyListDays, dutyMeta } from "../services/dutyService";

const { Title, Text } = Typography;

export default function DutyCalendar() {
  const [value, setValue] = useState(dayjs());
  const [loading, setLoading] = useState(false);

  // meta
  const [dutyTypes, setDutyTypes] = useState([]);
  const [locations, setLocations] = useState([]);

  // days data
  const [days, setDays] = useState([]);

  // modal
  const [manageOpen, setManageOpen] = useState(false);

  const monthKey = useMemo(() => value.format("YYYY-MM"), [value]);

  const dutyTypeName = useMemo(() => {
    const m = new Map();
    for (const d of dutyTypes) m.set(d.code, d.name);
    return (code) => m.get(code) || code || "เวร";
  }, [dutyTypes]);

  // แสดงปฏิทินรวมทุกสถานที่ (ถ้าต้องการกรอง location ค่อยเพิ่ม select ภายหลัง)
  async function load() {
    setLoading(true);
    try {
      const meta = await dutyMeta();
      setDutyTypes(meta?.dutyTypes || []);
      setLocations(meta?.locations || []);

      // ดึงเวรทั้งเดือน “ทุก location”
      // (ถ้าคุณอยากให้เลือกสถานที่ก่อน ค่อยส่ง locationCode เข้า dutyListDays)
      const r = await dutyListDays(monthKey, "");
      if (!r?.ok) throw new Error(r?.message || "โหลดข้อมูลไม่สำเร็จ");
      setDays(r.days || []);
    } catch (e) {
      message.error(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthKey]);

  const locationMap = useMemo(() => {
    const m = new Map();
    for (const l of locations) m.set(l.code, l);
    return m;
  }, [locations]);

  // map date -> list of “display lines”
  const mapByDate = useMemo(() => {
    const m = new Map();
    for (const d of days) {
      const k = String(d.date || "");
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(d);
    }
    return m;
  }, [days]);

  const cellRender = (current) => {
    const dateKey = current.format("YYYY-MM-DD");
    const dayDocs = mapByDate.get(dateKey) || [];
    if (!dayDocs.length) return null;

    // flatten เป็นบรรทัด: [สถานที่] หน้าที่: คน...
    const lines = [];
    for (const doc of dayDocs) {
      const loc = locationMap.get(doc.locationCode);
      const locLabel = loc?.shortName || loc?.name || doc.locationCode || "-";

      const roles = Array.isArray(doc.roles) ? doc.roles : [];
      for (const r of roles) {
        const roleName = dutyTypeName(r.dutyTypeCode);
        const assignees = Array.isArray(r.assignees) ? r.assignees : [];
        const names = assignees.map((a) => a.person || a.username || "-").filter(Boolean);

        if (names.length) {
          lines.push(`[${locLabel}] ${roleName}: ${names.join(", ")}`);
        } else {
          lines.push(`[${locLabel}] ${roleName}`);
        }
      }
    }

    const MAX_SHOW = 3;

    return (
      <div style={{ paddingRight: 4 }}>
        {lines.slice(0, MAX_SHOW).map((txt, idx) => (
          <div
            key={`${dateKey}_${idx}`}
            style={{
              fontSize: 12,
              lineHeight: "16px",
              marginBottom: 2,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
            title={txt}
          >
            {txt}
          </div>
        ))}

        {lines.length > MAX_SHOW && (
          <div style={{ fontSize: 11, color: "#888" }}>+{lines.length - MAX_SHOW} รายการ</div>
        )}
      </div>
    );
  };

  return (
    <>
      <Card
        title={
          <Space align="center" style={{ width: "100%", justifyContent: "space-between" }}>
            <div>
              <Title level={4} style={{ margin: 0 }}>
                ตารางเวร
              </Title>
              <Text type="secondary">เดือน {monthKey}</Text>
            </div>
            <Space>
              <Button onClick={load} loading={loading}>
                รีเฟรช
              </Button>
              <Button type="primary" onClick={() => setManageOpen(true)}>
                จัดการเวร
              </Button>
            </Space>
          </Space>
        }
        bodyStyle={{ paddingTop: 8 }}
      >
        <Calendar value={value} onSelect={setValue} onPanelChange={setValue} cellRender={cellRender} />
      </Card>

      <Modal
        open={manageOpen}
        title="จัดการเวร"
        onCancel={() => setManageOpen(false)}
        footer={null}
        width="95vw"
        style={{ top: 16 }}
        destroyOnClose
      >
        <DutyManage
          mode="modal"
          initialMonth={monthKey}
          onClose={() => setManageOpen(false)}
          onSaved={() => load()}
        />
      </Modal>
    </>
  );
}

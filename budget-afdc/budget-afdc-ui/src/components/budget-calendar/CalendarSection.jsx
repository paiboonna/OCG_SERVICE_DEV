// src/components/budget-calendar/CalendarSection.jsx
import React, { useMemo, useCallback } from "react";
import { Card, Typography, Button, Space, Input, Tooltip } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin from "@fullcalendar/interaction";

const { Text } = Typography;

// ✅ สีตามสถานะ (fallback)
function getStatusColor(status) {
  switch (status) {
    case "DELAYED":
      return "#ff4d4f"; // แดง
    case "IN_PROGRESS":
      return "#faad14"; // เหลือง/ส้ม
    case "DONE":
      return "#52c41a"; // เขียว
    case "PLANNED":
    default:
      return "#1677ff"; // น้ำเงิน
  }
}

export default function CalendarSection({
  year,
  selectedYear,
  calendarEvents,
  keyword,
  setKeyword,
  onEventClick,
  onAddEventClick,
  onDateClick,
}) {
  // ✅ ทำให้แน่ใจว่าเป็น array เสมอ
  const events = useMemo(() => (Array.isArray(calendarEvents) ? calendarEvents : []), [calendarEvents]);

  // ✅ ใส่สีให้ event แบบ "กันพลาด" (ไม่ต้องพึ่ง mapping จากหน้าแม่)
  const eventDidMount = (info) => {
    const el = info.el;
    const ext = info.event.extendedProps || {};

    // 1) ใช้สีที่กำหนดเองก่อน
    const customColor =
      ext.EVENT_COLOR ||
      ext.eventColor ||
      info.event.backgroundColor ||
      info.event.borderColor ||
      null;

    // 2) ถ้าไม่มี ให้ใช้สีตามสถานะ
    const status = ext.STATUS_CODE || ext.status || null;
    const fallbackColor = getStatusColor(status);

    const color = customColor || fallbackColor;

    // FullCalendar บาง view จะใช้ style ต่างกัน จัดให้ครบ
    // - dayGrid: .fc-event-main / background
    // - list: จุดสีด้านซ้าย
    el.style.borderColor = color;
    el.style.backgroundColor = color;
    el.style.setProperty("--fc-event-bg-color", color);
    el.style.setProperty("--fc-event-border-color", color);
    el.querySelectorAll(".fc-event-main, .fc-event-title-container, .fc-event-time").forEach((node) => {
      node.style.backgroundColor = color;
      node.style.borderColor = color;
      node.style.color = "#fff";
    });

    // ตัวหนังสือให้อ่านง่าย (ถ้าสีเข้มมากจะอ่านยาก)
    el.style.color = "#fff";
  };


  // ✅ ใส่ tooltip ให้ทั้ง element หลัก + ลูกทุกตัว (กัน hover แล้วไม่โชว์)
  const applyNativeTooltip = useCallback((el, tip) => {
    const safe = String(tip || "").trim();
    if (!el || !safe) return;
    el.setAttribute("title", safe);
    el.querySelectorAll("*").forEach((node) => {
      try {
        node.setAttribute("title", safe);
      } catch {}
    });
  }, []);

  return (
    <div style={{ padding: 16, paddingTop: 8 }}>
      <Card
        title={
          <Space wrap size={12}>
            <Text strong>{`ปฏิทินการปฏิบัติงาน ปี ${year}`}</Text>
            <Input.Search
              placeholder="ค้นหาตามคำค้น"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              allowClear
              style={{ width: 320, maxWidth: "100%" }}
            />
            <Tooltip title="เพิ่มข้อมูลการปฏิบัติงาน">
              <Button
                type="primary"
                shape="circle"
                icon={<PlusOutlined />}
                onClick={() => onAddEventClick?.()}
                aria-label="เพิ่มข้อมูลการปฏิบัติงาน"
              />
            </Tooltip>
          </Space>
        }
        bodyStyle={{ padding: 16 }}
        extra={null && (
          <Space>
            <Button type="primary" onClick={onAddEventClick}>
              เพิ่มข้อมูลการปฏิบัติงาน
            </Button>
          </Space>
        )}
      >
        <div style={{ marginTop: 16 }}>
          {selectedYear ? (
            <FullCalendar
              plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
              initialView="dayGridMonth"
              dateClick={(info) => onDateClick?.(info)}
              headerToolbar={{
                left: "prev,next today",
                center: "title",
                right: "dayGridMonth,timeGridWeek,listWeek",
              }}
              buttonText={{
                today: "วันนี้",
                month: "เดือน",
                week: "สัปดาห์",
                list: "ตามงาน",
              }}
              locale="th"
              height="auto"
              events={events}
              eventClick={onEventClick}
              eventDisplay="block"   // ✅ default ให้ทุก event เป็น block
              eventDidMount={(arg) => {
                // ✅ 1) จัดสีให้ทุก event (งานปกติ + เวร)
                eventDidMount(arg);

                // ✅ 2) tooltip เฉพาะเวร (mouse over)
                const isDuty = !!arg?.event?.extendedProps?._isDuty;
                if (isDuty) {
                  const tip = arg?.event?.extendedProps?._dutyTip || arg?.event?.title || "";
                  applyNativeTooltip(arg.el, tip);
                  arg.el.style.cursor = "default"; // กันชวนให้คลิก
                }
              }}
              eventMouseEnter={(arg) => {
                const isDuty = !!arg?.event?.extendedProps?._isDuty;
                if (!isDuty) return;
                const tip = arg?.event?.extendedProps?._dutyTip || arg?.event?.title || "";
                applyNativeTooltip(arg.el, tip);
              }}
              // แนะนำ: ให้แถบยาวอ่านง่ายขึ้น
              displayEventTime={false}

               
                

            />
          ) : (
            <Text>ไม่มีข้อมูลสำหรับปีงบประมาณ {year}</Text>
          )}
        </div>
      </Card>
    </div>
  );
}

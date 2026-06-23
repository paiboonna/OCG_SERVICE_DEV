// src/components/budget-calendar/CalendarSection.jsx
import React, { useMemo, useCallback } from "react";
import { Card, Typography, Button, Space, Input, Tooltip, Select } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";

const { Text } = Typography;
const GOOGLE_EVENT_BACKGROUND = "#f3f4f6";
const GOOGLE_EVENT_BORDER = "#d1d5db";
const GOOGLE_EVENT_TEXT = "#111827";

function getStatusColor(status) {
  switch (status) {
    case "DELAYED":
      return "#ff4d4f";
    case "IN_PROGRESS":
      return "#faad14";
    case "DONE":
      return "#52c41a";
    case "PLANNED":
    default:
      return "#1677ff";
  }
}

export default function CalendarSection({
  year,
  selectedYear,
  yearOptions = [],
  onYearChange,
  calendarEvents,
  keyword,
  setKeyword,
  onEventClick,
  onAddEventClick,
}) {
  const events = useMemo(() => (Array.isArray(calendarEvents) ? calendarEvents : []), [calendarEvents]);

  const eventDidMount = (info) => {
    const el = info.el;
    const ext = info.event.extendedProps || {};
    const isGoogleCalendar = !!ext._isGoogleCalendar;
    const color = isGoogleCalendar
      ? GOOGLE_EVENT_BACKGROUND
      : ext.EVENT_COLOR || ext.eventColor || getStatusColor(ext.STATUS_CODE || ext.status);

    el.style.borderColor = isGoogleCalendar ? GOOGLE_EVENT_BORDER : color;
    el.style.backgroundColor = color;
    el.style.color = isGoogleCalendar ? GOOGLE_EVENT_TEXT : "#fff";
    el.style.overflow = "hidden";
    el.style.maxWidth = "100%";

    const tip = ext._isDuty ? ext._dutyTip || info.event.title : info.event.title;
    applyNativeTooltip(el, tip);
  };

  const renderEventContent = (arg) => {
    const ext = arg.event.extendedProps || {};
    const titleStyle = {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    };

    if (!ext._isGoogleCalendar) {
      return (
        <span style={{ display: "block", maxWidth: "100%", ...titleStyle }}>
          {arg.event.title}
        </span>
      );
    }

    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 5,
          color: GOOGLE_EVENT_TEXT,
          maxWidth: "100%",
          minWidth: 0,
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: 14,
            height: 14,
            borderRadius: 3,
            border: "1px solid #dadce0",
            background: "#fff",
            color: "#1a73e8",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 10,
            fontWeight: 700,
            lineHeight: "14px",
            flex: "0 0 auto",
          }}
        >
          G
        </span>
        <span style={titleStyle}>{arg.event.title}</span>
      </span>
    );
  };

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
          <Space size={8} wrap>
            <span>ปฏิทินปฏิบัติงาน</span>
            <Select
              size="small"
              style={{ minWidth: 110 }}
              options={yearOptions}
              value={year}
              onChange={onYearChange}
              placeholder="ปีงบประมาณ"
            />
            <Tooltip title="เพิ่มข้อมูลการปฏิบัติงาน">
              <Button
                type="primary"
                shape="circle"
                size="small"
                icon={<PlusOutlined />}
                onClick={onAddEventClick}
              />
            </Tooltip>
          </Space>
        }
        bodyStyle={{ padding: 16 }}
        extra={
          <Input.Search
            placeholder="ค้นหาโครงการ / ขั้นตอน / TAG"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            allowClear
            style={{ width: 320, maxWidth: "45vw" }}
          />
        }
      >
        <style>
          {`
            .fc .fc-event,
            .fc .fc-event-main,
            .fc .fc-event-title,
            .fc .fc-daygrid-event {
              max-width: 100%;
              overflow: hidden;
            }

            .fc .fc-event-main-frame,
            .fc .fc-event-title-container {
              min-width: 0;
              max-width: 100%;
              overflow: hidden;
            }
          `}
        </style>
        <div style={{ marginTop: 16 }}>
          {selectedYear ? (
            <FullCalendar
              plugins={[dayGridPlugin, timeGridPlugin, listPlugin]}
              initialView="dayGridMonth"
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
              eventDisplay="block"
              eventContent={renderEventContent}
              eventDidMount={(arg) => {
                eventDidMount(arg);

                const isDuty = !!arg?.event?.extendedProps?._isDuty;
                if (isDuty) {
                  arg.el.style.cursor = "default";
                }
              }}
              eventMouseEnter={(arg) => {
                const ext = arg?.event?.extendedProps || {};
                const tip = ext._isDuty ? ext._dutyTip || arg?.event?.title || "" : arg?.event?.title || "";
                applyNativeTooltip(arg.el, tip);
              }}
              displayEventTime={false}
            />
          ) : (
            <Text>{`ไม่มีข้อมูลสำหรับปีงบประมาณ ${year}`}</Text>
          )}
        </div>
      </Card>
    </div>
  );
}

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Card, Modal, Space, Spin, Typography, message } from "antd";
import { SettingOutlined, ReloadOutlined } from "@ant-design/icons";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import dayjs from "dayjs";
import "dayjs/locale/th";
import DutyManage from "./DutyManage";
import { dutyListDays, dutyMeta } from "../services/dutyService";

dayjs.locale("th");

const { Title, Text } = Typography;
const DUTY_TYPE_COLORS = {
  SENIOR_OFFICER: "#d4380d",
  OFFICER: "#1677ff",
  CLERK: "#389e0d",
  PR: "#722ed1",
};
const DEFAULT_DUTY_COLOR = "#595959";

function getDutyTypeColor(code) {
  return DUTY_TYPE_COLORS[String(code || "").trim()] || DEFAULT_DUTY_COLOR;
}

function addDaysISO(iso, days = 1) {
  if (!iso) return "";
  return dayjs(iso).add(days, "day").format("YYYY-MM-DD");
}

function applyNativeTooltip(el, tip) {
  const safe = String(tip || "").trim();
  if (!el || !safe) return;
  el.setAttribute("title", safe);
  el.querySelectorAll("*").forEach((node) => {
    try {
      node.setAttribute("title", safe);
    } catch {}
  });
}

export default function DutyCalendar() {
  const [currentMonth, setCurrentMonth] = useState(dayjs().format("YYYY-MM"));
  const [loading, setLoading] = useState(false);
  const [dutyTypes, setDutyTypes] = useState([]);
  const [locations, setLocations] = useState([]);
  const [days, setDays] = useState([]);
  const [manageOpen, setManageOpen] = useState(false);

  const dutyTypeName = useMemo(() => {
    const map = new Map();
    for (const item of dutyTypes) {
      map.set(String(item.code), item.name || item.code);
    }
    return (code) => map.get(String(code || "")) || code || "เวร";
  }, [dutyTypes]);

  const locationName = useMemo(() => {
    const map = new Map();
    for (const item of locations) {
      map.set(String(item.code), item.shortName || item.name || item.code);
    }
    return (code) => map.get(String(code || "")) || code || "-";
  }, [locations]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const meta = await dutyMeta();
      setDutyTypes(meta?.dutyTypes || []);
      setLocations(meta?.locations || []);

      const result = await dutyListDays(currentMonth, "");
      if (!result?.ok) throw new Error(result?.message || "โหลดข้อมูลเวรไม่สำเร็จ");
      setDays(Array.isArray(result.days) ? result.days : []);
    } catch (err) {
      console.error(err);
      message.error(err.message || "โหลดข้อมูลเวรไม่สำเร็จ");
      setDays([]);
    } finally {
      setLoading(false);
    }
  }, [currentMonth]);

  useEffect(() => {
    load();
  }, [load]);

  const calendarEvents = useMemo(() => {
    const events = [];

    for (const day of days) {
      const date = String(day?.date || "").trim();
      if (!date) continue;

      const locLabel = locationName(day.locationCode);
      const roles = Array.isArray(day.roles) ? day.roles : [];

      for (const role of roles) {
        const roleLabel = dutyTypeName(role.dutyTypeCode);
        const assignees = Array.isArray(role.assignees) ? role.assignees : [];
        const names = assignees
          .map((person) => String(person?.person || person?.name || person?.username || "").trim())
          .filter(Boolean);
        const title = names.length
          ? `[${locLabel}] ${roleLabel}: ${names.join(", ")}`
          : `[${locLabel}] ${roleLabel}`;
        const eventColor = getDutyTypeColor(role.dutyTypeCode);

        events.push({
          id: `${date}_${day.locationCode || "loc"}_${role.dutyTypeCode || "duty"}`,
          title,
          start: date,
          end: addDaysISO(date, 1),
          allDay: true,
          display: "block",
          backgroundColor: eventColor,
          borderColor: eventColor,
          textColor: "#fff",
          extendedProps: {
            _dutyTip: [
              `วันที่: ${dayjs(date).format("D MMMM BBBB")}`,
              `สถานที่: ${locLabel}`,
              `หน้าที่: ${roleLabel}`,
              names.length ? `ผู้เข้าเวร: ${names.join(", ")}` : "",
              day.note ? `หมายเหตุ: ${day.note}` : "",
            ]
              .filter(Boolean)
              .join("\n"),
          },
        });
      }
    }

    return events;
  }, [days, dutyTypeName, locationName]);

  const renderEventContent = (arg) => (
    <span
      style={{
        display: "block",
        maxWidth: "100%",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      }}
    >
      {arg.event.title}
    </span>
  );

  const handleDatesSet = (arg) => {
    const nextMonth = dayjs(arg.view.currentStart).format("YYYY-MM");
    setCurrentMonth((prev) => (prev === nextMonth ? prev : nextMonth));
  };

  return (
    <Card
      title={
        <Space align="center" style={{ width: "100%", justifyContent: "space-between" }}>
          <div>
            <Title level={4} style={{ margin: 0 }}>
              ตารางเวร
            </Title>
            <Text type="secondary">เดือน {dayjs(`${currentMonth}-01`).format("MMMM BBBB")}</Text>
          </div>
          <Space>
            {loading && <Spin size="small" />}
            <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
              รีเฟรช
            </Button>
            <Button type="primary" icon={<SettingOutlined />} onClick={() => setManageOpen(true)}>
              จัดการเวร
            </Button>
          </Space>
        </Space>
      }
      bodyStyle={{ paddingTop: 12 }}
    >
      <style>
        {`
          .duty-calendar .fc-event,
          .duty-calendar .fc-event-main,
          .duty-calendar .fc-event-title,
          .duty-calendar .fc-daygrid-event {
            max-width: 100%;
            overflow: hidden;
          }

          .duty-calendar .fc-event-main-frame,
          .duty-calendar .fc-event-title-container {
            min-width: 0;
            max-width: 100%;
            overflow: hidden;
          }
        `}
      </style>

      <div className="duty-calendar">
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin]}
          initialView="dayGridMonth"
          initialDate={`${currentMonth}-01`}
          locale="th"
          height="auto"
          events={calendarEvents}
          datesSet={handleDatesSet}
          eventDisplay="block"
          eventContent={renderEventContent}
          displayEventTime={false}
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
          eventDidMount={(arg) => {
            applyNativeTooltip(arg.el, arg.event.extendedProps?._dutyTip || arg.event.title);
          }}
          eventMouseEnter={(arg) => {
            applyNativeTooltip(arg.el, arg.event.extendedProps?._dutyTip || arg.event.title);
          }}
        />
      </div>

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
          initialMonth={currentMonth}
          onClose={() => setManageOpen(false)}
          onSaved={() => load()}
        />
      </Modal>
    </Card>
  );
}

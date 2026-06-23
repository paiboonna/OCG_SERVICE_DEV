// src/pages/BudgetCalendar.jsx
import React, { useMemo, useState, useRef, useEffect, useCallback } from "react";
//import { Space, Typography, Alert, Tag } from "antd";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";

import CalendarSection from "../components/budget-calendar/CalendarSection";
import TimelineSection from "../components/budget-calendar/TimelineSection";
//import EventDetailModal from "../components/budget-calendar/EventDetailModal";
import EventDetailModal, { AddEventModal } from "../components/budget-calendar/EventDetailModal";

import { useAuth } from "../context/AuthContext";
import { Space, Typography, Alert, Tag, Checkbox, Switch, Button } from "antd";


import {
  DEFAULT_BUDGET_YEAR,
  BUDGET_YEAR_OPTIONS,
  PHASE_GROUPS,
  STATUS_COLOR_MAP,
  STATUS_LABEL_MAP,
} from "../config/budgetCalendarConfig";

const { Text } = Typography;


// ✅ BASE URL ของ API
const API_BASE = import.meta.env.VITE_API_URL || "";

// ✅ สร้าง headers สำหรับเรียก API (รองรับ token หลายชื่อ)
function buildAuthHeaders(user) {
  const token =
    user?.token ||
    user?.accessToken ||
    localStorage.getItem("token") ||
    localStorage.getItem("access_token") ||
    sessionStorage.getItem("token") ||
    "";
  return token ? { Authorization: token } : {};
}

function getGoogleCalendarUserKey(user) {
  return String(user?.personId || user?.id || user?.username || user?.user || user?.email || "").trim();
}

function buildGoogleCalendarHeaders(user) {
  const userKey = getGoogleCalendarUserKey(user);
  return userKey ? { "X-Google-User-Key": userKey } : {};
}

/* ========================= STATUS / PRIORITY ================== */
export const statusColorMap = STATUS_COLOR_MAP;
export const statusLabelMap = STATUS_LABEL_MAP;

export const priorityColorMap = {
  HIGH: "red",
  MEDIUM: "orange",
  LOW: "green",
};

/* ========================= DATE HELPERS ===================== */
export function parseDate(str) {
  if (!str) return null;
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function addDaysISO(iso, days = 1) {
  if (!iso) return null;
  const d = new Date(iso + "T00:00:00");
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}


export function diffInDays(a, b) {
  if (!a || !b) return 0;
  const ms = b.getTime() - a.getTime();
  return Math.round(ms / (1000 * 60 * 60 * 24));
}

// ✅ NEW: normalize date -> ISO (ให้ FullCalendar แสดงแน่นอน)
// รองรับ: ISO / YYYY-MM-DD / DD/MM/YYYY / DD-MM-YYYY / ปี พ.ศ. (ตัดสินด้วย > 2400)

function toISODateOrNull(v) {
  if (!v) return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return `${v.getFullYear()}-${pad2(v.getMonth() + 1)}-${pad2(v.getDate())}`;
  }

  const s = String(v).trim();
  if (!s) return null;

  // 1) ถ้า parse ได้ตรง ๆ (ISO) ให้ใช้เลย
  const direct = new Date(s);
  if (!Number.isNaN(direct.getTime())) {
    return `${direct.getFullYear()}-${pad2(direct.getMonth() + 1)}-${pad2(direct.getDate())}`;
  }

  // 2) DD/MM/YYYY หรือ DD-MM-YYYY
  const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (m) {
    let dd = Number(m[1]);
    let mm = Number(m[2]);
    let yy = Number(m[3]);
    if (yy < 100) yy += 2000; // 2-digit year -> 20xx
    if (yy > 2400) yy -= 543; // พ.ศ. -> ค.ศ. (คร่าว ๆ)
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${yy}-${pad2(mm)}-${pad2(dd)}`;
    }
  }

  // 3) YYYYMMDD
  const m2 = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m2) {
    const yy = Number(m2[1]);
    const mm = Number(m2[2]);
    const dd = Number(m2[3]);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${yy}-${pad2(mm)}-${pad2(dd)}`;
    }
  }

  return null;
}

/* ========================= ENV HELPERS (คงไว้) ====================== */
const defaultOrgList = [{ id: 14, name: "สปช.ทหาร" }];
const defaultUnitsByOrg = { "14": [{ id: 1, name: "กทด. สปช.ฯ" }], "13": [] };

function safeParseJSON(raw, fallback) {
  try {
    const parsed = JSON.parse(raw);
    return parsed || fallback;
  } catch {
    return fallback;
  }
}

function readOrgList() {
  return safeParseJSON(import.meta.env.VITE_ORG_OPTIONS, defaultOrgList);
}

function readUnitsByOrg() {
  return safeParseJSON(import.meta.env.VITE_UNIT_OPTIONS, defaultUnitsByOrg);
}

/* ========================= UNIT GROUP HELPERS ====================== */
// ===== normalize unitGroupCode (8 ตัว + 00) =====
function toUnitGroupCode00(anyCode) {
  const s = String(anyCode || "").trim();
  return s.length >= 8 ? s.slice(0, 8) + "00" : "";
}

// ===== pick unitCode from org row (กัน API field ไม่ตรงกัน) =====
function pickUnitCodeFromOrgRow(o) {
  return o?.unitCode || o?.unit_code || o?.org_code || o?.orgCode || o?.code || "";
}

/* ========================= ROLE HELPERS ====================== */
function normalizeRole(u) {
  // รองรับ field หลายแบบจากระบบเดิม/ใหม่
  const raw =
    u?.role ||
    u?.userRole ||
    u?.user_role ||
    u?.ROLE ||
    u?.ROLE_CODE ||
    u?.roleCode ||
    "USER";

  const r = String(raw || "USER").trim().toUpperCase();
  // เผื่อค่าเป็นภาษาไทย/ตัวเต็ม
  if (["ADMIN", "SYSTEM_MANAGER", "SYSADMIN"].includes(r)) return "ADMIN";
  if (["MANAGER", "SYSTEM", "SUPERVISOR"].includes(r)) return "MANAGER";
  return "USER";
}

function isSystemManagerRole(role) {
  const r = String(role || "").trim().toUpperCase();
  return r === "ADMIN" || r === "MANAGER";
}

/* ========================= DUTY HELPERS ====================== */
// ✅ ชื่อกลุ่มสำหรับเวร (ให้ filter ได้)
const DUTY_PHASE_GROUP = "เวร";

// ✅ สีประจำเวร (ให้เห็นเด่น แยกจากงานปกติ)
const DUTY_COLOR = "#722ed1";

// ✅ แปลงปี พ.ศ. -> ค.ศ.
function toADYear(maybeBEYear) {
  const y = Number(maybeBEYear);
  if (!Number.isFinite(y)) return y;
  return y > 2400 ? y - 543 : y;
}

// ✅ map dutyDays (รูปแบบใหม่) -> event สำหรับ FullCalendar (1 วัน = 1 กล่อง รวมหลาย role)
function dutyDaysToEvents(days, meta = {}) {
  const dutyTypes = Array.isArray(meta?.dutyTypes) ? meta.dutyTypes : [];
  const locations = Array.isArray(meta?.locations) ? meta.locations : [];

  const dutyTypeMap = new Map(dutyTypes.map((d) => [String(d.code), String(d.name || d.code)]));
  const locationMap = new Map(locations.map((l) => [String(l.code), String(l.name || l.code)]));

  const arr = Array.isArray(days) ? days : [];
  const out = [];

  for (const day of arr) {
    const dateISO = toISODateOrNull(day?.date);
    if (!dateISO) continue;

    const locationCode = String(day?.locationCode || "").trim();
    const locationName = locationMap.get(locationCode) || locationCode || "-";

    const roles = Array.isArray(day?.roles) ? day.roles : [];

    // สร้างหลายบรรทัด: "role: ชื่อคน, ชื่อคน"
    const lines = roles
      .map((r) => {
        const code = String(r?.dutyTypeCode || "").trim();
        const roleName = dutyTypeMap.get(code) || code || "-";
        const assignees = Array.isArray(r?.assignees) ? r.assignees : [];
        const names = assignees
          .map((a) => String(a?.person || a?.username || "").trim())
          .filter(Boolean);
        const uniq = Array.from(new Set(names));
        return `${roleName}: ${uniq.length ? uniq.join(", ") : "-"}`;
      })
      .filter(Boolean);

    // หา unitGroupCode จาก assignee ตัวแรกที่มีค่า
    const firstUG = roles
      .flatMap((r) => (Array.isArray(r?.assignees) ? r.assignees : []))
      .map((a) => String(a?.unitGroupCode || "").trim())
      .find((x) => x);

    const unitCode00 = toUnitGroupCode00(firstUG);

    const title = `[${locationName}] ${lines.length ? lines.join(" | ") : "เวร"}`;

    const dutyTip = [
      `สถานที่: ${locationName}`,
      ...lines.map((x) => `เวร: ${x}`),
      day?.note ? `หมายเหตุ: ${String(day.note).trim()}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    out.push({
      EVENT_ID: String(day?.id || `duty_${dateISO}_${locationCode}`),
      PHASE_GROUP: DUTY_PHASE_GROUP,
      PHASE_NAME: title,
      STATUS_CODE: "PLANNED",
      START_DATE: dateISO,
      END_DATE: addDaysISO(dateISO, 1),
      RESPONSIBLE_UNIT_CODE: unitCode00,
      RESPONSIBLE_UNIT_NAME: "",
      PUBLIC_FLAG: 1,
      EVENT_COLOR: DUTY_COLOR,
      _isDuty: true,
      _dutyRaw: day,
      _dutyTip: dutyTip,
    });
  }

  return out;
}



/* ========================= MAIN COMPONENT =================== */
export default function BudgetCalendar() {
  const { user } = useAuth();
  const [showDuty, setShowDuty] = useState(false);
  const [showGoogleCalendar, setShowGoogleCalendar] = useState(false);

  // ✅ role ของผู้ login
  const userRole = useMemo(() => normalizeRole(user), [user]);
  const isSystemManager = useMemo(() => isSystemManagerRole(userRole), [userRole]);

  // ✅ unitGroupCode00 ของผู้ login (8 ตัว + 00)
  const userUnitGroupCode00 = useMemo(() => {
    return toUnitGroupCode00(user?.unitCode || user?.biogUnitCode);
  }, [user]);

  const didInitUnitFilterRef = useRef(false);

  const [year, setYear] = useState(DEFAULT_BUDGET_YEAR);

  const [phaseFilter, setPhaseFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // ✅ เก็บเป็น unitGroupCode00 (ไม่เก็บชื่อ)
  const [unitFilter, setUnitFilter] = useState("ALL");
  const [keyword, setKeyword] = useState("");

  const [modalVisible, setModalVisible] = useState(false);
  const [modalEventId, setModalEventId] = useState(null);
  const [addModalVisible, setAddModalVisible] = useState(false);

  const [yearData, setYearData] = useState(null);
  // ✅ แยก state งาน/เวร ชัดเจน
  const [taskEvents, setTaskEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const ganttRef = useRef(null);
  const today = useMemo(() => new Date(), []);

  const yearOptions = BUDGET_YEAR_OPTIONS;

  // ✅ phaseGroups เดิม + เพิ่ม “เวร” ให้กรองได้ (ไม่ต้องไปแก้ config)
  const phaseGroups = useMemo(() => {
    const base = Array.isArray(PHASE_GROUPS) ? PHASE_GROUPS : [];
    if (base.includes(DUTY_PHASE_GROUP)) return base;
    return [...base, DUTY_PHASE_GROUP];
  }, []);

  // (คงไว้) ส่งให้ modal ใช้ได้ แม้คุณตัด ORG ออกแล้ว
  const [orgList] = useState(() => readOrgList());
  const [unitsByOrg] = useState(() => readUnitsByOrg());

  // ✅ unitOptions สำหรับ Select “กอง” (label=ชื่อกอง, value=unitGroupCode00)
  const [unitOptions, setUnitOptions] = useState([{ value: "ALL", label: "ทั้งหมด" }]);

  // ✅ meta สำหรับแปลง code -> ชื่อ (เหมือนหน้า DutyManage)
  const [dutyMeta, setDutyMeta] = useState({ dutyTypes: [], locations: [] });

  // ✅ เก็บ “ข้อมูลเวร” ที่ถูก map เป็น event แล้ว
  const [dutyEvents, setDutyEvents] = useState([]);
  const [googleCalendarEvents, setGoogleCalendarEvents] = useState([]);
  const [googleCalendarInfo, setGoogleCalendarInfo] = useState({
    enabled: true,
    configured: false,
    connected: false,
    email: "",
    errors: [],
  });

  /* ========================= LOAD “กอง” OPTIONS ======================= */
  useEffect(() => {
    const loadGroupOptions = async () => {
      try {
        // 1) พยายามเรียก /api/org?unitType=8 ก่อน
        let res = await fetch(`${API_BASE}/api/org?unitType=8`);
        // 2) fallback endpoint เก่า
        if (!res.ok) res = await fetch(`${API_BASE}/api/org/groups`);
        if (!res.ok) throw new Error(`โหลดกองไม่สำเร็จ (status ${res.status})`);

        const json = await res.json();
        const rows = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];

        const groupRows = rows.some((r) => r?.unitType != null)
          ? rows.filter((o) => String(o.unitType) === "8" || Number(o.unitType) === 8)
          : rows;

        const map = new Map();

        groupRows.forEach((o) => {
          const label = String(o.org_name || o.nameAcm || o.nameFull || o.orgName || "").trim();
          if (!label) return;

          const rawCode = pickUnitCodeFromOrgRow(o);
          const value = toUnitGroupCode00(rawCode);
          if (!value) return;

          if (!map.has(value)) map.set(value, { value, label });
        });

        const options = Array.from(map.values()).sort((a, b) =>
          String(a.label).localeCompare(String(b.label), "th")
        );

        setUnitOptions([{ value: "ALL", label: "ทั้งหมด" }, ...options]);
      } catch (err) {
        console.error(err);
        setUnitOptions([{ value: "ALL", label: "ทั้งหมด" }]);
      }
    };

    loadGroupOptions();
  }, []);

  /* ========================= DEFAULT “กอง” ======================= */
  useEffect(() => {
    if (!Array.isArray(unitOptions) || unitOptions.length <= 1) return;

    if (didInitUnitFilterRef.current) return;

    if (isSystemManager) {
      setUnitFilter("ALL");
      didInitUnitFilterRef.current = true;
      return;
    }

    if (!userUnitGroupCode00) return;

    const exists = unitOptions.some((o) => String(o.value) === String(userUnitGroupCode00));
    setUnitFilter(exists ? userUnitGroupCode00 : "ALL");

    didInitUnitFilterRef.current = true;
  }, [isSystemManager, userUnitGroupCode00, unitOptions]);

  /* ========================= LOAD YEAR DATA ======================= */
  const loadYearData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const url = `${API_BASE}/api/budgetcalendar/${year}/`;
      const res = await fetch(url);
      if (res.status === 404) {
        setYearData({ BUDGET_YEAR: year, EVENTS: [] });
        setTaskEvents([]);
        return;
      }
      if (!res.ok) throw new Error(`โหลดข้อมูลปฏิทินปี ${year} ไม่สำเร็จ (status ${res.status})`);

      const json = await res.json();
      let yearObj = null;

      if (Array.isArray(json.YEARS)) {
        yearObj =
          json.YEARS.find((y) => String(y.BUDGET_YEAR) === String(year)) || json.YEARS[0] || null;
      } else if (json.BUDGET_YEAR) {
        yearObj = json;
      }

      if (!yearObj) yearObj = { BUDGET_YEAR: year, EVENTS: [] };
      setYearData(yearObj);

      // ✅ แยกเฉพาะ “งาน” ออกจากข้อมูลปี (ไม่ปนเวร)
      const normalEvents = Array.isArray(yearObj?.EVENTS) ? yearObj.EVENTS : [];
      // กันกรณีเคย merge เวรเข้ามาใน EVENTS มาก่อน
      setTaskEvents(normalEvents.filter((e) => e?._isDuty !== true));
    } catch (err) {
      console.error(err);
      setError(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล");
      setYearData(null);
      setTaskEvents([]);
    } finally {
      setLoading(false);
    }
  }, [year]);

  /* ========================= LOAD DUTY META/DATA ======================= */
  const loadDutyMeta = useCallback(async () => {
    try {
      const headers = buildAuthHeaders(user);
      const res = await fetch(`${API_BASE}/api/duty/meta`, { headers });
      if (!res.ok) throw new Error(`โหลด meta เวรไม่สำเร็จ (status ${res.status})`);
      const json = await res.json();

      const nextMeta = {
        dutyTypes: Array.isArray(json?.dutyTypes) ? json.dutyTypes : [],
        locations: Array.isArray(json?.locations) ? json.locations : [],
      };

      setDutyMeta(nextMeta);
      return nextMeta;
    } catch (err) {
      console.warn("[DUTY] meta failed:", err);
      const empty = { dutyTypes: [], locations: [] };
      setDutyMeta(empty);
      return empty;
    }
  }, [user]);

  const loadDutyData = useCallback(async (metaOverride) => {
    try {
      const headers = buildAuthHeaders(user);

      const adYear = toADYear(year);
      const months = Array.from({ length: 12 }, (_, i) => `${adYear}-${pad2(i + 1)}`);

      const results = await Promise.all(
        months.map(async (m) => {
          const res = await fetch(`${API_BASE}/api/duty/days?month=${m}`, { headers });
          if (!res.ok) return [];
          const json = await res.json();
          return Array.isArray(json?.days) ? json.days : [];
        })
      );

      const allDays = results.flat();
      const metaForMap = metaOverride || dutyMeta;
      const mapped = dutyDaysToEvents(allDays, metaForMap).filter((e) => e?.START_DATE);

      setDutyEvents(mapped);
    } catch (err) {
      console.error("[DUTY] load failed:", err);
      setDutyEvents([]);
    }
  }, [year, user, dutyMeta]);

  const loadGoogleCalendarStatus = useCallback(async () => {
    try {
      const userKey = getGoogleCalendarUserKey(user);
      if (!userKey) {
        setGoogleCalendarInfo((prev) => ({ ...prev, connected: false, errors: [] }));
        return;
      }

      const res = await fetch(`${API_BASE}/api/google-calendar/status`, {
        headers: buildGoogleCalendarHeaders(user),
      });
      if (!res.ok) throw new Error(`ตรวจสอบสถานะ Google Calendar ไม่สำเร็จ (status ${res.status})`);
      const json = await res.json();
      setGoogleCalendarInfo({
        enabled: json?.enabled !== false,
        configured: json?.configured === true,
        connected: json?.connected === true,
        email: json?.email || "",
        errors: [],
      });
    } catch (err) {
      console.warn("[GOOGLE_CALENDAR] status failed:", err);
      setGoogleCalendarInfo((prev) => ({ ...prev, connected: false, errors: [{ message: err.message || "status failed" }] }));
    }
  }, [user]);

  const handleConnectGoogleCalendar = useCallback(async () => {
    try {
      const userKey = getGoogleCalendarUserKey(user);
      if (!userKey) throw new Error("ไม่พบรหัสผู้ใช้สำหรับเชื่อมต่อ Google Calendar");

      const params = new URLSearchParams({ userKey });
      const res = await fetch(`${API_BASE}/api/google-calendar/oauth/url?${params.toString()}`, {
        headers: buildGoogleCalendarHeaders(user),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || `สร้าง URL เชื่อมต่อ Google Calendar ไม่สำเร็จ (status ${res.status})`);
      if (!json?.url) throw new Error("ไม่พบ URL เชื่อมต่อ Google Calendar");

      window.open(json.url, "googleCalendarOAuth", "width=520,height=720,menubar=no,toolbar=no");
    } catch (err) {
      console.error("[GOOGLE_CALENDAR] connect failed:", err);
      setGoogleCalendarInfo((prev) => ({ ...prev, errors: [{ message: err.message || "connect failed" }] }));
    }
  }, [user]);

  const handleDisconnectGoogleCalendar = useCallback(async () => {
    try {
      await fetch(`${API_BASE}/api/google-calendar/disconnect`, {
        method: "DELETE",
        headers: buildGoogleCalendarHeaders(user),
      });
      setShowGoogleCalendar(false);
      setGoogleCalendarEvents([]);
      await loadGoogleCalendarStatus();
    } catch (err) {
      console.warn("[GOOGLE_CALENDAR] disconnect failed:", err);
    }
  }, [user, loadGoogleCalendarStatus]);

  const loadGoogleCalendarData = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/google-calendar/events?year=${encodeURIComponent(year)}`, {
        headers: buildGoogleCalendarHeaders(user),
      });
      if (!res.ok) throw new Error(`โหลด Google Calendar ไม่สำเร็จ (status ${res.status})`);
      const json = await res.json();

      setGoogleCalendarInfo({
        enabled: json?.enabled !== false,
        configured: json?.configured === true,
        connected: json?.connected === true,
        email: json?.email || "",
        errors: Array.isArray(json?.errors) ? json.errors : [],
      });
      setGoogleCalendarEvents(Array.isArray(json?.events) ? json.events : []);
    } catch (err) {
      console.warn("[GOOGLE_CALENDAR] load failed:", err);
      setGoogleCalendarInfo((prev) => ({ ...prev, errors: [{ message: err.message || "load failed" }] }));
      setGoogleCalendarEvents([]);
    }
  }, [year, user]);

  useEffect(() => {
    loadYearData();

    if (!showDuty) {
      setDutyEvents([]);
      return;
    }

    (async () => {
      const meta = await loadDutyMeta();
      await loadDutyData(meta);
    })();
  }, [loadYearData, loadDutyMeta, loadDutyData, showDuty]);

  useEffect(() => {
    loadGoogleCalendarStatus();
  }, [loadGoogleCalendarStatus]);

  useEffect(() => {
    const onMessage = async (event) => {
      if (event?.data?.type !== "google-calendar-oauth") return;
      await loadGoogleCalendarStatus();
      if (event.data.status === "connected") {
        setShowGoogleCalendar(true);
        await loadGoogleCalendarData();
      }
    };

    window.addEventListener("message", onMessage);
    window.addEventListener("focus", loadGoogleCalendarStatus);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("focus", loadGoogleCalendarStatus);
    };
  }, [loadGoogleCalendarData, loadGoogleCalendarStatus]);

  useEffect(() => {
    if (!showGoogleCalendar) {
      setGoogleCalendarEvents([]);
      return;
    }

    if (!googleCalendarInfo.connected) {
      setGoogleCalendarEvents([]);
      return;
    }

    loadGoogleCalendarData();
  }, [loadGoogleCalendarData, showGoogleCalendar, googleCalendarInfo.connected]);

  const selectedYear = yearData;

  // ✅ รวม “งาน” + “เวร” เฉพาะเมื่อเปิด toggle
  const rawEvents = useMemo(() => {
    const tasks = Array.isArray(taskEvents) ? taskEvents : [];
    const duties = showDuty && Array.isArray(dutyEvents) ? dutyEvents : [];
    const googleEvents = showGoogleCalendar && Array.isArray(googleCalendarEvents) ? googleCalendarEvents : [];
    return [...tasks, ...duties, ...googleEvents];
  }, [taskEvents, dutyEvents, googleCalendarEvents, showDuty, showGoogleCalendar]);

  /* ========================= DECORATE EVENTS ======================= */
  const decoratedEvents = useMemo(() => {
    const NEAR_DAYS = 30;
    return rawEvents.map((ev) => {
      const start = parseDate(ev.START_DATE);
      const end = parseDate(ev.END_DATE);
      let flag = null;

      if (start && end) {
        if (today >= start && today <= end) flag = "current";
        else if (start > today && diffInDays(today, start) <= NEAR_DAYS) flag = "upcoming";
      }

      return { ...ev, _startDateObj: start, _endDateObj: end, _timeFlag: flag };
    });
  }, [rawEvents, today]);

  /* ========================= FILTER OPTIONS ======================= */
  const phaseOptions = useMemo(
    () => [
      { value: "ALL", label: "ทุกกลุ่มขั้นตอน" },
      ...phaseGroups.map((name) => ({ value: name, label: name })),
    ],
    [phaseGroups]
  );

  const statusOptions = useMemo(
    () => [
      { value: "ALL", label: "ทุกสถานะ" },
      { value: "PLANNED", label: STATUS_LABEL_MAP.PLANNED },
      { value: "IN_PROGRESS", label: STATUS_LABEL_MAP.IN_PROGRESS },
      { value: "DONE", label: STATUS_LABEL_MAP.DONE },
      { value: "DELAYED", label: STATUS_LABEL_MAP.DELAYED },
    ],
    []
  );

  /* ========================= FILTER EVENTS (ROLE-BASED VISIBILITY) ======================= */
  const filteredEvents = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    const userUG00 = userUnitGroupCode00;

    return decoratedEvents.filter((ev) => {
      const evUG00 = toUnitGroupCode00(
        ev.RESPONSIBLE_UNIT_CODE || ev.unitGroupCode || ev.unitGroupCode00 || ev.unitCode
      );

      /*const isPublic = Number(ev.PUBLIC_FLAG) === 1;
      const sameUnitGroup = !!userUG00 && evUG00 && evUG00 === userUG00;

      if (!isSystemManager) {
        if (!isPublic && !sameUnitGroup) return false;
      }*/

        const isDuty = ev?._isDuty === true || String(ev.PHASE_GROUP || "").trim() === "เวร";
        const isGoogleCalendar = ev?._isGoogleCalendar === true;

    if (isGoogleCalendar) {
      const matchKeyword =
        !kw ||
        (ev.PHASE_NAME && String(ev.PHASE_NAME).toLowerCase().includes(kw)) ||
        (ev.REMARK && String(ev.REMARK).toLowerCase().includes(kw)) ||
        (ev.GOOGLE_CALENDAR_NAME && String(ev.GOOGLE_CALENDAR_NAME).toLowerCase().includes(kw)) ||
        (Array.isArray(ev.TAGS) && ev.TAGS.some((t) => String(t).toLowerCase().includes(kw)));

      return matchKeyword;
    }

const isPublic = Number(ev.PUBLIC_FLAG) === 1;
const sameUnitGroup = !!userUG00 && evUG00 && evUG00 === userUG00;

    // ====== RULE: DUTY VISIBILITY ======
    if (isDuty) {
      // 1) ถ้าเลือก ALL → เห็นเวรทั้งหมด
      if (unitFilter === "ALL") return true;

      // 2) ถ้าเลือกหน่วยเฉพาะ → เห็นเฉพาะเวรของหน่วยนั้น
      if (evUG00 !== String(unitFilter)) return false;

      // 3) สำหรับคนทั่วไป/ผู้บริหาร: ต้องเป็นหน่วยเดียวกับตัวเอง (กันแอบเลือกหน่วยอื่น)
      //    *แต่ถ้าคุณอยากให้เลือกหน่วยอื่นได้จริง ๆ ให้ลบเงื่อนไขนี้*
      if (!isSystemManager && userUG00 && evUG00 !== userUG00) return false;

      return true;
    }

    // ====== RULE: NORMAL EVENT VISIBILITY ======
    if (unitFilter === "ALL") {
      // เลือก ALL → เห็นเฉพาะ public (งานปกติ)
      return isPublic;
    }

    // เลือกหน่วยเฉพาะ → ผู้จัดการเห็นหมด, คนทั่วไปเห็น public หรือหน่วยตัวเอง
    if (!isSystemManager) {
      if (!isPublic && !sameUnitGroup) return false;
    }



      const matchPhase = phaseFilter === "ALL" || ev.PHASE_GROUP === phaseFilter;
      const matchStatus = statusFilter === "ALL" || ev.STATUS_CODE === statusFilter;
      const matchUnit = unitFilter === "ALL" ? true : evUG00 === String(unitFilter);

      const matchKeyword =
        !kw ||
        (ev.PHASE_NAME && String(ev.PHASE_NAME).toLowerCase().includes(kw)) ||
        (Array.isArray(ev.TAGS) && ev.TAGS.some((t) => String(t).toLowerCase().includes(kw)));

      return matchPhase && matchStatus && matchUnit && matchKeyword;
    });
  }, [
    decoratedEvents,
    phaseFilter,
    statusFilter,
    unitFilter,
    keyword,
    userUnitGroupCode00,
    isSystemManager,
  ]);

  /* ========================= SUMMARY ======================= */
  const summaryStats = useMemo(() => {
    const total = filteredEvents.length;

    const planned = filteredEvents.filter((e) => e.STATUS_CODE === "PLANNED").length;
    const done = filteredEvents.filter((e) => e.STATUS_CODE === "DONE").length;
    const delayed = filteredEvents.filter((e) => e.STATUS_CODE === "DELAYED").length;

    const donePercent = total > 0 ? Number(((done / total) * 100).toFixed(1)) : 0;
    return { total, planned, done, delayed, donePercent };
  }, [filteredEvents]);

  /* ========================= CALENDAR EVENTS ======================= */
const calendarEvents = useMemo(
  () =>
    filteredEvents.map((ev) => {
      const isDuty = ev?._isDuty === true || String(ev.PHASE_GROUP || "").trim() === "เวร";
      const isGoogleCalendar = ev?._isGoogleCalendar === true;
      const d = ev?._dutyRaw || {};

      // ✅ ผู้ปฏิบัติงาน (หลายคนต่อ 1 งาน)
      const workersArr = Array.isArray(ev?.WORKERS) ? ev.WORKERS : [];
      const workerNames = workersArr
        .map((w) => String(w?.fullName || w?.person || w?.name || "").trim())
        .filter(Boolean);
      const workersBadge = workerNames.length
        ? ` • ${workerNames[0]}${workerNames.length > 1 ? ` +${workerNames.length - 1}` : ""}`
        : "";

      // ✅ เวร: ใช้ข้อความ tooltip ที่เตรียมไว้จาก dutyDaysToEvents() เป็นหลัก
      // (กัน schema เปลี่ยนแล้วอ่าน field เก่าไม่เจอ ทำให้โชว์เป็น "-")
      const dutyTip = isDuty ? (String(ev?._dutyTip || "").trim() || (() => {
        const raw = ev?._dutyRaw || {};
        const day = raw.day || raw || {};
        const role = raw.role || {};
        const a = raw.assignee || {};
        return [
          `เวร: ${role.dutyTypeCode || role.dutyType || ""}`.trim(),
          (day.locationName || day.location || day.locationCode) ? `สถานที่: ${day.locationName || day.location || day.locationCode}` : "",
          (a.person || a.name || a.username) ? `ผู้เข้าเวร: ${a.person || a.name || a.username}` : "",
          a.unit ? `หน่วย: ${a.unit}` : "",
          day.note ? `หมายเหตุ: ${day.note}` : "",
        ].filter(Boolean).join("\n");
      })()) : "";

      const customColor = ev.EVENT_COLOR || ev.COLOR_HEX || null;
      let timeColor = null;
      if (!customColor && !isGoogleCalendar) {
        if (ev._timeFlag === "current") timeColor = "#f5222d";
        else if (ev._timeFlag === "upcoming") timeColor = "#faad14";
      }
      const finalColor = customColor || timeColor || undefined;

      return {
        id: ev.EVENT_ID,
        title: `${ev.PHASE_NAME || ""}${isDuty ? "" : workersBadge}`,
        start: ev.START_DATE,
        end: isDuty ? ev.END_DATE : addDaysISO(ev.END_DATE, 1),
        allDay: true,

        display: "block",      // ✅ บังคับเป็นแท่งสี (ไม่เป็นจุด)
        // หรือถ้าอยากชัดเจน: display: isDuty ? "block" : "block"
        color: finalColor,
        backgroundColor: finalColor,
        borderColor: finalColor,
        extendedProps: {
          EVENT_COLOR: customColor,
          STATUS_CODE: ev.STATUS_CODE,
          RESPONSIBLE_UNIT_NAME: ev.RESPONSIBLE_UNIT_NAME,
          RESPONSIBLE_UNIT_CODE: ev.RESPONSIBLE_UNIT_CODE,
          PUBLIC_FLAG: ev.PUBLIC_FLAG,
          unitGroupCode00: toUnitGroupCode00(
            ev.RESPONSIBLE_UNIT_CODE || ev.unitGroupCode || ev.unitGroupCode00 || ev.unitCode
          ),
          _isDuty: isDuty,
          _isGoogleCalendar: isGoogleCalendar,
          GOOGLE_HTML_LINK: ev.GOOGLE_HTML_LINK,
          GOOGLE_CALENDAR_NAME: ev.GOOGLE_CALENDAR_NAME,
          _dutyRaw: ev._dutyRaw,
          _dutyTip: dutyTip, // ✅ ส่ง tooltip

          // ✅ ส่งข้อมูลใหม่ให้ modal ใช้ได้เลย
          WORKERS: workersArr,
          OFFICIAL_ORDER: ev?.OFFICIAL_ORDER || null,
        },
      };
    }),
  [filteredEvents]
);


  /* ========================= TABLE / TIMELINE ======================= */
  const tableData = useMemo(
    () =>
      filteredEvents
        .slice()
        .sort((a, b) => (a.PHASE_SEQ || 0) - (b.PHASE_SEQ || 0))
        .map((ev, idx) => ({ key: ev.EVENT_ID || idx, index: idx + 1, ...ev })),
    [filteredEvents]
  );

  const timelineColumns = [
    { title: "ลำดับ", dataIndex: "index", width: 70, align: "center" },
    { title: "กลุ่มขั้นตอน", dataIndex: "PHASE_GROUP", width: 160 },
    { title: "ชื่อกิจกรรม", dataIndex: "PHASE_NAME" },
    { title: "ช่วงเวลา", render: (_, r) => `${r.START_DATE} - ${r.END_DATE}`, width: 220 },
    { title: "หน่วยรับผิดชอบ", dataIndex: "RESPONSIBLE_UNIT_NAME", width: 220 },
    {
      title: "สถานะ",
      dataIndex: "STATUS_CODE",
      width: 140,
      align: "center",
      render: (code) => <Tag color={statusColorMap[code]}>{statusLabelMap[code]}</Tag>,
    },
  ];

  /* ========================= GANTT SOURCE (show all except 'ไม่ระบุ') ======================= */
  const ganttSourceEvents = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    const userUG00 = userUnitGroupCode00;

    return decoratedEvents
      .filter((ev) => {
        const pg = String(ev.PHASE_GROUP || "").trim();
        if (!pg || pg === "ไม่ระบุ") return false;

        const evUG00 = toUnitGroupCode00(
          ev.RESPONSIBLE_UNIT_CODE || ev.unitGroupCode || ev.unitGroupCode00 || ev.unitCode
        );
        const isPublic = Number(ev.PUBLIC_FLAG) === 1;
        const sameUnitGroup = !!userUG00 && evUG00 === userUG00;

        if (!isPublic && !sameUnitGroup) return false;

        const matchStatus = statusFilter === "ALL" || ev.STATUS_CODE === statusFilter;
        const matchUnit = unitFilter === "ALL" || evUG00 === String(unitFilter);

        const matchKeyword =
          !kw ||
          (ev.PHASE_NAME && String(ev.PHASE_NAME).toLowerCase().includes(kw)) ||
          (Array.isArray(ev.TAGS) && ev.TAGS.some((t) => String(t).toLowerCase().includes(kw)));

        return matchStatus && matchUnit && matchKeyword;
      })
      .filter((e) => e._startDateObj && e._endDateObj);
  }, [decoratedEvents, statusFilter, unitFilter, keyword, userUnitGroupCode00]);

  /* ========================= GANTT DATA ======================= */
  const ganttData = useMemo(() => {
    const withDates = ganttSourceEvents;
    if (withDates.length === 0) return { rows: [], minDate: null, maxDate: null };

    const minDate = withDates.reduce(
      (min, e) => (e._startDateObj && e._startDateObj < min ? e._startDateObj : min),
      withDates[0]._startDateObj
    );
    const maxDate = withDates.reduce(
      (max, e) => (e._endDateObj && e._endDateObj > max ? e._endDateObj : max),
      withDates[0]._endDateObj
    );

    const totalDays = Math.max(diffInDays(minDate, maxDate), 1);

    const rows = withDates.map((e) => {
      const offsetDays = diffInDays(minDate, e._startDateObj);
      const spanDays = Math.max(diffInDays(e._startDateObj, e._endDateObj) + 1, 1);
      const leftPct = (offsetDays / totalDays) * 100;
      const widthPct = (spanDays / totalDays) * 100;

      let barColor = e.COLOR_HEX || e.EVENT_COLOR || "#1677ff";
      if (e._timeFlag === "current") barColor = "#f5222d";
      else if (e._timeFlag === "upcoming") barColor = "#faad14";

      return { ...e, _ganttLeft: leftPct, _ganttWidth: widthPct, _ganttColor: barColor };
    });

    return { rows, minDate, maxDate };
  }, [ganttSourceEvents]);

  /* ========================= EXPORT GANTT =================== */
  const handleExportGanttImage = async () => {
    if (!ganttRef.current) return;
    const canvas = await html2canvas(ganttRef.current, { scale: 2 });
    const dataUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `budget-gantt-${year}.png`;
    link.click();
  };

  const handleExportGanttPdf = async () => {
    if (!ganttRef.current) return;
    const canvas = await html2canvas(ganttRef.current, { scale: 2 });
    const dataUrl = canvas.toDataURL("image/png");
    const pdf = new jsPDF("landscape", "pt", "a4");
    const imgProps = pdf.getImageProperties(dataUrl);
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
    pdf.addImage(dataUrl, "PNG", 0, 20, pdfWidth, pdfHeight);
    pdf.save(`budget-gantt-${year}.pdf`);
  };

  /* ========================= HANDLERS ======================= */
const handleCalendarEventClick = (infoOrId) => {
  // ถ้า CalendarSection ส่งเป็น FullCalendar info
  const info = typeof infoOrId === "string" ? null : infoOrId;
  const isDuty = !!info?.event?.extendedProps?._isDuty;
  const isGoogleCalendar = !!info?.event?.extendedProps?._isGoogleCalendar;

  // ✅ คลิกเวร = ไม่ทำอะไร (ไม่เปิด modal)
  if (isDuty) return;

  if (isGoogleCalendar) {
    const link = info?.event?.extendedProps?.GOOGLE_HTML_LINK;
    if (link) window.open(link, "_blank", "noopener,noreferrer");
    return;
  }

  const eventId =
    typeof infoOrId === "string"
      ? infoOrId
      : infoOrId?.event?.id || infoOrId?.event?._def?.publicId;

  if (!eventId) return;
  setModalEventId(eventId);
  setModalVisible(true);
};


  const handleYearChange = (value) => {
    setYear(value);
    setPhaseFilter("ALL");
    setStatusFilter("ALL");

    if (isSystemManager) {
      setUnitFilter("ALL");
    } else {
      const exists = unitOptions.some((o) => String(o.value) === String(userUnitGroupCode00));
      setUnitFilter(exists && userUnitGroupCode00 ? userUnitGroupCode00 : "ALL");
    }

    setKeyword("");
  };

  const selectedModalEvent = useMemo(
    () => decoratedEvents.find((e) => e.EVENT_ID === modalEventId) || null,
    [modalEventId, decoratedEvents]
  );

  return (
    <>
      <Space direction="vertical" size="large" style={{ display: "flex", padding: 16 }}>
        {error && (
          <Alert type="error" message="เกิดข้อผิดพลาดในการโหลดปฏิทินงบประมาณ" description={error} showIcon />
        )}

       {/* <Space style={{ marginTop: 4 }}>
        <Checkbox
                  checked={showDuty}
                  onChange={async (e) => {
                    const checked = e.target.checked;
                    setShowDuty(checked);
                    if (checked) {
                      const meta = await loadDutyMeta();
                      await loadDutyData(meta);
                    } else {
                      setDutyEvents([]);
                    }
                  }}
                >
          แสดงข้อมูลเวร
        </Checkbox>

        </Space>*/}


        <CalendarSection
          year={year}
          selectedYear={selectedYear}
          yearOptions={yearOptions}
          onYearChange={handleYearChange}
          calendarEvents={calendarEvents}
          keyword={keyword}
          setKeyword={setKeyword}
          onEventClick={handleCalendarEventClick}
          onAddEventClick={() => setAddModalVisible(true)}
        />

         <Space
  align="center"
  style={{
    marginBottom: 12,
    padding: "6px 12px",
    background: "#fafafa",
    borderRadius: 8,
    border: "1px solid #f0f0f0",
  }}
>
  <Switch
    checked={showDuty}
    onChange={setShowDuty}
    checkedChildren="รวมเวร"
    unCheckedChildren="เฉพาะงาน"
  />

  <Text strong>
    {showDuty ? "แสดงงาน + เวร" : "แสดงเฉพาะงาน"}
  </Text>

  <Tag color={showDuty ? "blue" : "green"}>
    {showDuty ? "ON" : "OFF"}
  </Tag>

  <Switch
    checked={showGoogleCalendar}
    onChange={(checked) => {
      if (!googleCalendarInfo.connected && checked) {
        handleConnectGoogleCalendar();
        return;
      }
      setShowGoogleCalendar(checked);
    }}
    disabled={!googleCalendarInfo.connected}
    checkedChildren="Google"
    unCheckedChildren="ซ่อน Google"
  />

  <Text strong>
    {showGoogleCalendar ? "แสดง Google Calendar" : "ซ่อน Google Calendar"}
  </Text>

  <Tag color={showGoogleCalendar ? "purple" : "default"}>
    {showGoogleCalendar ? "ON" : "OFF"}
  </Tag>

  {!googleCalendarInfo.connected ? (
    <Button size="small" type="primary" onClick={handleConnectGoogleCalendar}>
      เชื่อมต่อ Google Calendar
    </Button>
  ) : (
    <>
      <Tag color="purple">{googleCalendarInfo.email || "เชื่อมต่อแล้ว"}</Tag>
      <Button size="small" onClick={handleDisconnectGoogleCalendar}>
        ยกเลิกเชื่อมต่อ
      </Button>
    </>
  )}

  {!googleCalendarInfo.enabled && (
    <Tag color="default">ยังไม่เปิดใช้ config</Tag>
  )}

  {googleCalendarInfo.enabled && !googleCalendarInfo.configured && (
    <Tag color="orange">ยังไม่ได้ตั้งค่า OAuth</Tag>
  )}

  {showGoogleCalendar && googleCalendarInfo.errors?.length > 0 && (
    <Tag color="red">Google Calendar โหลดไม่ครบ</Tag>
  )}
</Space>

        {/*
        <TimelineSection year={year} loading={loading} tableData={tableData} columns={timelineColumns} />
        */}
      </Space>

      <EventDetailModal
        visible={modalVisible}
        year={year}
        event={selectedModalEvent}
        orgList={orgList}
        unitsByOrg={unitsByOrg}
        phaseGroups={phaseGroups}
        onClose={() => setModalVisible(false)}
        onUpdated={() => {
          loadYearData();
          if (showDuty) loadDutyData();
          setModalVisible(false);
        }}
        onDeleted={() => {
          loadYearData();
          if (showDuty) loadDutyData();
          setModalVisible(false);
        }}
      />

      <AddEventModal
        visible={addModalVisible}
        year={year}
        events={rawEvents}
        orgList={orgList}
        unitsByOrg={unitsByOrg}
        phaseGroups={phaseGroups}
        onCancel={() => setAddModalVisible(false)}
        onSuccess={() => {
          loadYearData();
          if (showDuty) loadDutyData();
          setAddModalVisible(false);
        }}
      />
    </>
  );
}

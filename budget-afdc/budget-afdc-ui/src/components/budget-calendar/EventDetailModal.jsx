// src/components/budget-calendar/EventDetailModal.jsx
import React, { useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import {
  Modal,
  Button,
  Typography,
  Form,
  Input,
  DatePicker,
  Select,
  message,
  Checkbox,
  Spin,
  Upload,
  Space,
} from "antd";
import { UploadOutlined } from "@ant-design/icons";

import { PHASE_GROUPS, STATUS_SELECT_OPTIONS } from "../../config/budgetCalendarConfig";
import { useAuth } from "../../context/AuthContext";

// ✅ person search service (RDP)
//import { searchPersonByName, useDebouncedCallback, toUnitGroupCode00, getAuthToken } from "../../services/person.service";
import { useDebouncedCallback, toUnitGroupCode00, getAuthToken } from "../../services/person.service";
const { Text } = Typography;
const { TextArea } = Input;

const API_BASE = import.meta.env.VITE_API_URL || "";
const EVENT_COLOR_PRESETS = [
  "#1677ff",
  "#52c41a",
  "#faad14",
  "#ff4d4f",
  "#13c2c2",
  "#722ed1",
  "#eb2f96",
  "#8c8c8c",
];
const DEFAULT_EVENT_COLOR = EVENT_COLOR_PRESETS[0];

/* ===== Helper: สร้าง EVENT_ID อัตโนมัติจากปี + events เดิม ===== */
function generateNextEventId(year, events = []) {
  const prefix = `${year}-`;
  const nums = (events || [])
    .map((e) => String(e?.EVENT_ID || ""))
    .filter((id) => id.startsWith(prefix))
    .map((id) => parseInt(id.slice(prefix.length), 10))
    .filter((n) => Number.isFinite(n));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `${prefix}${String(next).padStart(3, "0")}`;
}

function toHexOrNull(c) {
  if (!c) return null;
  if (typeof c === "string") return c;
  if (typeof c?.toHexString === "function") return c.toHexString();
  return null;
}

function EventColorSwatches({ value, onChange, disabled }) {
  const selectedValue = toHexOrNull(value) || "";

  return (
    <Space wrap size={8}>
      {EVENT_COLOR_PRESETS.map((color) => {
        const selected = selectedValue.toLowerCase() === color.toLowerCase();

        return (
          <Button
            key={color}
            htmlType="button"
            type="text"
            disabled={disabled}
            aria-label={`เลือกสี ${color}`}
            onClick={() => onChange?.(color)}
            style={{
              width: 34,
              height: 34,
              padding: 0,
              background: color,
              border: selected ? "3px solid #111827" : "1px solid #d9d9d9",
              boxShadow: selected ? `0 0 0 2px ${color}33` : "none",
            }}
          />
        );
      })}
      <Button htmlType="button" disabled={disabled} onClick={() => onChange?.(DEFAULT_EVENT_COLOR)}>
        ค่าเริ่มต้น
      </Button>
    </Space>
  );
}

function pickUnitLabel(u) {
  return String(
    u?.org_name ||
      u?.nameAcm ||
      u?.nameFull ||
      u?.orgName ||
      u?.unitName ||
      u?.name ||
      u?.label ||
      ""
  ).trim();
}

function pickUnitCode(u) {
  return String(
    u?.unitCode ||
      u?.unit_code ||
      u?.org_code ||
      u?.orgCode ||
      u?.code ||
      u?.value ||
      ""
  ).trim();
}

function normalizeWorkersFromEvent(ev, user) {
  if (Array.isArray(ev?.WORKERS) && ev.WORKERS.length) {
    return ev.WORKERS.map((w) => ({
      personId: w?.personId || "",
      username: w?.username || "",
      fullName: w?.fullName || w?.person || w?.name || "",
      unitCode: w?.unitCode || "",
      unitName: w?.unitName || "",
      role: w?.role || "ผู้ปฏิบัติงาน",
      workerStatus: w?.workerStatus || "CONFIRMED",
    }));
  }

  // legacy: personId/username/email อยู่ระดับ event
  const legacyName = ev?.fullName || ev?.person || ev?.name || "";
  const legacyHasAny = ev?.personId || ev?.username || legacyName;
  if (legacyHasAny) {
    return [
      {
        personId: ev?.personId || "",
        username: ev?.username || "",
        fullName: legacyName || "",
        unitCode: ev?.unitCode || "",
        unitName: ev?.unitName || ev?.unit || "",
        role: "ผู้ปฏิบัติงาน",
        workerStatus: "CONFIRMED",
      },
    ];
  }

  // default: ใส่ผู้ login เป็นคนแรก
  const mePersonId = user?.authz?.personId || user?.personId || user?.id || user?.username || "";
  const meUsername = user?.authz?.username || user?.username || user?.user || "";
  const meName =
    user?.fullName ||
    user?.biogName ||
    user?.displayName ||
    user?.name ||
    meUsername ||
    mePersonId ||
    "";
  const meUnitCode =
    user?.authz?.orgUnitCode ||
    user?.orgUnitCode ||
    user?.authz?.unitGroupCode ||
    user?.unitGroupCode ||
    user?.unitCode ||
    user?.biogUnitCode ||
    "";
  const meUnitName =
    user?.authz?.orgUnitName ||
    user?.orgUnitName ||
    user?.unitNameFull ||
    user?.unitName ||
    user?.biogUnitname ||
    "";
  const hasMe = mePersonId || meUsername || meName;
  if (hasMe) {
    return [
      {
        personId: mePersonId,
        username: meUsername,
        fullName: meName,
        unitCode: meUnitCode,
        unitName: meUnitName,
        role: "ผู้ปฏิบัติงาน",
        workerStatus: "CONFIRMED",
      },
    ];
  }

  return [];
}

function normalizeOfficialOrderFromEvent(ev) {
  const oo = ev?.OFFICIAL_ORDER;
  if (oo && typeof oo === "object") {
    return {
      hasOrder: !!oo.hasOrder,
      orderNo: oo.orderNo || "",
      orderDate: oo.orderDate || "",
    };
  }
  const hasOrder =
    ev?.HAS_OFFICIAL_ORDER === true ||
    Number(ev?.HAS_OFFICIAL_ORDER) === 1 ||
    ev?.OFFICIAL_ORDER_FLAG === true ||
    Number(ev?.OFFICIAL_ORDER_FLAG) === 1;

  return {
    hasOrder: !!hasOrder,
    orderNo: ev?.ORDER_NO || "",
    orderDate: ev?.ORDER_DATE || "",
  };
}

// ✅ แนบข้อมูลผู้บันทึก + หน่วยบันทึก ลงใน payload (audit fields)
function attachAuditFields(payload, user) {
  const unitCode =
    user?.authz?.orgUnitCode ||
    user?.orgUnitCode ||
    user?.authz?.unitGroupCode ||
    user?.unitGroupCode ||
    user?.unitCode ||
    user?.biogUnitCode ||
    "";
  const unitGroupCode = normalizeCalendarUnitCode(unitCode);

  const unitNameAcm = user?.unitNameAcm || user?.unit?.nameAcm || "";
  const unitName =
    unitNameAcm ||
    user?.authz?.orgUnitName ||
    user?.orgUnitName ||
    user?.biogUnitname ||
    user?.unitNameFull ||
    user?.unit?.nameFull ||
    "";

  return {
    ...payload,
    personId: user?.authz?.personId || user?.personId || user?.id || user?.username || "",
    username: user?.authz?.username || user?.username || user?.user || "",
    email: user?.email || "",
    unitCode,
    unitGroupCode,
    unitName,
    unitNameAcm,
    department: user?.department || "",
  };
}

/* ===== Helper: โหลด “กอง (unitType=8)” จาก /api/org (cache) ===== */
let __allUnitsCache = null;
let __allUnitsPromise = null;

async function fetchAllUnitsOnce() {
  if (__allUnitsCache) return __allUnitsCache;
  if (__allUnitsPromise) return __allUnitsPromise;

  __allUnitsPromise = (async () => {
    let res = await fetch(`${API_BASE}/api/org?unitType=8`);
    if (!res.ok) {
      res = await fetch(`${API_BASE}/api/org?type=8`);
    }
    if (!res.ok) {
      res = await fetch(`${API_BASE}/api/org/groups`);
    }

    if (!res.ok) throw new Error(`โหลดหน่วยงานไม่สำเร็จ (HTTP ${res.status})`);

    const data = await res.json();
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.items)
      ? data.items
      : [];

    __allUnitsCache = list;
    return list;
  })();

  return __allUnitsPromise;
}

async function fetchPersonsByName(keyword, authToken) {
  const q = String(keyword || "").trim();
  if (q.length < 2) return [];

  const url = `${API_BASE}/api/person/search-by-name?name=${encodeURIComponent(q)}`;

  const headers1 = { Accept: "application/json" };
  if (authToken) headers1.Authorization = `Bearer ${authToken}`;

  let res = await fetch(url, { headers: headers1 });

  // บาง backend ต้องการ Authorization แบบไม่ใส่ Bearer
  if (!res.ok) {
    const headers2 = { Accept: "application/json" };
    if (authToken) headers2.Authorization = authToken;
    res = await fetch(url, { headers: headers2 });
  }

  let json = {};
  try {
    json = await res.json();
  } catch {
    json = {};
  }

  if (!res.ok) {
    throw new Error(
      json?.message ||
        json?.error ||
        json?.raw?.message ||
        `ค้นหาบุคคลไม่สำเร็จ (HTTP ${res.status})`
    );
  }

  const rows = Array.isArray(json)
    ? json
    : Array.isArray(json?.data)
    ? json.data
    : Array.isArray(json?.items)
    ? json.items
    : Array.isArray(json?.results)
    ? json.results
    : Array.isArray(json?.content)
    ? json.content
    : [];

  return rows;
}



function pickDefaultResponsibleUnitCode00(user, unitOptions) {
  const unitCode =
    user?.authz?.orgUnitCode ||
    user?.orgUnitCode ||
    user?.authz?.unitGroupCode ||
    user?.unitGroupCode ||
    user?.unitCode ||
    user?.biogUnitCode ||
    "";
  const ug00 = normalizeCalendarUnitCode(unitCode);
  const found = unitOptions?.some((o) => String(o.value) === String(ug00));
  return found ? ug00 : (ug00 || unitOptions?.[0]?.value || "");
}

function normalizeCalendarUnitCode(v) {
  const raw = String(v || "").trim();
  if (!raw) return "";
  return toUnitGroupCode00(raw) || raw;
}

function normFile(e) {
  if (Array.isArray(e)) return e;
  return e?.fileList || [];
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function normalizeAttachments(fileList = []) {
  const files = Array.isArray(fileList) ? fileList : [];
  const attachments = [];

  for (const item of files) {
    if (item?.base64 || item?.url) {
      attachments.push({
        uid: item.uid,
        name: item.name,
        size: item.size || 0,
        type: item.type || "",
        base64: item.base64 || "",
        url: item.url || "",
      });
      continue;
    }

    const file = item?.originFileObj;
    if (!file) continue;
    const base64 = await fileToBase64(file);
    attachments.push({
      uid: item.uid,
      name: item.name || file.name,
      size: file.size || item.size || 0,
      type: file.type || item.type || "",
      base64,
    });
  }

  return attachments;
}

export default function EventDetailModal({
  visible,
  year,
  events = [], // ✅ สำหรับ generate EVENT_ID ตอนเพิ่ม
  event, // ✅ ถ้ามี = แก้ไข, ถ้าไม่มี = เพิ่ม
  initialDate,
  onClose,
  onUpdated, // ✅ callback หลัง save สำเร็จ (ทั้ง add/edit)
  onDeleted,
}) {
  const { user, token } = useAuth();

  // ✅ token สำหรับเรียก PERSON_API (Header: Authorization: <token>)
  const authToken = useMemo(() => {
    return (
      String(token || "").trim() ||
      String(user?.token || "").trim() ||
      String(user?.accessToken || "").trim() ||
      String(user?.authToken || "").trim() ||
      getAuthToken()
    );
  }, [token, user]);
  const [form] = Form.useForm();
  const [modal, contextHolder] = Modal.useModal();
  const [selectedEventColor, setSelectedEventColor] = useState("");

  //const isAdmin = String(user?.role || "").toLowerCase() === "admin";
  const isAdmin = ["admin", "system_manager", "manager"].includes(
  String(user?.role || "").trim().toLowerCase()
);
  const userUG00 = useMemo(
    () =>
      normalizeCalendarUnitCode(
        user?.authz?.orgUnitCode ||
          user?.orgUnitCode ||
          user?.authz?.unitGroupCode ||
          user?.unitGroupCode ||
          user?.unitCode ||
          user?.biogUnitCode ||
          ""
      ),
    [user]
  );
  const loginWorker = useMemo(() => normalizeWorkersFromEvent(null, user)[0] || null, [user]);

  const [unitOptions, setUnitOptions] = useState([]);
  const [loadingUnits, setLoadingUnits] = useState(false);

  // ===== Person search state =====
  const [personOptions, setPersonOptions] = useState([]);
  const [personLoading, setPersonLoading] = useState(false);
  const [selectedPersonValue, setSelectedPersonValue] = useState(null);

  const workersCount = useMemo(() => {
    const w = form.getFieldValue("WORKERS");
    return Array.isArray(w) ? w.length : 0;
  }, [form]);

  const phaseOptions = useMemo(() => {
    const list = Array.isArray(PHASE_GROUPS) ? PHASE_GROUPS : [];
    const base = list.map((x) => ({ value: x, label: x }));
    return [{ value: "ไม่ระบุ", label: "ไม่ระบุ" }, ...base];
  }, []);

  const statusOptions = useMemo(() => {
    const base = Array.isArray(STATUS_SELECT_OPTIONS)
      ? STATUS_SELECT_OPTIONS
      : [
          { value: "PLANNED", label: "แผน" },
          { value: "IN_PROGRESS", label: "ดำเนินการ" },
          { value: "DONE", label: "แล้วเสร็จ" },
          { value: "DELAY", label: "ล่าช้า" },
          { value: "CANCEL", label: "ยกเลิก" },
        ];
    return [{ value: "ไม่ระบุ", label: "ไม่ระบุ" }, ...base];
  }, []);

  const priorityOptions = useMemo(
    () => [
      { value: "ไม่ระบุ", label: "ไม่ระบุ" },
      { value: "LOW", label: "ต่ำ" },
      { value: "MEDIUM", label: "กลาง" },
      { value: "HIGH", label: "สูง" },
      { value: "CRITICAL", label: "วิกฤต" },
    ],
    []
  );

  const workerRoleOptions = useMemo(
    () => [
      { value: "ผู้ปฏิบัติงาน", label: "ผู้ปฏิบัติงาน" },
      { value: "หัวหน้าชุด", label: "หัวหน้าชุด" },
      { value: "ผู้ประสานงาน", label: "ผู้ประสานงาน" },
      { value: "ผู้บันทึก", label: "ผู้บันทึก" },
    ],
    []
  );

  const workerStatusOptions = useMemo(
    () => [
      { value: "PENDING", label: "รอยืนยัน" },
      { value: "CONFIRMED", label: "ยืนยันแล้ว" },
      { value: "REJECTED", label: "ปฏิเสธ" },
      { value: "COMPLETED", label: "เสร็จสิ้น" },
    ],
    []
  );

  // ===== Load units =====
  useEffect(() => {
    let cancelled = false;
    if (!visible) return;

    (async () => {
      try {
        setLoadingUnits(true);
        const units = await fetchAllUnitsOnce();
        
        const map = new Map();

        (units || []).forEach((u) => {
          const code00 = normalizeCalendarUnitCode(pickUnitCode(u));
          const label = pickUnitLabel(u);

          if (!code00 || !label) return;

          if (!map.has(code00)) {
            map.set(code00, { value: code00, label });
          }
        });

        const loginUnitCode = normalizeCalendarUnitCode(
          user?.authz?.orgUnitCode ||
            user?.orgUnitCode ||
            user?.authz?.unitGroupCode ||
            user?.unitGroupCode ||
            user?.unitCode ||
            user?.biogUnitCode ||
            ""
        );
        const loginUnitName =
          user?.authz?.orgUnitName ||
          user?.orgUnitName ||
          user?.unitNameFull ||
          user?.unitName ||
          user?.biogUnitname ||
          "";

        if (loginUnitCode && !map.has(loginUnitCode)) {
          map.set(loginUnitCode, { value: loginUnitCode, label: loginUnitName || loginUnitCode });
        }

        const opts = Array.from(map.values()).sort((a, b) =>
          String(a.label).localeCompare(String(b.label), "th")
        );


        if (!cancelled) setUnitOptions(opts);
      } catch (e) {
        console.error(e);
        if (!cancelled) message.error(e.message || "โหลดรายชื่อหน่วยไม่สำเร็จ");
      } finally {
        if (!cancelled) setLoadingUnits(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, user]);

  // ===== Init form values (edit) =====
  useEffect(() => {
    if (!visible) return;
    if (!event) return;

    const tagsString = Array.isArray(event.TAGS) ? event.TAGS.join(", ") : "";
    const defaultResponsibleCode00 = pickDefaultResponsibleUnitCode00(user, unitOptions);

    const workers = normalizeWorkersFromEvent(event, user);
    const initialColor = toHexOrNull(event.EVENT_COLOR) || "";
    setSelectedEventColor(initialColor);
    form.resetFields();
    form.setFieldsValue({
      EVENT_ID: event.EVENT_ID,
      PHASE_GROUP: event.PHASE_GROUP || "ไม่ระบุ",
      PHASE_NAME: event.TITLE || event.PHASE_NAME || "",
      TITLE: event.TITLE || event.PHASE_NAME || "",
      EVENT_COLOR: initialColor || null,
      dateRange:
        event.START_DATE && event.END_DATE ? [dayjs(event.START_DATE), dayjs(event.END_DATE)] : undefined,
      STATUS_CODE: event.STATUS_CODE || "ไม่ระบุ",
      PRIORITY_LEVEL: event.PRIORITY_LEVEL || "ไม่ระบุ",
      RESPONSIBLE_UNIT_CODE:
        normalizeCalendarUnitCode(event.LOGIN_UNIT?.code || event.RESPONSIBLE_UNIT_CODE) || defaultResponsibleCode00 || "",
      TAGS: tagsString,
      REMARK: event.DESCRIPTION || event.REMARK || "",
      DESCRIPTION: event.DESCRIPTION || event.REMARK || "",
      ATTACHMENTS: (Array.isArray(event.ATTACHMENTS) ? event.ATTACHMENTS : []).map((file, index) => ({
        uid: file.uid || `saved-${index}`,
        name: file.name || `attachment-${index + 1}`,
        status: "done",
        size: file.size || 0,
        type: file.type || "",
        base64: file.base64 || "",
        url: file.url || "",
      })),
      PUBLIC_FLAG: Number(event.PUBLIC_FLAG) === 1,

      // ✅ NEW
      OFFICIAL_ORDER_HAS: false,
      OFFICIAL_ORDER_NO: "",
      OFFICIAL_ORDER_DATE: null,
      WORKERS: workers,
    });

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, event, user, unitOptions]);

  // ===== Init form values (create) =====
  useEffect(() => {
    if (!visible) return;
    if (event) return;

    const nextId = generateNextEventId(year, Array.isArray(events) ? events : []);
    const defaultResponsibleCode00 = pickDefaultResponsibleUnitCode00(user, unitOptions);

    const defaultResp = isAdmin ? (defaultResponsibleCode00 || "") : (userUG00 || defaultResponsibleCode00 || "");

    const workers = normalizeWorkersFromEvent(null, user);
    const defaultDate = initialDate ? dayjs(initialDate) : null;
    setSelectedEventColor(DEFAULT_EVENT_COLOR);

    form.resetFields();
    form.setFieldsValue({
      EVENT_ID: nextId,
      PHASE_GROUP: "ไม่ระบุ",
      STATUS_CODE: "ไม่ระบุ",
      PRIORITY_LEVEL: "ไม่ระบุ",
      PUBLIC_FLAG: false,
      EVENT_COLOR: DEFAULT_EVENT_COLOR,
      TITLE: "",
      DESCRIPTION: "",
      ATTACHMENTS: [],
      dateRange: defaultDate?.isValid() ? [defaultDate, defaultDate] : undefined,
      RESPONSIBLE_UNIT_CODE: defaultResp,

      // ✅ NEW
      OFFICIAL_ORDER_HAS: false,
      OFFICIAL_ORDER_NO: "",
      OFFICIAL_ORDER_DATE: null,
      WORKERS: workers,
    });

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, event, year, events, user, unitOptions, isAdmin, userUG00, initialDate]);

  const canEditThisEvent = useMemo(() => {
    if (isAdmin) return true;
    // create: อนุญาตได้
    if (!event) return true;

    const evUG00 = normalizeCalendarUnitCode(event?.LOGIN_UNIT?.code || event?.RESPONSIBLE_UNIT_CODE || event?.unitCode || event?.unitGroupCode || "");
    return !!userUG00 && !!evUG00 && String(userUG00) === String(evUG00);
  }, [event, isAdmin, userUG00]);

  // ===== Debounced person search =====
  const debouncedSearchPerson = useDebouncedCallback(async (kw) => {
  const q = String(kw || "").trim();

  if (q.length < 2) {
    setPersonOptions([]);
    return;
  }

  try {
    setPersonLoading(true);

    const list = await fetchPersonsByName(q, authToken);

    const opts = (list || [])
      .map((p) => {
        const personId = String(
          p?.personId || p?.id || p?.pid || p?.PERSON_ID || p?.person_id || ""
        ).trim();

        const fullName = String(
          p?.fullName ||
            p?.name ||
            p?.personName ||
            p?.PERSON_NAME ||
            p?.biogName ||
            [p?.rankName, p?.firstName, p?.lastName].filter(Boolean).join(" ") ||
            ""
        ).trim();

        const unitCode = String(
          p?.unitCode || p?.biogUnitCode || p?.unit_code || ""
        ).trim();

        const unitName = String(
          p?.unitName || p?.biogUnitname || p?.unit_name || ""
        ).trim();

        if (!personId || !fullName) return null;

        return {
          value: personId,
          label: fullName,
          raw: {
            ...p,
            personId,
            fullName,
            unitCode,
            unitName,
          },
        };
      })
      .filter(Boolean);

    setPersonOptions(opts);
  } catch (e) {
    console.error("search person error:", e);
    setPersonOptions([]);
    message.error(e.message || "ค้นหารายชื่อไม่สำเร็จ");
  } finally {
    setPersonLoading(false);
  }
}, 500);

  const handleAddWorker = () => {
    if (!selectedPersonValue) return;
    const opt = personOptions.find((o) => String(o.value) === String(selectedPersonValue));
    if (!opt?.raw) return;

    const p = opt.raw;
    const current = form.getFieldValue("WORKERS");
    const arr = Array.isArray(current) ? [...current] : [];

    const personId = String(p.personId || p.id || p.pid || p.PERSON_ID || "").trim();
    if (personId && arr.some((w) => String(w?.personId || "").trim() === personId)) {
      message.warning("เพิ่มผู้ปฏิบัติงานคนนี้แล้ว");
      return;
    }

    const worker = {
      personId,
      username: p.username || p.userName || "",
      fullName: opt.label,
      unitCode: p.unitCode || p.biogUnitCode || "",
      unitName: p.unitName || p.biogUnitname || "",
      role: "ผู้ปฏิบัติงาน",
      workerStatus: "CONFIRMED",
    };

    form.setFieldsValue({ WORKERS: [...arr, worker] });
    setSelectedPersonValue(null);
    message.success("เพิ่มผู้ปฏิบัติงานแล้ว");
  };

  const handleRemoveAllWorkers = () => {
    modal.confirm({
      title: "ล้างผู้ปฏิบัติงานทั้งหมด?",
      content: "ระบบจะลบรายชื่อผู้ปฏิบัติงานที่ถูกเก็บไว้ (แต่ไม่ได้แสดงรายชื่อ)",
      okText: "ล้าง",
      okType: "danger",
      cancelText: "ยกเลิก",
      onOk: () => {
        form.setFieldsValue({ WORKERS: [] });
        message.success("ล้างผู้ปฏิบัติงานแล้ว");
      },
    });
  };

  const handleFinish = async (values) => {
    // ✅ กันชั้นหน้า: non-admin ห้ามแก้ข้ามกอง (เฉพาะ edit)
    if (event && !canEditThisEvent) {
      message.error("คุณไม่มีสิทธิ์แก้ไขกิจกรรมของหน่วยงานอื่น");
      return;
    }

    try {
      const { dateRange, TAGS, PUBLIC_FLAG } = values;
      const rest = { ...values };
      delete rest.dateRange;
      delete rest.TAGS;
      delete rest.PUBLIC_FLAG;
      delete rest.OFFICIAL_ORDER_HAS;
      delete rest.OFFICIAL_ORDER_NO;
      delete rest.OFFICIAL_ORDER_DATE;

      if (!dateRange || dateRange.length !== 2) {
        message.error("กรุณาเลือกช่วงวันที่เริ่มต้นและสิ้นสุด");
        return;
      }

      const [start, end] = dateRange;

      // ✅ unit code00 จาก select
      const responsibleCode00 = isAdmin
        ? String(rest.RESPONSIBLE_UNIT_CODE || "").trim()
        : String(userUG00 || "").trim();

      if (!responsibleCode00) {
        message.error("ไม่พบรหัสหน่วยของผู้ใช้งาน (unitGroupCode)");
        return;
      }

      const responsibleName = String(
        unitOptions.find((o) => String(o.value) === responsibleCode00)?.label ||
          user?.authz?.orgUnitName ||
          user?.orgUnitName ||
          user?.biogUnitname ||
          ""
      ).trim();

      const workersFromForm = Array.isArray(values.WORKERS) ? values.WORKERS : [];
      const workers = workersFromForm.length ? workersFromForm : normalizeWorkersFromEvent(null, user);

      const pickedEventColor = toHexOrNull(values.EVENT_COLOR) || toHexOrNull(selectedEventColor);

      const basePayload = {
        EVENT_ID: rest.EVENT_ID,
        PHASE_GROUP: rest.PHASE_GROUP || "ไม่ระบุ",
        PHASE_NAME: rest.PHASE_NAME,
        START_DATE: start.format("YYYY-MM-DD"),
        END_DATE: end.format("YYYY-MM-DD"),
        BUDGET_YEAR: year,

        STATUS_CODE: rest.STATUS_CODE === "ไม่ระบุ" ? null : rest.STATUS_CODE,
        PRIORITY_LEVEL:
          rest.PRIORITY_LEVEL === "ไม่ระบุ" ? null : String(rest.PRIORITY_LEVEL || "").trim() || null,

        EVENT_COLOR: pickedEventColor,

        RESPONSIBLE_UNIT_CODE: responsibleCode00,
        RESPONSIBLE_UNIT_NAME: responsibleName,

        OFFICIAL_ORDER: {
          hasOrder: false,
          orderNo: "",
          orderDate: "",
        },

        WORKERS: workers,

        REMARK: rest.REMARK || "",
        TAGS: TAGS
          ? String(TAGS)
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean)
          : [],
        PUBLIC_FLAG: PUBLIC_FLAG ? 1 : 0,
      };

      const loginPerson = workers[0] || normalizeWorkersFromEvent(null, user)[0] || {};
      const attachments = await normalizeAttachments(values.ATTACHMENTS);
      const title = String(values.TITLE || rest.PHASE_NAME || "").trim();
      const newPayload = {
        EVENT_ID: rest.EVENT_ID,
        TITLE: title,
        DESCRIPTION: String(values.DESCRIPTION || rest.REMARK || "").trim(),
        START_DATE: start.format("YYYY-MM-DD"),
        END_DATE: end.format("YYYY-MM-DD"),
        BUDGET_YEAR: year,
        EVENT_COLOR: pickedEventColor,
        ATTACHMENTS: attachments,
        LOGIN_USER: {
          personId: loginPerson.personId || user?.authz?.personId || user?.personId || user?.id || "",
          username: loginPerson.username || user?.authz?.username || user?.username || "",
          fullName: loginPerson.fullName || user?.fullName || user?.biogName || user?.username || "",
          email: user?.email || "",
        },
        LOGIN_UNIT: {
          code: responsibleCode00,
          name: responsibleName,
        },
      };

      const payload = newPayload;

      const url = event
        ? `${API_BASE}/api/budgetcalendar/${year}/event/${encodeURIComponent(event.EVENT_ID)}`
        : `${API_BASE}/api/budgetcalendar/${year}/event`;

      const method = event ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        let msg = `บันทึกไม่สำเร็จ (status ${res.status})`;
        try {
          const errJson = await res.json();
          if (errJson && errJson.error) msg = errJson.error;
        } catch {}
        throw new Error(msg);
      }

      await res.json();
      message.success(event ? "บันทึกการแก้ไขกิจกรรมเรียบร้อย" : "เพิ่มกิจกรรมเรียบร้อย");
      onUpdated?.();
      onClose?.();
    } catch (err) {
      console.error(err);
      message.error(err.message || "เกิดข้อผิดพลาดในการบันทึกข้อมูล");
    }
  };

  const handleDelete = () => {
  if (!event) return;

  if (!canEditThisEvent) {
    message.error("คุณไม่มีสิทธิ์ลบกิจกรรมของหน่วยงานอื่น");
    return;
  }

  modal.confirm({
    title: "ยืนยันการลบกิจกรรมนี้?",
    content: (
      <span>
        คุณต้องการลบ <strong>{event.EVENT_ID} - {event.TITLE || event.PHASE_NAME}</strong> ใช่หรือไม่
      </span>
    ),
    okText: "ลบกิจกรรม",
    okType: "danger",
    cancelText: "ยกเลิก",
    onOk: async () => {
      try {
        const id = encodeURIComponent(event.EVENT_ID);

        const responsibleCode00 = normalizeCalendarUnitCode(
          event?.RESPONSIBLE_UNIT_CODE || event?.unitCode || event?.unitGroupCode || ""
        );

        const responsibleName =
          String(event?.RESPONSIBLE_UNIT_NAME || "").trim() ||
          String(unitOptions.find((o) => String(o.value) === String(responsibleCode00))?.label || "").trim();

        const deletePayload = attachAuditFields(
          {
            EVENT_ID: event.EVENT_ID,
            BUDGET_YEAR: year,
            RESPONSIBLE_UNIT_CODE: responsibleCode00,
            RESPONSIBLE_UNIT_NAME: responsibleName,
          },
          user
        );

        const headers = {
          "Content-Type": "application/json",
          "X-User-Role": String(user?.role || ""),
          "X-User-UnitGroupCode": String(userUG00 || ""),
          "X-User-Unit-Group-Code": String(userUG00 || ""),
        };

        if (authToken) {
          headers.Authorization = `Bearer ${authToken}`;
        }

        const res = await fetch(`${API_BASE}/api/budgetcalendar/${year}/event/${id}`, {
          method: "DELETE",
          headers,
          body: JSON.stringify(deletePayload),
        });

        if (!res.ok) {
          let msg = `ลบไม่สำเร็จ (status ${res.status})`;
          try {
            const err = await res.json();
            if (err?.error) msg = err.error;
          } catch {}
          throw new Error(msg);
        }

        message.success("ลบกิจกรรมเรียบร้อย");
        onDeleted?.();
        onClose?.();
      } catch (err) {
        console.error(err);
        message.error(err.message || "เกิดข้อผิดพลาดในการลบกิจกรรม");
      }
    },
  });
};

  return (
    <>
      {contextHolder}

      <Modal
        open={visible}
        title={event ? `แก้ไขกิจกรรม: ${event.EVENT_ID || ""}` : `เพิ่มกิจกรรมใหม่ ปี ${year}`}
        onCancel={onClose}
        centered
        width={720}
        footer={[
          event ? (
            <Button key="delete" danger onClick={handleDelete} disabled={!canEditThisEvent}>
              ลบกิจกรรม
            </Button>
          ) : null,
          <Button key="cancel" onClick={onClose}>
            ยกเลิก
          </Button>,
          <Button key="save" type="primary" onClick={() => form.submit()} disabled={event ? !canEditThisEvent : false}>
            บันทึก
          </Button>,
        ].filter(Boolean)}
      >
        {loadingUnits ? (
          <div style={{ padding: 24, textAlign: "center" }}>
            <Spin />
          </div>
        ) : (
          <>
            {event && !canEditThisEvent && (
              <div style={{ marginBottom: 12 }}>
                <Text type="warning">คุณไม่มีสิทธิ์แก้ไขกิจกรรมของหน่วยงานอื่น (ยกเว้นผู้ดูแลระบบ)</Text>
              </div>
            )}

            {!isAdmin && !event && (
              <div style={{ marginBottom: 12 }}>
                <Text type="secondary">หมายเหตุ: คุณสามารถเพิ่มกิจกรรมได้เฉพาะหน่วยของตนเอง</Text>
              </div>
            )}

            <Form form={form} layout="vertical" onFinish={handleFinish}>
              <Form.Item label="รหัสเหตุการณ์ (EVENT_ID)" name="EVENT_ID">
                <Input disabled />
              </Form.Item>

              <Form.Item
                label="ขั้นตอนกระบวนการทำงาน (PHASE_GROUP)"
                name="PHASE_GROUP"
                hidden
                rules={[{ required: true, message: "กรุณาเลือกกลุ่มขั้นตอน" }]}
              >
                <Select options={phaseOptions} disabled={event ? !canEditThisEvent : false} />
              </Form.Item>

              <Form.Item
                label="ชื่องาน"
                name="TITLE"
                rules={[{ required: true, message: "กรุณาระบุชื่อ / กิจกรรม" }]}
              >
                <TextArea
                  rows={3}
                  placeholder="ระบุชื่องาน"
                  showCount
                  maxLength={500}
                  disabled={event ? !canEditThisEvent : false}
                />
              </Form.Item>

              <Form.Item label="ตารางสีพื้น" name="EVENT_COLOR">
                <EventColorSwatches disabled={event ? !canEditThisEvent : false} />
              </Form.Item>

              <Form.Item
                label="วันที่กิจกรรม - ถึงวันที่"
                name="dateRange"
                rules={[{ required: true, message: "กรุณาเลือกช่วงวันที่เริ่มต้นและสิ้นสุด" }]}
              >
                <DatePicker.RangePicker format="YYYY-MM-DD" style={{ width: "100%" }} disabled={event ? !canEditThisEvent : false} />
              </Form.Item>

              <Form.Item label="สถานะ (STATUS_CODE)" name="STATUS_CODE" hidden rules={[{ required: true, message: "กรุณาเลือกสถานะ" }]}>
                <Select options={statusOptions} disabled={event ? !canEditThisEvent : false} />
              </Form.Item>

              <Form.Item label="ความสำคัญ (PRIORITY_LEVEL)" name="PRIORITY_LEVEL" hidden rules={[{ required: true, message: "กรุณาเลือกความสำคัญ" }]}>
                <Select options={priorityOptions} disabled={event ? !canEditThisEvent : false} />
              </Form.Item>

             <Form.Item
  label="หน่วยรับผิดชอบ (RESPONSIBLE_UNIT_CODE)"
  name="RESPONSIBLE_UNIT_CODE"
  hidden
  rules={[{ required: true, message: "กรุณาเลือกหน่วยรับผิดชอบ" }]}
>
  <Select
    showSearch
    optionFilterProp="label"
    placeholder="เลือกหน่วยรับผิดชอบ"
    options={unitOptions}
    disabled={!isAdmin || (event ? !canEditThisEvent : false)}
  />
</Form.Item>

              <Form.Item label="แท็ก (คั่นด้วย , )" name="TAGS" hidden>
                <Input placeholder="เช่น OT, ประชุม" disabled={event ? !canEditThisEvent : false} />
              </Form.Item>

              <Form.Item label="รายละเอียดเพิ่ม" name="DESCRIPTION">
                <TextArea rows={4} placeholder="รายละเอียดเพิ่มเติม" disabled={event ? !canEditThisEvent : false} />
              </Form.Item>

              <Form.Item
                label="แนบไฟล์"
                name="ATTACHMENTS"
                valuePropName="fileList"
                getValueFromEvent={normFile}
              >
                <Upload beforeUpload={() => false} multiple disabled={event ? !canEditThisEvent : false}>
                  <Button icon={<UploadOutlined />}>เลือกไฟล์</Button>
                </Upload>
              </Form.Item>

              <Form.Item name="PUBLIC_FLAG" valuePropName="checked" hidden>
                <Checkbox disabled={event ? !canEditThisEvent : false}>แสดงแบบสาธารณะ (PUBLIC)</Checkbox>
              </Form.Item>

              {/* ✅ คำสั่งราชการ */}
              <div style={{ display: "none", padding: 12, border: "1px solid #f0f0f0", borderRadius: 8, marginBottom: 12 }}>
                <Text strong>คำสั่งราชการ</Text>
                <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 12 }}>
                  <Form.Item name="OFFICIAL_ORDER_HAS" valuePropName="checked" style={{ marginBottom: 0 }}>
                    <Checkbox disabled={event ? !canEditThisEvent : false}>มีคำสั่ง</Checkbox>
                  </Form.Item>
                </div>

                <Form.Item shouldUpdate noStyle>
                  {() => {
                    const has = false;
                    if (!has) return null;
                    return (
                      <div style={{ marginTop: 8 }}>
                        <Form.Item
                          label="เลขที่คำสั่ง"
                          name="OFFICIAL_ORDER_NO"
                          rules={[{ required: true, message: "กรุณาระบุเลขที่คำสั่ง" }]}
                        >
                          <Input placeholder="เช่น สปช.ทหาร 123/2569" disabled={event ? !canEditThisEvent : false} />
                        </Form.Item>

                        <Form.Item label="วันที่คำสั่ง" name="OFFICIAL_ORDER_DATE" rules={[{ required: true, message: "กรุณาเลือกวันที่คำสั่ง" }]}>
                          <DatePicker style={{ width: "100%" }} format="YYYY-MM-DD" disabled={event ? !canEditThisEvent : false} />
                        </Form.Item>
                      </div>
                    );
                  }}
                </Form.Item>
              </div>

              {/* ✅ ผู้บันทึกรายการ: ใช้ข้อมูลจาก login */}
              <div style={{ padding: 12, border: "1px solid #f0f0f0", borderRadius: 8, marginBottom: 12 }}>
                <Text strong>ผู้บันทึกรายการ</Text>
                <div style={{ marginTop: 8 }}>
                  <Text>
                    {loginWorker?.fullName || loginWorker?.username || "-"}
                    {loginWorker?.unitName ? ` (${loginWorker.unitName})` : ""}
                  </Text>
                  <div>
                    <Text type="secondary">
                      ใช้ข้อมูลผู้บันทึกรายการและหน่วยงานจากการ login
                    </Text>
                  </div>
                </div>
                <div style={{ marginTop: 8, display: "none", gap: 8 }}>
                  <Select
  showSearch
  allowClear
  style={{ flex: 1 }}
  placeholder="พิมพ์ชื่ออย่างน้อย 2 ตัวอักษร"
  filterOption={false}
  optionFilterProp="label"
  notFoundContent={personLoading ? <Spin size="small" /> : "ไม่พบรายชื่อ"}
  onSearch={debouncedSearchPerson}
  options={personOptions}
  loading={personLoading}
  value={selectedPersonValue}
  onChange={setSelectedPersonValue}
  disabled={event ? !canEditThisEvent : false}
/>
                  <Button type="primary" onClick={handleAddWorker} disabled={!selectedPersonValue || (event ? !canEditThisEvent : false)}>
                    เพิ่ม
                  </Button>
                </div>

                <div style={{ marginTop: 8, display: "none", justifyContent: "space-between", alignItems: "center" }}>
                  <Text type="secondary">บันทึกแล้ว {Array.isArray(form.getFieldValue("WORKERS")) ? form.getFieldValue("WORKERS").length : 0} คน</Text>
                  <Button danger size="small" onClick={handleRemoveAllWorkers} disabled={(event ? !canEditThisEvent : false) || (Array.isArray(form.getFieldValue("WORKERS")) ? form.getFieldValue("WORKERS").length === 0 : true)}>
                    ล้างทั้งหมด
                  </Button>
                </div>

                {/* ⚠️ ไม่แสดงรายชื่อ/รายละเอียด แต่เก็บไว้ในฟอร์ม */}
                <Form.Item name="WORKERS" style={{ display: "none" }}>
                  <Input />
                </Form.Item>
              </div>

              {/* (optional) ตั้งค่าพื้นฐาน role/status สำหรับ worker ใหม่ (เผื่ออยากให้เลือกก่อนกดเพิ่ม) */}
              <div style={{ display: "none" }}>
                <Select options={workerRoleOptions} />
                <Select options={workerStatusOptions} />
              </div>
            </Form>
          </>
        )}
      </Modal>
    </>
  );
}

// ✅ Backward-compatible: BudgetCalendar.jsx บางเวอร์ชัน import { AddEventModal }
//    ให้ใช้คอมโพเนนต์เดียวกัน แต่แมพ props ให้เข้ากับ EventDetailModal
export function AddEventModal({
  visible,
  year,
  events,
  onCancel,
  onSuccess,
  ...rest
}) {
  return (
    <EventDetailModal
      {...rest}
      visible={visible}
      year={year}
      events={events}
      event={null}
      onClose={onCancel}
      onUpdated={onSuccess}
      onDeleted={onSuccess}
    />
  );
}

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AutoComplete,
  Button,
  Card,
  DatePicker,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import dayjs from "dayjs";
import { useNavigate } from "react-router-dom";
import {
  dutyMeta,
  dutyListDays,
  dutyUpsertDay,
  dutyRemoveDay,
  dutyRemoveAssignee,
  dutyReplaceAssignee,
} from "../services/dutyService";
import { useAuth } from "../context/AuthContext";

const { Title, Text } = Typography;

const PERSON_API_URL =
  "https://asapi1.rtarf.mi.th/rdp-api-1.0.1/person/search-person-by-name";

function useDebouncedCallback(fn, delay = 450) {
  const t = useRef(null);
  return (...args) => {
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => fn(...args), delay);
  };
}

// ✅ unitGroupCode = 8 ตัวแรก + 00
const toUnitGroupCode00 = (v) => {
  const s = String(v || "").trim();
  if (!s) return "";
  const head8 = s.replace(/\D/g, "").slice(0, 8);
  if (head8.length < 8) return "";
  return head8 + "00";
};

async function searchPersonByName(name, token) {
  const t = String(token || "").trim();
  if (!t) throw new Error("ไม่พบ token (กรุณา login ใหม่)");

  const q = String(name || "").trim();
  if (q.length < 2) return [];

  const url = `${PERSON_API_URL}?name=${encodeURIComponent(q)}`;
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: t, // ✅ ไม่ใช้ Bearer
    },
  });

  const txt = await res.text();
  let data = [];
  try {
    data = txt ? JSON.parse(txt) : [];
  } catch {
    data = [];
  }

  if (!res.ok) {
    throw new Error(
      (data && (data.message || data.error)) ||
        `ค้นหาบุคคลไม่สำเร็จ (HTTP ${res.status})`
    );
  }

  return Array.isArray(data) ? data : [];
}

export default function DutyManage({
  mode = "page",
  initialMonth,
  onClose,
  onSaved,
}) {
  const nav = useNavigate();
  const [form] = Form.useForm();
  const { user } = useAuth();

  // token (ไม่ Bearer)
  const authToken =
    (typeof user?.token === "string" && user.token) ||
    (typeof user?.accessToken === "string" && user.accessToken) ||
    (typeof user?.jwt === "string" && user.jwt) ||
    user?.token?.token ||
    user?.token?.access_token ||
    user?.token?.accessToken ||
    localStorage.getItem("token") ||
    localStorage.getItem("accessToken") ||
    localStorage.getItem("access_token") ||
    "";

  const [month, setMonth] = useState(
    initialMonth || dayjs().format("YYYY-MM")
  );
  const [loading, setLoading] = useState(false);

  const [dutyTypes, setDutyTypes] = useState([]);
  const [locations, setLocations] = useState([]);
  const [days, setDays] = useState([]);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [formMode, setFormMode] = useState("add"); // add | edit
  const [editOrigin, setEditOrigin] = useState(null); // {date, locationCode, dutyTypeCode, personKey}

  const [personQuery, setPersonQuery] = useState("");
  const [personOptions, setPersonOptions] = useState([]);
  const [personLoading, setPersonLoading] = useState(false);

  useEffect(() => {
    if (initialMonth && initialMonth !== month) setMonth(initialMonth);
  }, [initialMonth, month]);

  const dutyTypeMap = useMemo(() => {
    const m = new Map();
    for (const d of dutyTypes) m.set(d.code, d);
    return m;
  }, [dutyTypes]);

  const locationMap = useMemo(() => {
    const m = new Map();
    for (const l of locations) m.set(l.code, l);
    return m;
  }, [locations]);

  const makePersonKey = (a) =>
    a?.personId ? `pid:${a.personId}` : a?.username ? `u:${a.username}` : "";

  const load = async () => {
    setLoading(true);
    try {
      const meta = await dutyMeta();
      setDutyTypes(meta?.dutyTypes || []);
      setLocations(meta?.locations || []);

      const r = await dutyListDays(month, "");
      if (!r?.ok) throw new Error(r?.message || "โหลดข้อมูลไม่สำเร็จ");
      setDays(r.days || []);
    } catch (e) {
      message.error(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  // ✅ 1 วัน = 1 แถว
  const tableRows = useMemo(() => {
    const byDate = new Map();
    for (const d of days || []) {
      const date = d.date;
      if (!byDate.has(date)) byDate.set(date, []);
      byDate.get(date).push(d);
    }

    return Array.from(byDate.entries())
      .sort(([a], [b]) => String(a).localeCompare(String(b)))
      .map(([date, items]) => {
        const locNames = items.map((it) => {
          const loc = locationMap.get(it.locationCode);
          return loc?.name || it.locationCode || "-";
        });

        const notes = Array.from(
          new Set(items.map((it) => String(it.note || "").trim()).filter(Boolean))
        ).join(" / ");

        return {
          key: `date_${date}`,
          date,
          month: items[0]?.month || date.slice(0, 7),
          locationName: Array.from(new Set(locNames)).join(" / "),
          note: notes || "",
          items,
        };
      });
  }, [days, locationMap]);

  const columns = useMemo(
    () => [
      { title: "วันที่", dataIndex: "date", key: "date", width: 120 },
      { title: "สถานที่", dataIndex: "locationName", key: "locationName" },
      { title: "หมายเหตุ", dataIndex: "note", key: "note", width: 260 },
      {
        title: "จัดการ",
        key: "actions",
        width: 140,
        fixed: "right",
        render: (_, row) => (
          <Popconfirm
            title="ลบข้อมูลเวรของวันนี้ทั้งหมด (ทุกสถานที่)?"
            okText="ลบ"
            cancelText="ยกเลิก"
            onConfirm={async () => {
              try {
                for (const it of row.items || []) {
                  await dutyRemoveDay(it.date, it.locationCode);
                }
                message.success("ลบแล้ว");
                await load();
                onSaved?.();
              } catch (e) {
                message.error(e.message);
              }
            }}
          >
            <Button size="small" danger>
              ลบทั้งวัน
            </Button>
          </Popconfirm>
        ),
      },
    ],
    [load, onSaved]
  );

  const onAdd = () => {
    setFormMode("add");
    setEditOrigin(null);

    setPersonQuery("");
    setPersonOptions([]);
    form.resetFields();

    const defaultLoc =
      locations?.find((x) => x.active !== false)?.code || "";
    const allowed =
      locations?.find((x) => x.code === defaultLoc)?.allowedDutyTypes || [];
    const defaultDuty = allowed[0] || dutyTypes?.[0]?.code || "";

    form.setFieldsValue({
      month: dayjs(month, "YYYY-MM"),
      date: dayjs(),
      locationCode: defaultLoc,
      dutyTypeCode: defaultDuty,
      person: "",
      unit: "",
      personId: "",
      username: "",
      unitGroupCode: "",
      note: "",
    });

    setOpen(true);
  };

  const openEditFullModal = ({ row, dutyTypeCode, personKey, assignee }) => {
    setFormMode("edit");
    setEditOrigin({
      date: row.date,
      locationCode: row.locationCode,
      dutyTypeCode,
      personKey,
    });

    setPersonQuery(assignee?.person || assignee?.username || "");
    setPersonOptions([]);

    form.setFieldsValue({
      month: dayjs(row.month || row.date.slice(0, 7), "YYYY-MM"),
      date: dayjs(row.date, "YYYY-MM-DD"),
      locationCode: row.locationCode,
      dutyTypeCode,

      person: assignee?.person || "",
      unit: assignee?.unit || "",
      personId: assignee?.personId || "",
      username: assignee?.username || "",
      unitGroupCode: assignee?.unitGroupCode || "",

      note: row.note || "",
    });

    setOpen(true);
  };

  const locationDutyOptions = useMemo(() => {
    const locationCode = form.getFieldValue("locationCode");
    const loc = locations.find((l) => l.code === locationCode);
    const allowed = Array.isArray(loc?.allowedDutyTypes)
      ? loc.allowedDutyTypes
      : [];
    return allowed
      .map((code) => dutyTypeMap.get(code) || { code, name: code, order: 999 })
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
      .map((d) => ({ value: d.code, label: d.name }));
  }, [locations, dutyTypeMap, open, form]);

  // ===== person search =====
  const debouncedSearch = useDebouncedCallback(async (q) => {
    const name = (q || "").trim();
    if (name.length < 2) return setPersonOptions([]);
    if (!authToken) return setPersonOptions([]);

    setPersonLoading(true);
    try {
      const rows = await searchPersonByName(name, authToken);
      setPersonOptions(
        rows.map((p) => ({
          value: p.biogName || p.user || p.id,
          label: `${p.biogName || "-"} • ${
            p.department || p.biogUnitname || "-"
          } • @${p.user || "-"}`,
          payload: p,
        }))
      );
    } catch (e) {
      setPersonOptions([]);
    } finally {
      setPersonLoading(false);
    }
  }, 450);

  const onPersonSearch = (q) => {
    setPersonQuery(q);
    debouncedSearch(q);
  };

  const onPersonSelect = (_, option) => {
    const p = option?.payload;
    if (!p) return;

    form.setFieldsValue({
      person: p.biogName || "",
      unit: p.department || p.biogUnitname || "",
      personId: p.id || "",
      username: p.user || "",
      unitGroupCode: toUnitGroupCode00(p.biogUnitCode || ""),
    });
  };

  const onSubmit = async () => {
    setSaving(true);
    try {
      await form.validateFields();
      const v = form.getFieldsValue(true);

      // ต้องเลือกจากรายการจริง (เพื่อให้ได้ personId/username)
      if (!v.personId && !v.username) {
        throw new Error("กรุณาพิมพ์ชื่อเพื่อค้นหา แล้วเลือกจากรายการ");
      }

      const newDate = v.date.format("YYYY-MM-DD");
      const newMonth = v.month.format("YYYY-MM");
      const newLocationCode = v.locationCode;
      const newDutyTypeCode = v.dutyTypeCode;

      const newAssignee = {
        personId: (v.personId || "").trim(),
        username: (v.username || "").trim(),
        person: v.person || "",
        unit: v.unit || "",
        unitGroupCode: toUnitGroupCode00(v.unitGroupCode),
      };

      const upsertPayload = {
        month: newMonth,
        date: newDate,
        locationCode: newLocationCode,
        note: v.note || "",
        roles: [
          {
            dutyTypeCode: newDutyTypeCode,
            assignees: [newAssignee],
          },
        ],
      };

      // ADD
      if (formMode === "add") {
        const r = await dutyUpsertDay(upsertPayload);
        if (!r?.ok) throw new Error(r?.message || "บันทึกไม่สำเร็จ");
        message.success("บันทึกแล้ว");
        setOpen(false);
        await load();
        onSaved?.();
        return;
      }

      // EDIT
      if (!editOrigin) throw new Error("ไม่พบข้อมูลต้นทางสำหรับการแก้ไข");

      const sameSlot =
        editOrigin.date === newDate &&
        editOrigin.locationCode === newLocationCode &&
        editOrigin.dutyTypeCode === newDutyTypeCode;

      if (sameSlot) {
        const rr = await dutyReplaceAssignee({
          date: editOrigin.date,
          locationCode: editOrigin.locationCode,
          dutyTypeCode: editOrigin.dutyTypeCode,
          personKey: editOrigin.personKey,
          newAssignee,
        });
        if (!rr?.ok) throw new Error(rr?.message || "แก้ไขไม่สำเร็จ");

        // update note
        const rn = await dutyUpsertDay({
          month: newMonth,
          date: editOrigin.date,
          locationCode: editOrigin.locationCode,
          note: v.note || "",
          roles: [],
        });
        if (!rn?.ok) throw new Error(rn?.message || "อัปเดตหมายเหตุไม่สำเร็จ");

        message.success("แก้ไขแล้ว");
        setOpen(false);
        await load();
        onSaved?.();
        return;
      }

      // moved: remove old then add new
      const del = await dutyRemoveAssignee({
        date: editOrigin.date,
        locationCode: editOrigin.locationCode,
        dutyTypeCode: editOrigin.dutyTypeCode,
        personKey: editOrigin.personKey,
      });
      if (!del?.ok) throw new Error(del?.message || "ลบข้อมูลต้นทางไม่สำเร็จ");

      const add = await dutyUpsertDay(upsertPayload);
      if (!add?.ok) throw new Error(add?.message || "บันทึกปลายทางไม่สำเร็จ");

      message.success("แก้ไขแล้ว");
      setOpen(false);
      await load();
      onSaved?.();
    } catch (e) {
      if (e?.errorFields) return; // validation
      message.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  // expanded: คนละสถานที่คนละบล็อก + ชื่อเวร/รายชื่ออยู่บรรทัดเดียวกัน
  const expandedRowRender = (row) => {
    const items = Array.isArray(row.items) ? row.items : [];
    return (
      <div style={{ paddingLeft: 8 }}>
        {items.length === 0 ? (
          <Text type="secondary">ไม่มีข้อมูล</Text>
        ) : (
          items.map((it) => {
            const loc = locationMap.get(it.locationCode);
            const locName = loc?.name || it.locationCode || "-";
            const roles = Array.isArray(it.roles) ? it.roles : [];

            return (
              <div
                key={it.id || `${it.date}_${it.locationCode}`}
                style={{
                  marginBottom: 14,
                  paddingBottom: 10,
                  borderBottom: "1px dashed #eee",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <b>{locName}</b>

                  <Popconfirm
                    title={`ลบข้อมูลของสถานที่นี้ (${locName}) ในวันนี้?`}
                    okText="ลบ"
                    cancelText="ยกเลิก"
                    onConfirm={async () => {
                      try {
                        await dutyRemoveDay(it.date, it.locationCode);
                        message.success("ลบแล้ว");
                        await load();
                        onSaved?.();
                      } catch (e) {
                        message.error(e.message);
                      }
                    }}
                  >
                    <Button size="small" danger>
                      ลบสถานที่นี้
                    </Button>
                  </Popconfirm>
                </div>

                {roles.length === 0 ? (
                  <Text type="secondary">ไม่มีเวร</Text>
                ) : (
                  <div style={{ marginTop: 8 }}>
                    {roles.map((r) => {
                      const roleName =
                        dutyTypeMap.get(r.dutyTypeCode)?.name || r.dutyTypeCode;
                      const assignees = Array.isArray(r.assignees)
                        ? r.assignees
                        : [];

                      return (
                        <div
                          key={`${it.id || it.locationCode}_${r.dutyTypeCode}`}
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: 10,
                            marginTop: 6,
                          }}
                        >
                          <div style={{ width: 160, flex: "0 0 160px" }}>
                            <Tag color="blue" style={{ marginRight: 0 }}>
                              {roleName}
                            </Tag>
                          </div>

                          <div style={{ flex: 1 }}>
                            {assignees.length === 0 ? (
                              <Text type="secondary">-</Text>
                            ) : (
                              assignees.map((a, idx) => {
                                const pk = makePersonKey(a);
                                const label = a.person || a.username || "-";
                                return (
                                  <div
                                    key={`${pk || "x"}_${idx}`}
                                    style={{
                                      display: "flex",
                                      gap: 8,
                                      alignItems: "center",
                                      marginBottom: 4,
                                    }}
                                  >
                                    <span style={{ flex: 1, lineHeight: "22px" }}>
                                      {label}
                                    </span>

                                    <Button
                                      size="small"
                                      disabled={!pk}
                                      onClick={() =>
                                        openEditFullModal({
                                          row: {
                                            date: it.date,
                                            month: it.month,
                                            locationCode: it.locationCode,
                                            note: it.note,
                                          },
                                          dutyTypeCode: r.dutyTypeCode,
                                          personKey: pk,
                                          assignee: a,
                                        })
                                      }
                                    >
                                      แก้ไข
                                    </Button>

                                    <Popconfirm
                                      title="ลบรายชื่อนี้ออกจากหน้าที่นี้?"
                                      okText="ลบ"
                                      cancelText="ยกเลิก"
                                      onConfirm={async () => {
                                        if (!pk) return;
                                        try {
                                          await dutyRemoveAssignee({
                                            date: it.date,
                                            locationCode: it.locationCode,
                                            dutyTypeCode: r.dutyTypeCode,
                                            personKey: pk,
                                          });
                                          message.success("ลบแล้ว");
                                          await load();
                                          onSaved?.();
                                        } catch (e) {
                                          message.error(e.message);
                                        }
                                      }}
                                    >
                                      <Button size="small" danger disabled={!pk}>
                                        ลบ
                                      </Button>
                                    </Popconfirm>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    );
  };

  const isModalMode = mode === "modal";

  return (
    <Card
      bordered={!isModalMode}
      bodyStyle={{ paddingTop: 8 }}
      title={
        <Space style={{ width: "100%", justifyContent: "space-between" }}>
          <div>
            <Title level={isModalMode ? 5 : 4} style={{ margin: 0 }}>
              จัดการเวร
            </Title>
            <Text type="secondary">เดือน {month}</Text>
          </div>

          <Space wrap>
            {isModalMode ? (
              <Button onClick={() => onClose?.()}>ปิด</Button>
            ) : (
              <Button onClick={() => nav("/duty")}>กลับ</Button>
            )}

            <DatePicker
              picker="month"
              value={dayjs(month, "YYYY-MM")}
              onChange={(d) =>
                setMonth(d ? d.format("YYYY-MM") : dayjs().format("YYYY-MM"))
              }
            />

            <Button onClick={load} loading={loading}>
              รีเฟรช
            </Button>

            <Button type="primary" onClick={onAdd}>
              เพิ่มเวร
            </Button>
          </Space>
        </Space>
      }
    >
      <Table
        rowKey="key"
        columns={columns}
        dataSource={tableRows}
        loading={loading}
        size="middle"
        expandable={{ expandedRowRender }}
        scroll={{ x: 900 }}
        pagination={{ pageSize: 10 }}
      />

      <Modal
        open={open}
        title={formMode === "edit" ? "แก้ไขข้อมูลเวร" : "เพิ่มข้อมูลเวร"}
        onCancel={() => setOpen(false)}
        onOk={onSubmit}
        confirmLoading={saving}  // ✅ กันกดแล้วเงียบ
        okText="บันทึก"
        cancelText="ยกเลิก"
        destroyOnClose
      >
        {!authToken ? (
          <div style={{ marginBottom: 12 }}>
            <Text type="danger">
              ไม่พบ token จากการ login — กรุณาออกจากระบบแล้วเข้าสู่ระบบใหม่
            </Text>
          </div>
        ) : null}

        <Form form={form} layout="vertical">
          <Form.Item
            name="month"
            label="ประจำเดือน"
            rules={[{ required: true, message: "กรุณาเลือกเดือน" }]}
          >
            <DatePicker picker="month" style={{ width: "100%" }} />
          </Form.Item>

          <Form.Item
            name="date"
            label="วันที่เข้าเวร"
            rules={[{ required: true, message: "กรุณาเลือกวันที่" }]}
          >
            <DatePicker style={{ width: "100%" }} />
          </Form.Item>

          <Form.Item
            name="locationCode"
            label="สถานที่"
            rules={[{ required: true, message: "กรุณาเลือกสถานที่" }]}
          >
            <Select
              showSearch
              options={locations
                .filter((l) => l.active !== false)
                .map((l) => ({ value: l.code, label: l.name }))}
              onChange={() => {
                const locCode = form.getFieldValue("locationCode");
                const loc = locations.find((l) => l.code === locCode);
                const allowed = Array.isArray(loc?.allowedDutyTypes)
                  ? loc.allowedDutyTypes
                  : [];
                const currentDuty = form.getFieldValue("dutyTypeCode");
                const nextDuty = allowed.includes(currentDuty)
                  ? currentDuty
                  : allowed[0] || "";
                form.setFieldsValue({ dutyTypeCode: nextDuty });
              }}
            />
          </Form.Item>

          <Form.Item
            name="dutyTypeCode"
            label="หน้าที่"
            rules={[{ required: true, message: "กรุณาเลือกหน้าที่" }]}
          >
            <Select options={locationDutyOptions} />
          </Form.Item>

          <Form.Item
            label="ชื่อ (พิมพ์เพื่อค้นหา)"
            required
            tooltip="พิมพ์อย่างน้อย 2 ตัวอักษร แล้วเลือกจากรายการ"
          >
            <AutoComplete
              value={personQuery}
              options={personOptions}
              onSearch={onPersonSearch}
              onSelect={onPersonSelect}
              onChange={(v) => setPersonQuery(v)}
              filterOption={false}
              placeholder="กรอกข้อความบางส่วน"
              style={{ width: "100%" }}
              notFoundContent={
                personLoading ? <Spin size="small" /> : "ไม่พบข้อมูล"
              }
              disabled={!authToken}
            />
          </Form.Item>

          <Form.Item name="person" label="ผู้เข้าเวร">
            <Input placeholder="ถูกเติมอัตโนมัติจากการค้นหา" />
          </Form.Item>

          <Form.Item name="unit" label="สังกัดหน่วยงาน">
            <Input placeholder="ถูกเติมอัตโนมัติจากการค้นหา" />
          </Form.Item>

          {/* hidden */}
          <Form.Item name="personId" hidden>
            <Input />
          </Form.Item>
          <Form.Item name="username" hidden>
            <Input />
          </Form.Item>
          <Form.Item name="unitGroupCode" hidden>
            <Input />
          </Form.Item>

          <Form.Item name="note" label="หมายเหตุ (ของวัน/สถานที่นี้)">
            <Input.TextArea rows={3} placeholder="หมายเหตุเพิ่มเติม" />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

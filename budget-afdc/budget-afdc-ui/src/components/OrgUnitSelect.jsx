// src/components/OrgUnitSelect.jsx
import React, { useEffect, useMemo, useState } from "react";
import { Row, Col, Select } from "antd";

const API_BASE = import.meta.env.VITE_API_URL || "";

export default function OrgUnitSelect({
  orgValue,
  unitValue,
  onChangeOrg,
  onChangeUnit,
  disabled = false,
}) {
  const [orgData, setOrgData] = useState([]);
  const [loading, setLoading] = useState(false);

  // โหลดข้อมูล org จาก API /api/org
  useEffect(() => {
    const loadOrg = async () => {
      try {
        setLoading(true);
        const res = await fetch(`${API_BASE}/api/org`);
        if (!res.ok) throw new Error(`โหลดข้อมูล org ไม่สำเร็จ (${res.status})`);
        const json = await res.json();
        setOrgData(Array.isArray(json.org) ? json.org : []);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    loadOrg();
  }, []);

  // หน่วยหลัก (parent_id = null)
  const mainOrgOptions = useMemo(
    () => [
      { value: "ALL", label: "ทุกหน่วยหลัก" },
      ...orgData
        .filter((o) => o.parent_id === null)
        .map((o) => ({
          value: String(o.org_id),
          label: `${o.org_id} ${o.org_name}`,
        })),
    ],
    [orgData]
  );

  // หน่วยย่อย / กอง ของหน่วยที่เลือก (parent_id = orgValue)
  const subOrgOptions = useMemo(() => {
    if (!orgValue || orgValue === "ALL") {
      return [{ value: "ALL", label: "ทุกกอง / หน่วยงาน" }];
    }

    return [
      { value: "ALL", label: "ทุกกอง / หน่วยงาน" },
      ...orgData
        .filter(
          (o) =>
            o.parent_id !== null &&
            String(o.parent_id) === String(orgValue)
        )
        .map((o) => ({
          value: String(o.org_id),
          label: `${o.org_id} ${o.org_name}`,
        })),
    ];
  }, [orgData, orgValue]);

  return (
    <Row gutter={16}>
      <Col span={12}>
        <label>หน่วยหลัก (ORG):</label>
        <Select
          style={{ width: "100%" }}
          options={mainOrgOptions}
          value={orgValue}
          onChange={(value) => {
            // เวลาเปลี่ยนหน่วยหลัก ให้รีเซ็ตกอง/หน่วยย่อยด้วย
            onChangeOrg?.(value);
            onChangeUnit?.("ALL");
          }}
          loading={loading}
          disabled={disabled}
        />
      </Col>

      <Col span={12}>
        <label>กอง / หน่วยงาน (หน่วยย่อย):</label>
        <Select
          style={{ width: "100%" }}
          options={subOrgOptions}
          value={unitValue}
          onChange={onChangeUnit}
          loading={loading}
          disabled={disabled || !orgValue}
        />
      </Col>
    </Row>
  );
}

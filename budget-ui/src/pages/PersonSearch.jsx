import React, { useEffect, useMemo, useState } from "react";
import { Card, Col, Descriptions, Empty, Row, Select, Spin, Typography, message } from "antd";
import { searchPersonByName, useDebouncedCallback } from "../services/person.service";

const { Title, Text } = Typography;

function mapOption(p) {
  const user = p?.user || p?.username || "";
  const nameTh = p?.biogName || p?.name || "";
  const nameEn = [p?.firstnameEng, p?.lastnameEng].filter(Boolean).join(" ").trim();

  const labelParts = [
    user ? `${user}` : "",
    nameTh ? `• ${nameTh}` : "",
    nameEn ? `(${nameEn})` : "",
  ].filter(Boolean);

  return {
    value: user || p?.id || p?.idp || JSON.stringify(p),
    label: labelParts.join(" "),
    raw: p,
  };
}

export default function PersonSearch() {
  const [loading, setLoading] = useState(false);
  const [options, setOptions] = useState([]);
  const [selected, setSelected] = useState(null);

  // ✅ กันกรณี refresh แล้ว context ยังไม่ทัน set แต่ token มีอยู่แล้ว
  // (หมายเหตุ: ถ้า ProtectedRoute เช็ค key ผิด ต้องไปแก้ที่ ProtectedRoute/AuthContext ด้วย)
  useEffect(() => {
    const t = localStorage.getItem("auth_token");
    if (t) return;
  }, []);

  const debouncedSearch = useDebouncedCallback(async (kw) => {
    const q = String(kw || "").trim();
    if (q.length < 2) {
      setOptions([]);
      return;
    }

    try {
      setLoading(true);
      const list = await searchPersonByName(q); // ✅ เรียก API ภายใน
      const opts = (Array.isArray(list) ? list : []).map(mapOption);
      setOptions(opts);
    } catch (e) {
      console.error(e);
      message.error(e?.message || "ค้นหาไม่สำเร็จ");
      setOptions([]);
    } finally {
      setLoading(false);
    }
  }, 450);

  const selectedPerson = useMemo(() => {
    if (!selected) return null;
    return options.find((o) => o.value === selected)?.raw || null;
  }, [selected, options]);

  return (
    <div style={{ padding: 16 }}>
      <Title level={3} style={{ marginTop: 0 }}>
        ค้นหาบุคคล (RDP)
      </Title>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card title="ค้นหา" bordered>
            <Text type="secondary">
              พิมพ์ชื่อ/นามสกุล หรือชื่อผู้ใช้ อย่างน้อย 2 ตัวอักษร แล้วเลือกจากรายการ
            </Text>

            <div style={{ marginTop: 12 }}>
              <Select
                showSearch
                allowClear
                style={{ width: "100%" }}
                placeholder="พิมพ์คำค้นหา…"
                filterOption={false}
                onSearch={debouncedSearch}
                options={options}
                loading={loading}
                value={selected}
                onChange={(v) => setSelected(v || null)}
                notFoundContent={
                  loading ? <Spin size="small" /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
                }
              />
            </div>

            <div style={{ marginTop: 12 }}>
              <Text type="secondary">
                {selectedPerson
                  ? "เลือกแล้ว ✅"
                  : options.length
                  ? `พบ ${options.length} รายการ`
                  : "ยังไม่มีผลค้นหา"}
              </Text>
            </div>
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card title="ผลลัพธ์ (รายละเอียด)" bordered>
            {!selectedPerson ? (
              <Empty description="เลือกบุคคลจากช่องค้นหาด้านซ้าย" />
            ) : (
              <Descriptions bordered size="small" column={1}>
                <Descriptions.Item label="idp">{selectedPerson.idp || "-"}</Descriptions.Item>
                <Descriptions.Item label="id">{selectedPerson.id || "-"}</Descriptions.Item>
                <Descriptions.Item label="user">{selectedPerson.user || "-"}</Descriptions.Item>

                <Descriptions.Item label="biogName">{selectedPerson.biogName || "-"}</Descriptions.Item>
                <Descriptions.Item label="biogNameEng">{selectedPerson.biogNameEng || "-"}</Descriptions.Item>

                <Descriptions.Item label="firstnameEng">{selectedPerson.firstnameEng || "-"}</Descriptions.Item>
                <Descriptions.Item label="lastnameEng">{selectedPerson.lastnameEng || "-"}</Descriptions.Item>

                <Descriptions.Item label="email">{selectedPerson.email || "-"}</Descriptions.Item>

                <Descriptions.Item label="biogUnitCode">{selectedPerson.biogUnitCode || "-"}</Descriptions.Item>
                <Descriptions.Item label="biogUnitname">{selectedPerson.biogUnitname || "-"}</Descriptions.Item>

                <Descriptions.Item label="biogPosnameAcm">{selectedPerson.biogPosnameAcm || "-"}</Descriptions.Item>
                <Descriptions.Item label="biogPosnameFull">{selectedPerson.biogPosnameFull || "-"}</Descriptions.Item>

                <Descriptions.Item label="department">{selectedPerson.department || "-"}</Descriptions.Item>

                <Descriptions.Item label="gender">{String(selectedPerson.gender ?? "-")}</Descriptions.Item>
                <Descriptions.Item label="biogRankId">{selectedPerson.biogRankId || "-"}</Descriptions.Item>
                <Descriptions.Item label="biogCdep">{selectedPerson.biogCdep || "-"}</Descriptions.Item>
              </Descriptions>
            )}
          </Card>
        </Col>
      </Row>
    </div>
  );
}

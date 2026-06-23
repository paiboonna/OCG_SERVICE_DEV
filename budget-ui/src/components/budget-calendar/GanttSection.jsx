// src/components/budget-calendar/GanttSection.jsx
import React, { useEffect, useMemo, useState } from "react";
import { Card, Typography, Space, Button, Divider, Pagination, Select } from "antd";


const { Text } = Typography;

function safeDateLabel(d) {
  try {
    if (!d) return "-";
    const dt = new Date(d);
    if (Number.isNaN(dt.getTime())) return "-";
    return dt.toISOString().slice(0, 10);
  } catch {
    return "-";
  }
}

export default function GanttSection({
  year,
  loading,
  ganttData,
  ganttRef,
  onExportImage,
  onExportPdf,
}) {
  const rows = ganttData?.rows || [];
  const total = rows.length;

  // ✅ page size เลือกได้
  const pageSizeOptions = [10, 15, 20, 30, 50];
  const [pageSize, setPageSize] = useState(15);

  // ✅ page เลือกได้
  const [currentPage, setCurrentPage] = useState(1);

  // ถ้าข้อมูลเปลี่ยน → กลับหน้าแรก
  useEffect(() => {
    setCurrentPage(1);
  }, [year, total]);

  const totalPages = useMemo(() => {
    return Math.max(1, Math.ceil(total / pageSize));
  }, [total, pageSize]);

  // ถ้าปรับ pageSize แล้ว page เกิน → ปรับลงให้ถูกช่วง
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const startIndex = (currentPage - 1) * pageSize;
  const pageRows = rows.slice(startIndex, startIndex + pageSize);

  const pageSelectOptions = useMemo(() => {
    const arr = [];
    for (let p = 1; p <= totalPages; p++) {
      const from = (p - 1) * pageSize + 1;
      const to = Math.min(p * pageSize, total);
      arr.push({
        value: p,
        label: `หน้า ${p} (${from}-${to})`,
      });
    }
    return arr;
  }, [totalPages, pageSize, total]);

  return (
    <div style={{ padding: 16, paddingTop: 8 }}>
      <Card
        title={`มุมมอง Gantt (ปี ${year})`}
        extra={
          <Space>
            <Button size="small" onClick={onExportImage} disabled={!total}>
              Export PNG (หน้านี้)
            </Button>
            <Button size="small" type="primary" onClick={onExportPdf} disabled={!total}>
              Export PDF (หน้านี้)
            </Button>
          </Space>
        }
        bodyStyle={{ padding: 16 }}
      >
        <Space direction="vertical" style={{ width: "100%" }} size="middle">
          <Text type="secondary">
            แสดงระยะเวลาเริ่มต้น–สิ้นสุดของแต่ละขั้นตอน (แบ่งเป็นหลายหน้าเพื่ออ่านง่าย)
          </Text>

          {/* ✅ ตัวเลือกหน้า + ขนาดต่อหน้า */}
          {total > 0 && (
            <Space wrap style={{ width: "100%", justifyContent: "space-between" }}>
              <Space wrap>
                <Text>เลือกหน้า:</Text>
                <Select
                  style={{ minWidth: 180 }}
                  value={currentPage}
                  options={pageSelectOptions}
                  onChange={(p) => setCurrentPage(p)}
                />

                <Text>แสดงต่อหน้า:</Text>
                <Select
                  style={{ width: 110 }}
                  value={pageSize}
                  options={pageSizeOptions.map((n) => ({ value: n, label: `${n}` }))}
                  onChange={(n) => setPageSize(n)}
                />
              </Space>

              <Text type="secondary">
                ช่วงเวลา: {safeDateLabel(ganttData?.minDate)} ถึง {safeDateLabel(ganttData?.maxDate)}
              </Text>
            </Space>
          )}

          {/* ✅ เนื้อหา Gantt */}
          {loading ? (
            <div style={{ padding: 24, textAlign: "center" }}>
              <Text>กำลังโหลดข้อมูล...</Text>
            </div>
          ) : !total ? (
            <div style={{ padding: 24, textAlign: "center" }}>
              <Text type="secondary">ไม่มีข้อมูลกิจกรรม</Text>
            </div>
          ) : (
            <>
              {/* ✅ export อิง "หน้าปัจจุบัน" */}
              <div ref={ganttRef} style={{ marginTop: 8 }}>
                {pageRows.map((e) => (
                  <div
                    key={e.EVENT_ID || `${e.PHASE_NAME}-${e.START_DATE}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      marginBottom: 12,
                      fontSize: 12,
                      gap: 12,
                    }}
                  >
                    {/* ชื่อกิจกรรม */}
                    <div style={{ width: 320, minWidth: 320 }}>
                      <Text strong>{e.PHASE_NAME}</Text>
                      <div style={{ marginTop: 2 }}>
                        <Text type="secondary">
                          {e.START_DATE} - {e.END_DATE}
                        </Text>
                        {e.RESPONSIBLE_UNIT_NAME && (
                          <Text type="secondary"> </Text>
                        )}
                      </div>
                    </div>

                    {/* bar */}
                    <div
                      style={{
                        flex: 1,
                        position: "relative",
                        height: 18,
                        background: "#fafafa",
                        borderRadius: 999,
                        overflow: "hidden",
                        border: "1px solid #f0f0f0",
                      }}
                    >
                      <div
                        style={{
                          position: "absolute",
                          left: `${e._ganttLeft}%`,
                          width: `${e._ganttWidth}%`,
                          top: 0,
                          bottom: 0,
                          background: e._ganttColor || "#1677ff",
                          borderRadius: 999,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* ✅ Pagination คลิกเลือกหน้าได้ */}
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
                <Pagination
                  size="small"
                  current={currentPage}
                  pageSize={pageSize}
                  total={total}
                  onChange={(p) => setCurrentPage(p)}
                  showSizeChanger={false}
                  showTotal={(t, range) => `แสดง ${range[0]}-${range[1]} จากทั้งหมด ${t} รายการ`}
                />
              </div>
            </>
          )}

          <Divider style={{ margin: "8px 0" }} />
          <Text type="secondary">
            * หมายเหตุ: Export จะออกเฉพาะ “หน้าที่กำลังแสดงอยู่” (ถ้าต้องการ Export รวมทุกหน้า เดี๋ยวผมทำให้ได้)
          </Text>
        </Space>
      </Card>
    </div>
  );
}

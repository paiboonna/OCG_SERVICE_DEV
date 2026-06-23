// src/components/Request01/Request01Table.jsx
import React, { useMemo, useState } from "react";
import { Table, Modal, Button, Tooltip, Space, Alert, Spin, Typography } from "antd";
import { InfoCircleOutlined } from "@ant-design/icons";
import axiosClient from "../../config/axiosClient";

const { Text } = Typography;

const fmt = (n) =>
  new Intl.NumberFormat("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(n || 0));

/**
 * รองรับ 2 รูปแบบ:
 * A) grouped: { data:[ { act1?, cost_index_name, total_amount, criteria:[...] } ] }
 * B) flat:    { data:[ { act1, cost_index_name, total_amount?, rc_cost_name, quantity, cost_amount, cost_multiplier, amount_total } ] }
 *
 * normalize => { total_groups, data:[ { key, act1, cost_index_name, total_amount, criteria:[...] } ] }
 */
function normalizeDetail(payload) {
  if (!payload) return { total_groups: 0, data: [] };

  // grouped
  if (Array.isArray(payload.data) && payload.data[0]?.criteria) {
    const groups = payload.data.map((g, idx) => ({
      key: g.key || `${g.act1 || "-"}__${g.act3 || g.cost_index || idx}`,
      act1: g.act1 || "-",
      act3: g.act3 || "-",
      total_amount: g.total_amount ?? 0,
      criteria: Array.isArray(g.criteria) ? g.criteria : [],
    }));
    return {
      ...payload,
      total_groups: payload.total_groups ?? groups.length,
      data: groups,
    };
  }

  // flat -> group by (act1 + cost_index_name)
  const rows = Array.isArray(payload.data) ? payload.data : [];
  const map = new Map();

  for (const r of rows) {
    const act1 = r.act1 || "-";
    const costName = r.act3 || "-";
    const key = `${act1}__${costName}`;

    if (!map.has(key)) {
      map.set(key, {
        key,
        act1,
        act3: costName,
        total_amount: r.total_amount ?? null,
        criteria: [],
      });
    }

    map.get(key).criteria.push({
      rc_cost_name: r.rc_cost_name,
      quantity: r.quantity,
      cost_amount: r.cost_amount,
      cost_multiplier: r.cost_multiplier,
      amount_total: r.amount_total,
    });
  }

  const groups = Array.from(map.values()).map((g) => ({
    ...g,
    total_amount:
      g.total_amount != null
        ? g.total_amount
        : (g.criteria || []).reduce((sum, c) => sum + (Number(c.amount_total) || 0), 0),
  }));

  return {
    ...payload,
    total_groups: groups.length,
    data: groups,
  };
}

/** sort ผนวกให้เป็นเลขจริง (2., 10.) */
function sortCostIndexName(a, b) {
  const getNo = (s) => {
    const m = String(s || "").match(/^\s*(\d+)\s*[\.\)]?/);
    return m ? Number(m[1]) : Number.POSITIVE_INFINITY;
  };
  const na = getNo(a?.act3);
  const nb = getNo(b?.act3);
  if (na !== nb) return na - nb;
  return String(a?.act3 || "").localeCompare(String(b?.act3 || ""), "th");
}

/** group by act1 -> array */
function groupByAct1(groups) {
  const map = new Map();
  (groups || []).forEach((g) => {
    const k = g.act1 || "-";
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(g);
  });

  for (const [k, arr] of map.entries()) {
    arr.sort(sortCostIndexName);
    map.set(k, arr);
  }

  return Array.from(map.entries()).sort((a, b) => String(a[0]).localeCompare(String(b[0]), "th"));
}

export default function Request01Table({ loading, data, year }) {
  const [pageSize, setPageSize] = useState(20);

  // modal state
  const [open, setOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detail, setDetail] = useState(null);
  const [selectedRow, setSelectedRow] = useState(null);

  // ✅ เปิด/ปิดแต่ละผนวก (key ของ group)
  const [openKeys, setOpenKeys] = useState(() => new Set());

  const handleOpenDetail = async (row) => {
    if (!row?.budget_request_id) return;

    setSelectedRow(row);
    setOpen(true);
    setDetail(null);
    setDetailError("");
    setDetailLoading(true);
    setOpenKeys(new Set());

    try {
      const url = `/api/request-costindex/${year}/${row.budget_request_id}/detail/`;
      const res = await axiosClient.get(url);
      const normalized = normalizeDetail(res?.data);
      setDetail(normalized);

      // ✅ เปิดทั้งหมดเป็นค่าเริ่มต้น (อยากให้ย่อเริ่มต้น -> คอมเมนต์ 3 บรรทัดนี้)
      //const all = new Set((normalized.data || []).map((g) => g.key));
      //setOpenKeys(all);
    } catch (err) {
      console.error(err);
      setDetailError(err?.message || "โหลดรายละเอียดไม่สำเร็จ");
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleAppendix = (key) => {
    setOpenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // ตารางหลัก (หน้า list)
  const columns = [
    {
      title: "แผนงาน / ผลผลิต / กิจกรรมหลัก / กิจกรรมรอง / รายการ",
      dataIndex: "title",
      render: (_, r) => (
        <span style={{ paddingLeft: r.indent * 10, fontWeight: r.isGroup ? 600 : 400 }}>
          {r.title}
        </span>
      ),
    },
    { title: "หน่วยงาน", dataIndex: "org_name", width: 120, ellipsis: true },
    {
      title: "จำนวนเงิน (บาท)",
      dataIndex: "amount",
      width: 210,
      align: "right",
      render: (v, r) => {
        if (v == null) return "";
        const isItem = r.level === "item" && !!r.budget_request_id;
        return (
          <Space size={6}>
            <span>{fmt(v)}</span>
            {isItem && (
              <Tooltip title="รายละเอียดเกณฑ์ (ผนวก)">
                <Button
                  size="small"
                  type="text"
                  icon={<InfoCircleOutlined />}
                  onClick={() => handleOpenDetail(r)}
                />
              </Tooltip>
            )}
          </Space>
        );
      },
    },
  ];

  const requestName =
    selectedRow?.request_name ||
    (typeof selectedRow?.title === "string" && selectedRow.title.includes(":")
      ? selectedRow.title.split(":").slice(1).join(":").trim()
      : "");

  const act1Groups = useMemo(() => groupByAct1(detail?.data || []), [detail]);

  // style (ตามภาพแนบ)
  const styles = {
    act1Title: {
      fontWeight: 600,
      fontSize: 16,
      marginBottom: 10,
      whiteSpace: "normal",
      wordBreak: "break-word",
    },
    appendixRow: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "flex-start",
      color: "#2f9e44",
      fontWeight: 600,
      cursor: "pointer",
      userSelect: "none",
      padding: "6px 0",
    },
    dashed: {
      borderTop: "1px dashed #cfcfcf",
      margin: "6px 0 10px",
    },
    gridHeader: {
      display: "grid",
      gridTemplateColumns: "1fr 90px 110px 90px 140px",
      gap: 8,
      fontWeight: 600,
      marginBottom: 6,
      color: "#111",
    },
    gridRow: {
      display: "grid",
      gridTemplateColumns: "1fr 90px 110px 90px 140px",
      gap: 8,
      padding: "2px 0",
      alignItems: "start",
    },
    right: { textAlign: "right" },
    itemText: { whiteSpace: "normal", wordBreak: "break-word", lineHeight: 1.35 },
    blockGap: { height: 14 },
  };

  return (
    <>
      <Table
        loading={loading}
        rowKey={(r) => r.key}
        columns={columns}
        dataSource={data}
        size="small"
        pagination={{
          pageSize,
          showSizeChanger: true,
          pageSizeOptions: ["10", "20", "50", "100"],
          onShowSizeChange: (_, size) => setPageSize(size),
        }}
      />

      <Modal
        title={
          <div style={{ lineHeight: 1.25 }}>
            <div style={{ fontWeight: 700 }}>รายละเอียดผนวกเกณฑ์</div>
            <Text type="secondary">
              ปี {year} • คำขอ {selectedRow?.budget_request_id || "-"}
              {requestName ? ` : ${requestName}` : ""}
            </Text>
          </div>
        }
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        width={980}
        bodyStyle={{ maxHeight: "70vh", overflow: "auto" }}
      >
        {detailLoading && (
          <div style={{ padding: 12 }}>
            <Spin /> <Text style={{ marginLeft: 8 }}>กำลังโหลดรายละเอียด…</Text>
          </div>
        )}

        {!detailLoading && detailError && (
          <Alert type="error" showIcon message="เกิดข้อผิดพลาด" description={detailError} />
        )}

        {!detailLoading && !detailError && detail && (
          <>


            {act1Groups.map(([act1, groups]) => (
              <div key={act1} style={{ marginTop: 10 }}>
                {/* act1 */}
                <div style={styles.act1Title}>{act1}</div>

                {/* ผนวกหลายรายการ */}
                {groups.map((g) => {
                  const isOpen = openKeys.has(g.key);
                  return (
                    <div key={g.key}>
                      {/* บรรทัดผนวก + รวม (คลิกย่อ/ขยาย) */}
                      <div
                        style={styles.appendixRow}
                        onClick={() => toggleAppendix(g.key)}
                        role="button"
                        aria-expanded={isOpen}
                      >
                        <div style={{ ...styles.itemText, paddingRight: 12 }}>
                          {isOpen ? "−" : "+"}
                          {g.act3}
                        </div>
                        <div style={{ ...styles.right, minWidth: 160 }}>{fmt(g.total_amount)}</div>
                      </div>

                      {/* รายละเอียด (แสดงเมื่อเปิด) */}
                      {isOpen && (
                        <>
                          <div style={styles.dashed} />

                          <div style={styles.gridHeader}>
                            <div>เกณฑ์/รายการ</div>
                            <div style={styles.right}>จำนวน</div>
                            <div style={styles.right}>อัตรา</div>
                            <div style={styles.right}>วัน/ครั้ง</div>
                            <div style={styles.right}>รวม (บาท)</div>
                          </div>

                          {(Array.isArray(g.criteria) ? g.criteria : []).map((c, idx) => (
                            <div key={`${g.key}-${idx}`} style={styles.gridRow}>
                              <div style={styles.itemText}>{c.rc_cost_name}</div>
                              <div style={styles.right}>{c.quantity ?? "-"}</div>
                              <div style={styles.right}>{fmt(c.cost_amount)}</div>
                              <div style={styles.right}>{c.cost_multiplier ?? "-"}</div>
                              <div style={styles.right}>{fmt(c.amount_total)}</div>
                            </div>
                          ))}
                        </>
                      )}

                      <div style={styles.blockGap} />
                    </div>
                  );
                })}
              </div>
            ))}
          </>
        )}

        {!detailLoading && !detailError && !detail && (
          <Alert type="info" showIcon message="ไม่พบข้อมูลรายละเอียด" />
        )}
      </Modal>
    </>
  );
}

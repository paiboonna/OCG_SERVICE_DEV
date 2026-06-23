// src/pages/RequestCostPage.jsx
import React, { useMemo, useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Card, Typography, Spin, Alert, Button } from "antd";
import axiosClient from "../config/axiosClient";

const { Title, Text } = Typography;

const fmt = (n) =>
  new Intl.NumberFormat("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(n || 0));

/* =========================================================
   normalizeDetail : รองรับ grouped / flat
   + ดึง request_name ขึ้น top-level
   ========================================================= */
function normalizeDetail(payload) {
  if (!payload) return { total_groups: 0, data: [], request_name: "" };

  // --- grouped ---
  if (Array.isArray(payload.data) && payload.data[0]?.criteria) {
    const groups = payload.data.map((g, idx) => ({
      key: g.key || `${g.act1 || "-"}__${g.cost_index_name || idx}`,
      act1: g.act1 || "-",
      cost_index_name: g.cost_index_name || "-",
      total_amount: g.total_amount ?? 0,
      criteria: Array.isArray(g.criteria) ? g.criteria : [],
    }));

    return {
      ...payload,
      request_name: payload.request_name ?? payload.data?.[0]?.request_name ?? "",
      total_groups: payload.total_groups ?? groups.length,
      data: groups,
    };
  }

  // --- flat ---
  const rows = Array.isArray(payload.data) ? payload.data : [];
  const map = new Map();

  for (const r of rows) {
    const act1 = r.act1 || "-";
    const costName = r.cost_index_name || "-";
    const key = `${act1}__${costName}`;

    if (!map.has(key)) {
      map.set(key, {
        key,
        act1,
        cost_index_name: costName,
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
        : g.criteria.reduce(
            (sum, c) => sum + (Number(c.amount_total) || 0),
            0
          ),
  }));

  return {
    ...payload,
    request_name: payload.request_name ?? rows?.[0]?.request_name ?? "",
    total_groups: groups.length,
    data: groups,
  };
}

/* =========================================================
   helpers
   ========================================================= */
function sortCostIndexName(a, b) {
  const getNo = (s) => {
    const m = String(s || "").match(/^\s*(\d+)/);
    return m ? Number(m[1]) : Number.POSITIVE_INFINITY;
  };
  const na = getNo(a?.cost_index_name);
  const nb = getNo(b?.cost_index_name);
  if (na !== nb) return na - nb;
  return String(a?.cost_index_name || "").localeCompare(
    String(b?.cost_index_name || ""),
    "th"
  );
}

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

  return Array.from(map.entries()).sort((a, b) =>
    String(a[0]).localeCompare(String(b[0]), "th")
  );
}

/* =========================================================
   Page
   ========================================================= */
export default function RequestCostPage() {
  const { year, requestId } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState(null);

  const [openKeys, setOpenKeys] = useState(new Set());

  useEffect(() => {
    let alive = true;

    const load = async () => {
      setLoading(true);
      setError("");
      setDetail(null);
      setOpenKeys(new Set());

      try {
        const res = await axiosClient.get(
          `/api/request-costindex/${year}/${requestId}/detail/`
        );
        const normalized = normalizeDetail(res?.data);

        if (!alive) return;
        setDetail(normalized);

        // เปิดทุกผนวกเป็นค่าเริ่มต้น
        //setOpenKeys(new Set(normalized.data.map((g) => g.key)));
      } catch (e) {
        if (!alive) return;
        setError(e?.message || "โหลดข้อมูลไม่สำเร็จ");
      } finally {
        if (alive) setLoading(false);
      }
    };

    load();
    return () => {
      alive = false;
    };
  }, [year, requestId]);

  const toggleAppendix = (key) => {
    setOpenKeys((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const act1Groups = useMemo(
    () => groupByAct1(detail?.data || []),
    [detail]
  );

  const grandTotal = useMemo(() => {
    if (!detail?.data) return 0;
    return detail.data.reduce(
      (sum, g) => sum + (Number(g.total_amount) || 0),
      0
    );
  }, [detail]);

  const requestName = detail?.request_name || "";

  const styles = {
    act1Title: { fontWeight: 600, fontSize: 16, marginBottom: 10 },
    appendixRow: {
      display: "flex",
      justifyContent: "space-between",
      fontWeight: 600,
      color: "#2f9e44",
      cursor: "pointer",
      padding: "6px 0",
    },
    dashed: { borderTop: "1px dashed #ccc", margin: "6px 0 10px" },
    gridHeader: {
      display: "grid",
      gridTemplateColumns: "1fr 90px 110px 90px 140px",
      gap: 8,
      fontWeight: 600,
      marginBottom: 6,
    },
    gridRow: {
      display: "grid",
      gridTemplateColumns: "1fr 90px 110px 90px 140px",
      gap: 8,
      padding: "2px 0",
    },
    right: { textAlign: "right" },
  };

  return (
    <div style={{ padding: 16 }}>
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <div>
            <Title level={4} style={{ margin: 0 }}>
              รายละเอียดผนวกเกณฑ์
            </Title>
            <Text type="secondary">
              ปี {year} • คำขอ {requestId}
              {requestName ? ` : ${requestName}` : ""}
            </Text>
          </div>
          
        </div>
      </Card>

      <Card style={{ marginTop: 12 }}>
        {loading && <Spin />}
        {!loading && error && <Alert type="error" showIcon message={error} />}

        {!loading && !error && detail && (
          <>
            {/* แถวสรุปบน */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                marginBottom: 8,
              }}
            >
              <Text type="secondary">
                {/* รวมทั้งหมด {detail.total_groups} กลุ่ม */}
              </Text>
              <span style={{ fontWeight: 700, color: "#000" }}>
                รวม   {fmt(grandTotal)}
              </span>
            </div>

            {/* เนื้อหา */}
            {act1Groups.map(([act1, groups]) => (
              <div key={act1} style={{ marginTop: 10 }}>
                <div style={styles.act1Title}>{act1}</div>

                {groups.map((g) => {
                  const isOpen = openKeys.has(g.key);
                  return (
                    <div key={g.key}>
                      <div
                        style={styles.appendixRow}
                        onClick={() => toggleAppendix(g.key)}
                      >
                        <span>
                          {isOpen ? "−" : "+"}
                          {g.cost_index_name}
                        </span>
                        <span>{fmt(g.total_amount)}</span>
                      </div>

                      {isOpen && (
                        <>
                          <div style={styles.dashed} />
                          <div style={styles.gridHeader}>
                            <div>เกณฑ์/รายการ</div>
                            <div style={styles.right}>จำนวน</div>
                            <div style={styles.right}>อัตรา</div>
                            <div style={styles.right}>ตัวคูณ</div>
                            <div style={styles.right}>รวม (บาท)</div>
                          </div>

                          {g.criteria.map((c, idx) => (
                            <div key={idx} style={styles.gridRow}>
                              <div>{c.rc_cost_name}</div>
                              <div style={styles.right}>{c.quantity}</div>
                              <div style={styles.right}>
                                {fmt(c.cost_amount)}
                              </div>
                              <div style={styles.right}>
                                {c.cost_multiplier ?? "-"}
                              </div>
                              <div style={styles.right}>
                                {fmt(c.amount_total)}
                              </div>
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </>
        )}
      </Card>
    </div>
  );
}

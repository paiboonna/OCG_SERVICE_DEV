import React, { useEffect, useState } from "react";
import {
  Card,
  Typography,
  Space,
  Alert,
  Select,
  Row,
  Col,
} from "antd";
import { useParams, useNavigate } from "react-router-dom";

import IndicatorDashboard from "../components/IndicatorDashboard";
import IndicatorTable from "../components/IndicatorTable";

const { Title, Text } = Typography;
const { Option } = Select;

const API_BASE = import.meta.env.VITE_API_URL || "";

// ✅ แปลงรอบประเมินปี 2569 ให้กลับมาเป็นรอบมาตรฐานเดิม
// 2568: 2/3/4
// 2569: 101/102/103 -> 2/3/4
function normalizeCycle(cycle) {
  const c = Number(cycle);

  if (c === 101) return 2; // รอบ 6 เดือน
  if (c === 102) return 3; // รอบ 9 เดือน
  if (c === 103) return 4; // รอบ 12 เดือน

  return c;
}

// ==== helper สำหรับ sort รหัสตัวชี้วัด ====
function parseIndCode(code) {
  return String(code)
    .split(".")
    .map((n) => Number(n));
}

function compareRow(a, b) {
  const da = Number(a.dimensionNo) || 0;
  const db = Number(b.dimensionNo) || 0;
  if (da !== db) return da - db;

  const pa = parseIndCode(a.indCode);
  const pb = parseIndCode(b.indCode);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na !== nb) return na - nb;
  }
  return 0;
}

export default function IndicatorKpiPage() {
  const params = useParams();
  const navigate = useNavigate();

  const initialYear = params.year ? Number(params.year) : 2568;
  const initialOrgId = params.orgId ? Number(params.orgId) : null;

  const [year, setYear] = useState(initialYear);
  const [orgId, setOrgId] = useState(initialOrgId);
  const [orgOptions, setOrgOptions] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [rows, setRows] = useState([]);
  const [dimRowSpan, setDimRowSpan] = useState([]);

  // ✅ สำหรับ Dashboard
  const [chartData, setChartData] = useState([]);
  const [chartSeries, setChartSeries] = useState([]);     // มิติ
  const [pieData, setPieData] = useState([]);             // น้ำหนักรวมตามมิติ
  const [headerPieData, setHeaderPieData] = useState([]); // น้ำหนักรวมตามรูปแบบ
  const [gaugeData, setGaugeData] = useState([]);         // คะแนนรวมเฉลี่ย 6/9/12

  // sync state → URL
  useEffect(() => {
    if (orgId) {
      navigate(`/indicator/${year}/${orgId}`, { replace: true });
    } else if (year) {
      navigate(`/indicator/${year}`, { replace: true });
    } else {
      navigate(`/indicator`, { replace: true });
    }
  }, [year, orgId, navigate]);

  // โหลดข้อมูลจาก API ทุกครั้งที่เปลี่ยนปี/หน่วยงาน
  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        setError("");

        let url = `${API_BASE}/api/indicator`;
        const query = [];
        if (year) query.push(`year=${year}`);
        if (orgId) query.push(`orgId=${orgId}`);
        if (query.length) url += `?${query.join("&")}`;

        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        const indicators = data?.INDICATORS || [];
        const tableRows = [];
        const orgMap = new Map();

        // ---------- 1) เตรียมข้อมูล "ตาราง" ----------
       indicators.forEach((ind) => {
          const resultByCycle = {};
          (ind.RESULT || []).forEach((r) => {
            const cycle = normalizeCycle(r.MONTHS_CYCLE);
            resultByCycle[cycle] = {
              ...r,
              MONTHS_CYCLE: cycle,
              ORIGINAL_MONTHS_CYCLE: r.MONTHS_CYCLE,
            };
          });

          if (ind.RTARF_ORG_ID) {
            orgMap.set(ind.RTARF_ORG_ID, ind.ORG_NAME);
          }

          tableRows.push({
            key: ind.IND_ID,
            dimensionNo: ind.IND_DIMENSION,
            dimensionName: ind.IND_DIMENSION_NAME,
            indCode: ind.IND_CODE,
            indName: ind.IND_NAME,
            headerTypeName: ind.IND_HEADER_TYPE_NAME,
            r6: resultByCycle[2],
            r9: resultByCycle[3],
            r12: resultByCycle[4],
            statusText: resultByCycle[4]?.RESULT_IND_STATUS || "",
            weight: ind.IND_WEIGHT,
            orgId: ind.RTARF_ORG_ID,
            orgName: ind.ORG_NAME,
          });
          
        });
        

        

        // sort ตามมิติ -> รหัสตัวชี้วัด
        tableRows.sort(compareRow);

        // คำนวณ rowSpan สำหรับคอลัมน์ "มิติตัวชี้วัด"
        const spanArr = new Array(tableRows.length).fill(0);
        let lastDim = null;
        let startIndex = 0;

        tableRows.forEach((row, index) => {
          if (row.dimensionNo !== lastDim) {
            if (index > 0) {
              spanArr[startIndex] = index - startIndex;
            }
            lastDim = row.dimensionNo;
            startIndex = index;
          }
          if (index === tableRows.length - 1) {
            spanArr[startIndex] = index - startIndex + 1;
          }
        });

        setRows(tableRows);
        setDimRowSpan(spanArr);

        // options หน่วยงาน เรียงตามรหัส
        const orgOpts = Array.from(orgMap.entries())
          .map(([id, name]) => ({
            value: Number(id),
            label: `${id} - ${name}`,
          }))
          .sort((a, b) => a.value - b.value);
        setOrgOptions(orgOpts);

        // ---------- 2) เตรียมข้อมูล "Dashboard ตามมิติ / Gauge" ----------
        // ✅ ใช้ normalizeCycle() ตัวกลาง เพื่อให้ Dashboard/Gauge รองรับทั้งปี 2568 และ 2569
        const cycleMeta = {
          2: "รอบ 6 เดือน",
          3: "รอบ 9 เดือน",
          4: "รอบ 12 เดือน",
        };

        const agg = {};           // cycle -> dimensionName -> {sum,count}
        const dimSet = new Set();

        // ❗ ตอนนี้ใช้ "น้ำหนักรวม" แทน "จำนวนตัวชี้วัด"
        const dimWeightMap = new Map();     // มิติ -> ผลรวมน้ำหนัก
        const headerWeightMap = new Map();  // รูปแบบ -> ผลรวมน้ำหนัก

        indicators.forEach((ind) => {
          const dimName =
            ind.IND_DIMENSION_NAME ||
            (ind.IND_DIMENSION ? `มิติที่ ${ind.IND_DIMENSION}` : "ไม่ระบุมิติ");

          const headerName = ind.IND_HEADER_TYPE_NAME || "ไม่ระบุรูปแบบ";
          const weight = Number(ind.IND_WEIGHT) || 0;

          // สะสมน้ำหนักตามมิติ
          dimWeightMap.set(dimName, (dimWeightMap.get(dimName) || 0) + weight);
          // สะสมน้ำหนักตามรูปแบบตัวชี้วัด
          headerWeightMap.set(
            headerName,
            (headerWeightMap.get(headerName) || 0) + weight
          );

          (ind.RESULT || []).forEach((r) => {
            const cycle = normalizeCycle(r.MONTHS_CYCLE);
            if (!cycleMeta[cycle]) return;

            const v = Number(r.RESULT_CAL);
            if (Number.isNaN(v)) return;

            if (!agg[cycle]) agg[cycle] = {};
            if (!agg[cycle][dimName]) {
              agg[cycle][dimName] = { sum: 0, count: 0 };
            }
            agg[cycle][dimName].sum += v;
            agg[cycle][dimName].count += 1;

            dimSet.add(dimName);
          });
        });

        // จัดลำดับมิติตามเลข 1,2,3,4
        const seriesKeys = Array.from(dimSet).sort((a, b) => {
          const na = parseInt(a.replace(/\D/g, ""), 10) || 0;
          const nb = parseInt(b.replace(/\D/g, ""), 10) || 0;
          return na - nb;
        });

        const chartRows = Object.entries(agg)
          .sort(([a], [b]) => Number(a) - Number(b))
          .map(([cycle, perDim]) => {
            const row = { cycle: cycleMeta[cycle] };
            seriesKeys.forEach((dim) => {
              const s = perDim[dim];
              row[dim] = s ? s.sum / s.count : 0;
            });
            return row;
          });

        setChartSeries(seriesKeys);
        setChartData(chartRows);

        // ---------- 2.1) Gauge: คะแนนรวมเฉลี่ยต่อรอบ (ทุกมิติรวมกัน) ----------
        const gauges = [2, 3, 4].map((cycle) => {
          const perDim = agg[cycle] || {};
          let sumAll = 0;
          let countAll = 0;
          Object.values(perDim).forEach((s) => {
            sumAll += s.sum;
            countAll += s.count;
          });
          const avg = countAll > 0 ? sumAll / countAll : 0;
          return {
            cycle,
            label: cycleMeta[cycle],
            value: Number(avg.toFixed(2)),
          };
        });
        setGaugeData(gauges);

        // ---------- 3) Pie น้ำหนักรวมตาม "มิติ" ----------
        const pie = Array.from(dimWeightMap.entries())
          .sort((a, b) => {
            const na = parseInt(a[0].replace(/\D/g, ""), 10) || 0;
            const nb = parseInt(b[0].replace(/\D/g, ""), 10) || 0;
            return na - nb;
          })
          .map(([name, weight]) => ({
            name,
            value: weight,
          }));
        setPieData(pie);

        // ---------- 4) Donut น้ำหนักรวมตาม "รูปแบบตัวชี้วัด" ----------
        const headerPie = Array.from(headerWeightMap.entries())
          .sort((a, b) => a[0].localeCompare(b[0], "th"))
          .map(([name, weight]) => ({
            name,
            value: weight,
          }));
        setHeaderPieData(headerPie);
      } catch (err) {
        console.error(err);
        setError(err.message || "ไม่สามารถโหลดข้อมูลตัวชี้วัดได้");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [year, orgId]);

  const yearOptions = [2568, 2569];

  return (
    <Space direction="vertical" size="large" style={{ display: "flex" }}>
      <Title level={4} style={{ margin: 0 }}>
        รายงานการประเมินผลการปฏิบัติราชการ{" "}
        {year ? `ปีงบประมาณ ${year}` : ""}
      </Title>

      {/* Filter */}
      <Card size="small">
        <Row gutter={16}>
          <Col xs={12} sm={8} md={4}>
            <Space direction="vertical" size={4}>
              <Text strong>ปีงบประมาณ</Text>
              <Select
                value={year}
                style={{ width: "100%" }}
                onChange={setYear}
              >
                {yearOptions.map((y) => (
                  <Option key={y} value={y}>
                    {y}
                  </Option>
                ))}
              </Select>
            </Space>
          </Col>

          <Col xs={24} sm={12} md={6}>
            <Space direction="vertical" size={4}>
              <Text strong>หน่วยงาน</Text>
              <Select
                allowClear
                placeholder="เลือกหน่วยงาน (ทั้งหมด)"
                value={orgId}
                style={{ width: "100%" }}
                onChange={(val) => setOrgId(val || null)}
              >
                {orgOptions.map((o) => (
                  <Option key={o.value} value={o.value}>
                    {o.label}
                  </Option>
                ))}
              </Select>
            </Space>
          </Col>
        </Row>
      </Card>

      {error && (
        <Alert
          type="error"
          showIcon
          message="เกิดข้อผิดพลาดในการโหลดข้อมูลตัวชี้วัด"
          description={error}
        />
      )}

      {/* Dashboard: Bar + Gauge + Donut */}
      <IndicatorDashboard
        loading={loading}
        chartData={chartData}
        chartSeries={chartSeries}
        pieData={pieData}
        headerPieData={headerPieData}
        gaugeData={gaugeData}
      />

      {/* ตารางข้อมูลตัวชี้วัด */}
      <IndicatorTable loading={loading} rows={rows} dimRowSpan={dimRowSpan} />
    </Space>
  );
}

// src/components/Request01/Request01Panel.jsx
import React, { useMemo, useState } from "react";

import {
  Card,
  Row,
  Col,
  Select,
  Button,
  Space,
  Typography,
  Spin,
  Alert,
  Input,
  Tooltip,
} from "antd";
import * as XLSX from "xlsx";

import useRequest01 from "./useRequest01";
import Request01Table from "./Request01Table";

import { FileExcelOutlined } from "@ant-design/icons";

const { Title, Text } = Typography;
const { Search } = Input;

const yearOptions = [
  { value: 2568, label: "2568" },
  { value: 2569, label: "2569" },
  { value: 2570, label: "2570" },
];

const toNum = (v) => (v == null ? 0 : Number(v) || 0);

/* -----------------------------------------------------
    1) FLATTEN REQUESTS (จาก JSON → รายการ request)
----------------------------------------------------- */
function flattenRequests(data) {
  const out = [];
  if (!Array.isArray(data)) return out;

  data.forEach((y) => {
    (y.plans || []).forEach((p) => {
      (p.products || []).forEach((prod) => {
        (prod.main_activities || []).forEach((m) => {
          (m.sub_activities || []).forEach((s) => {
            (s.orgs || []).forEach((o) => {
              (o.requests || []).forEach((r) => {
                out.push({
                  budget_year: y.budget_year,

                  plan_no: p.plan_no,
                  plan_name: p.plan_name,

                  product_no: prod.product_no,
                  product_name: prod.product_name,

                  main_activity_no: m.main_activity_no,
                  main_activity_name: m.main_activity_name,

                  sub_activity_no: s.sub_activity_no,
                  sub_activity_name: s.sub_activity_name,

                  org_line: m.org_line,
                  org_line_name: m.org_line_name,

                  org_id: o.org_id,
                  org_name: o.org_name,

                  budget_request_id: r.budget_request_id,
                  request_name: r.name,
                  total_amount: r.total_amount ?? 0,
                });
              });
            });
          });
        });
      });
    });
  });

  return out;
}

/* -----------------------------------------------------
   2) BUILD INDENT TABLE ROWS (ปี → แผน → ผลผลิต...)
----------------------------------------------------- */
function buildTableRowsFromRequests(reqs) {
  const rows = [];
  if (!reqs || reqs.length === 0) return rows;

  const year = reqs[0].budget_year;
  let yearTotal = 0;
  const planMap = new Map();

  reqs.forEach((r) => {
    const amt = toNum(r.total_amount);
    yearTotal += amt;

    let plan = planMap.get(r.plan_no);
    if (!plan) {
      plan = {
        plan_no: r.plan_no,
        plan_name: r.plan_name,
        sum: 0,
        products: new Map(),
      };
      planMap.set(r.plan_no, plan);
    }
    plan.sum += amt;

    let product = plan.products.get(r.product_no);
    if (!product) {
      product = {
        product_no: r.product_no,
        product_name: r.product_name,
        sum: 0,
        mains: new Map(),
      };
      plan.products.set(r.product_no, product);
    }
    product.sum += amt;

    let main = product.mains.get(r.main_activity_no);
    if (!main) {
      main = {
        main_activity_no: r.main_activity_no,
        main_activity_name: r.main_activity_name,
        sum: 0,
        subs: new Map(),
      };
      product.mains.set(r.main_activity_no, main);
    }
    main.sum += amt;

    let sub = main.subs.get(r.sub_activity_no);
    if (!sub) {
      sub = {
        sub_activity_no: r.sub_activity_no,
        sub_activity_name: r.sub_activity_name,
        sum: 0,
        items: [],
      };
      main.subs.set(r.sub_activity_no, sub);
    }
    sub.sum += amt;
    sub.items.push(r);
  });

  rows.push({
    key: `year-${year}`,
    level: "year",
    indent: 0,
    isGroup: true,
    title: `ปีงบประมาณ ${year}`,
    org_name: "",
    amount: yearTotal,
  });

  planMap.forEach((plan) => {
    rows.push({
      key: `plan-${plan.plan_no}`,
      level: "plan",
      indent: 1,
      isGroup: true,
      title: `แผนงาน ${plan.plan_no} : ${plan.plan_name}`,
      org_name: "",
      amount: plan.sum,
    });

    plan.products.forEach((product) => {
      rows.push({
        key: `prod-${plan.plan_no}-${product.product_no}`,
        level: "product",
        indent: 2,
        isGroup: true,
        title: `ผลผลิต ${product.product_no} : ${product.product_name}`,
        org_name: "",
        amount: product.sum,
      });

      product.mains.forEach((main) => {
        rows.push({
          key: `main-${main.main_activity_no}`,
          level: "main",
          indent: 3,
          isGroup: true,
          title: `กิจกรรมหลัก ${main.main_activity_no} : ${main.main_activity_name}`,
          org_name: "",
          amount: main.sum,
        });

        main.subs.forEach((s) => {
          rows.push({
            key: `sub-${main.main_activity_no}-${s.sub_activity_no}`,
            level: "sub",
            indent: 4,
            isGroup: true,
            title: `กิจกรรมรอง ${s.sub_activity_no} : ${s.sub_activity_name}`,
            org_name: "",
            amount: s.sum,
          });

          let idx = 1;
          s.items.forEach((r) => {
            rows.push({
              key: `req-${r.budget_request_id}`,
              level: "item",
              indent: 5,
              isGroup: false,
              title: `รายการที่ ${idx} : ${r.request_name || "-"}`,
              org_name: r.org_name || "",
              amount: r.total_amount ?? null,

              // ✅ สำคัญ: ใส่ request id เพื่อใช้ยิง /detail/
              budget_request_id: r.budget_request_id,
              request_name: r.request_name,
            });
            idx += 1;
          });
        });
      });
    });
  });

  return rows;
}

/* -----------------------------------------------------
                 PANEL
----------------------------------------------------- */
export default function Request01Panel() {
  const [year, setYear] = useState(2570);
  const [orgId, setOrgId] = useState("ALL");

  const [q, setQ] = useState("");
  const [planNo, setPlanNo] = useState("ALL");
  const [productNo, setProductNo] = useState("ALL");
  const [mainNo, setMainNo] = useState("ALL");
  const [subNo, setSubNo] = useState("ALL");

  // ✅ สายงาน
  const [orgLine, setOrgLine] = useState("ALL");

  // โหลดข้อมูลจาก API (ทั้งปี)
  const { loading, error, data } = useRequest01({ year });

  const allRequests = useMemo(() => flattenRequests(data), [data]);

  const orgOptions = useMemo(() => {
    const map = new Map();

    allRequests.forEach((r) => {
      if (!r.org_id) return;
      if (!map.has(r.org_id)) {
        map.set(r.org_id, r.org_name);
      }
    });

    return [
      { value: "ALL", label: "ทุกหน่วยงาน" },
      ...Array.from(map.entries())
        .sort((a, b) => Number(a[0]) - Number(b[0]))
        .map(([value, label]) => ({
          value,
          label: ` ${label}`,
        })),
    ];
  }, [allRequests]);

  const orgLineOptions = useMemo(() => {
    const map = new Map();

    allRequests.forEach((r) => {
      if (!r.org_line) return;
      if (!map.has(r.org_line)) {
        map.set(r.org_line, `${r.org_line} : ${r.org_line_name}`);
      }
    });

    return [
      { value: "ALL", label: "ทุกสายงาน" },
      ...Array.from(map.entries())
        .sort((a, b) => Number(a[0]) - Number(b[0]))
        .map(([value, label]) => ({
          value,
          label,
        })),
    ];
  }, [allRequests]);

  const planOptions = useMemo(() => {
    const map = new Map();

    allRequests.forEach((r) => {
      if (!map.has(r.plan_no)) {
        map.set(r.plan_no, r.plan_name);
      }
    });

    return [
      { value: "ALL", label: "ทุกแผนงาน" },
      ...Array.from(map.entries()).map(([value, label]) => ({
        value,
        label,
      })),
    ];
  }, [allRequests]);

  const productOptions = useMemo(() => {
    const map = new Map();
    allRequests.forEach((r) => {
      if (planNo !== "ALL" && r.plan_no !== planNo) return;
      if (!map.has(r.product_no)) {
        map.set(r.product_no, ` ${r.product_name}`);
      }
    });
    return [
      { value: "ALL", label: "ทุกผลผลิต" },
      ...Array.from(map.entries()).map(([value, label]) => ({ value, label })),
    ];
  }, [allRequests, planNo]);

  const mainOptions = useMemo(() => {
    const map = new Map();
    allRequests.forEach((r) => {
      if (planNo !== "ALL" && r.plan_no !== planNo) return;
      if (productNo !== "ALL" && r.product_no !== productNo) return;
      if (!map.has(r.main_activity_no)) {
        map.set(r.main_activity_no, ` ${r.main_activity_no} : ${r.main_activity_name}`);
      }
    });
    return [
      { value: "ALL", label: "ทุกกิจกรรมหลัก" },
      ...Array.from(map.entries()).map(([value, label]) => ({ value, label })),
    ];
  }, [allRequests, planNo, productNo]);

  const subOptions = useMemo(() => {
    const map = new Map();
    allRequests.forEach((r) => {
      if (planNo !== "ALL" && r.plan_no !== planNo) return;
      if (productNo !== "ALL" && r.product_no !== productNo) return;
      if (mainNo !== "ALL" && r.main_activity_no !== mainNo) return;
      if (!map.has(r.sub_activity_no)) {
        map.set(r.sub_activity_no, ` ${r.sub_activity_no} : ${r.sub_activity_name}`);
      }
    });
    return [
      { value: "ALL", label: "ทุกกิจกรรมรอง" },
      ...Array.from(map.entries()).map(([value, label]) => ({ value, label })),
    ];
  }, [allRequests, planNo, productNo, mainNo]);

  const filteredRequests = useMemo(() => {
    const kw = q.trim().toLowerCase();

    return allRequests.filter((r) => {
      if (orgId !== "ALL" && String(r.org_id) !== String(orgId)) return false;
      if (orgLine !== "ALL" && String(r.org_line) !== String(orgLine)) return false;

      if (planNo !== "ALL" && r.plan_no !== planNo) return false;
      if (productNo !== "ALL" && r.product_no !== productNo) return false;
      if (mainNo !== "ALL" && r.main_activity_no !== mainNo) return false;
      if (subNo !== "ALL" && r.sub_activity_no !== subNo) return false;

      if (kw) {
        const name = String(r.request_name || "").toLowerCase();
        const lineName = String(r.org_line_name || "").toLowerCase();
        if (!name.includes(kw) && !lineName.includes(kw)) return false;
      }
      return true;
    });
  }, [allRequests, orgId, orgLine, planNo, productNo, mainNo, subNo, q]);

  const tableRows = useMemo(() => buildTableRowsFromRequests(filteredRequests), [filteredRequests]);

  const handleExportCostIndexXls = () => {
    const base = import.meta.env.VITE_API_URL; // เช่น http://localhost:3000
    const url = `${base}/api/request-costindex/${year}/export/xls`;
    window.open(url, "_blank");
  };

  return (
    <Space direction="vertical" size="large" style={{ display: "flex" }}>
      <Card>
        <Row gutter={[16, 16]} align="middle">
          <Col xs={24} lg={12}>
            <Title level={4} style={{ margin: 0 }}>
              ข้อมูลคำของบประมาณรายจ่าย (โครงสร้างงบประมาณ)
            </Title>
          </Col>
        </Row>

        <Row gutter={[16, 16]} align="middle" style={{ marginTop: 8 }}>
          <Col xs={12} lg={3}>
            <Text type="secondary">ปีงบประมาณ</Text>
            <Select
              style={{ width: "100%", marginTop: 6 }}
              options={yearOptions}
              value={year}
              onChange={(val) => {
                setYear(val);
                setOrgId("ALL");
                setOrgLine("ALL");
                setPlanNo("ALL");
                setProductNo("ALL");
                setMainNo("ALL");
                setSubNo("ALL");
              }}
            />
          </Col>

          <Col xs={12} lg={3}>
            <Text type="secondary">หน่วยงาน</Text>
            <Select
              style={{ width: "100%", marginTop: 6 }}
              options={orgOptions}
              value={orgId}
              onChange={setOrgId}
              placeholder="เลือกหน่วยงาน"
              showSearch
              optionFilterProp="label"
            />
          </Col>

          <Col xs={24} lg={6}>
            <Text type="secondary">สายงาน</Text>
            <Select
              style={{ width: "100%", marginTop: 6 }}
              options={orgLineOptions}
              value={orgLine}
              onChange={setOrgLine}
              placeholder="เลือกสายงาน"
              showSearch
              optionFilterProp="label"
            />
          </Col>

          <Col xs={24} lg={6}>
            <Text type="secondary">ค้นหา (รายการ / สายงาน)</Text>
            <Search
              placeholder="พิมพ์ชื่อรายการ หรือชื่อสายงาน"
              allowClear
              value={q}
              onChange={(e) => setQ(e.target.value)}
              style={{ marginTop: 6 }}
            />
          </Col>

          <Col xs={24} lg={4} style={{ textAlign: "right" }} />
        </Row>

        <Row gutter={[16, 16]} style={{ marginTop: 12 }}>
          <Col xs={24} md={6}>
            <Text type="secondary">แผนงาน</Text>
            <Select
              style={{ width: "100%", marginTop: 4 }}
              options={planOptions}
              value={planNo}
              onChange={(val) => {
                setPlanNo(val);
                setProductNo("ALL");
                setMainNo("ALL");
                setSubNo("ALL");
              }}
            />
          </Col>

          <Col xs={24} md={6}>
            <Text type="secondary">ผลผลิต</Text>
            <Select
              style={{ width: "100%", marginTop: 4 }}
              options={productOptions}
              value={productNo}
              onChange={(val) => {
                setProductNo(val);
                setMainNo("ALL");
                setSubNo("ALL");
              }}
            />
          </Col>

          <Col xs={24} md={6}>
            <Text type="secondary">กิจกรรมหลัก</Text>
            <Select
              style={{ width: "100%", marginTop: 4 }}
              options={mainOptions}
              value={mainNo}
              onChange={(val) => {
                setMainNo(val);
                setSubNo("ALL");
              }}
            />
          </Col>

          <Col xs={24} md={6}>
            <Text type="secondary">กิจกรรมรอง</Text>
            <Select
              style={{ width: "100%", marginTop: 4 }}
              options={subOptions}
              value={subNo}
              onChange={setSubNo}
            />
          </Col>
        </Row>

        <Row gutter={[16, 16]} style={{ marginTop: 12 }} justify="end">
          <Col>
            <Tooltip title="แสดงรายงาน (ผนวกเกณฑ์)">
              <Button type="primary" icon={<FileExcelOutlined />} onClick={handleExportCostIndexXls} />
            </Tooltip>
            {" "}
            แสดงรายงาน (ผนวกเกณฑ์)
          </Col>
        </Row>
      </Card>

      <Card>
        {loading && <Spin size="large" />}

        {error && (
          <Alert
            type="error"
            message="เกิดข้อผิดพลาด"
            description={error}
            showIcon
            style={{ marginTop: 12 }}
          />
        )}

        {!loading && !error && (
          // ✅ ส่ง year เข้าไป เพื่อให้ Table เรียก /detail/ ได้
          <Request01Table loading={loading} data={tableRows} year={year} />
        )}
      </Card>
    </Space>
  );
}

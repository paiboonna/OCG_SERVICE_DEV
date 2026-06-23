import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Button,
  Card,
  DatePicker,
  Form,
  Input,
  Select,
  Space,
  message,
} from "antd";
import { ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import dayjs from "dayjs";

import { useAuth } from "../context/AuthContext";
import { authFetch } from "../context/authFetch";

import BudgetCtrlCardTable from "../components/budgetCtrlCard/BudgetCtrlCardTable";
import BudgetCtrlCardDashboard from "../components/budgetCtrlCard/BudgetCtrlCardDashboard";
import {
  buildTreeRows,
  collectAllKeys,
} from "../components/budgetCtrlCard/budgetCtrlCard.utils";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";
const API_ROOT = API_BASE.replace(/\/$/, "").endsWith("/api")
  ? API_BASE.replace(/\/$/, "")
  : `${API_BASE.replace(/\/$/, "")}/api`;

async function readJsonSafe(res) {
  const text = await res.text();

  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { raw: text };
  }
}

function getApiMessage(data, fallback) {
  return data?.message || data?.error || data?.raw || fallback;
}

export default function BudgetCtrlCardResultPage() {
  const auth = useAuth();
  const { year, orgId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [form] = Form.useForm();

  const budgetYear = year || "2569";
  const orgCode = orgId || "all";
  const toMonth = searchParams.get("to_month") || "";

  const [loading, setLoading] = useState(false);
  const [orgLoading, setOrgLoading] = useState(false);
  const [rawData, setRawData] = useState([]);
  const [summary, setSummary] = useState({});
  const [expandedRowKeys, setExpandedRowKeys] = useState([]);
  const [showTransferCols, setShowTransferCols] = useState(false);
  const [orgOptions, setOrgOptions] = useState([
    { label: "ทั้งหมด", value: "all", orgName: "ทั้งหมด" },
  ]);

  const treeData = useMemo(() => buildTreeRows(rawData), [rawData]);

  const selectedOrgLabel = useMemo(() => {
    if (orgCode === "all") return "ทั้งหมด";

    const found = orgOptions.find((o) => String(o.value) === String(orgCode));
    return found?.orgName || found?.label || orgCode;
  }, [orgCode, orgOptions]);

  const buildQueryString = useCallback((org, month) => {
    const params = new URLSearchParams();

    if (org && org !== "all") {
      params.set("org_id", org);
    }

    if (month) {
      params.set("to_month", month);
    }

    const query = params.toString();
    return query ? `?${query}` : "";
  }, []);

  const fetchOrgs = useCallback(
    async (y = budgetYear) => {
      if (!auth?.user) return;

      setOrgLoading(true);

      try {
        const res = await authFetch(
          `${API_ROOT}/budget-ctrl_card_result/orgs/${y}`,
          {},
          auth
        );

        const data = await readJsonSafe(res);

        if (!res.ok) {
          throw new Error(getApiMessage(data, "โหลดรายชื่อหน่วยงานไม่สำเร็จ"));
        }

        const list = data?.data || [];

        setOrgOptions([
          { label: "ทั้งหมด", value: "all", orgName: "ทั้งหมด" },
          ...list.map((o) => ({
            label: `${o.ORG_NAME || ""}`,
            value: String(o.ORG_ID),
            orgName: o.ORG_NAME || String(o.ORG_ID),
          })),
        ]);
      } catch (err) {
        console.error(err);
        message.error(err?.message || "โหลดรายชื่อหน่วยงานไม่สำเร็จ");
        setOrgOptions([{ label: "ทั้งหมด", value: "all", orgName: "ทั้งหมด" }]);
      } finally {
        setOrgLoading(false);
      }
    },
    [auth, budgetYear]
  );

  const fetchData = useCallback(
    async (y = budgetYear, org = orgCode, month = toMonth) => {
      if (!auth?.user) return;

      setLoading(true);

      try {
        const queryString = buildQueryString(org, month);

        // ✅ ตารางต้องดึงจาก detail API
        const url = `${API_ROOT}/budget-ctrl_card_result/detail/${y}${queryString}`;

        const res = await authFetch(url, {}, auth);
        const data = await readJsonSafe(res);

        if (!res.ok) {
          throw new Error(getApiMessage(data, "โหลดข้อมูลไม่สำเร็จ"));
        }

        const apiData = data?.data || [];
        const builtTree = buildTreeRows(apiData);

        setRawData(apiData);
        setSummary(data?.summary || {});
        setExpandedRowKeys(collectAllKeys(builtTree));
      } catch (err) {
        console.error(err);
        message.error(err?.message || "โหลดข้อมูลไม่สำเร็จ");
        setRawData([]);
        setSummary({});
        setExpandedRowKeys([]);
      } finally {
        setLoading(false);
      }
    },
    [auth, budgetYear, orgCode, toMonth, buildQueryString]
  );

  useEffect(() => {
    form.setFieldsValue({
      budget_year: budgetYear,
      org_id: orgCode || "all",
      to_month: toMonth ? dayjs(`${Number(budgetYear) - 543}-${toMonth}-01`) : null,
    });

    if (!auth?.user) return;

    fetchOrgs(budgetYear);
    fetchData(budgetYear, orgCode, toMonth);
  }, [
    auth?.user,
    budgetYear,
    orgCode,
    toMonth,
    form,
    fetchOrgs,
    fetchData,
  ]);

  const handleSearch = (values) => {
    const y = values.budget_year || "2569";
    const org = values.org_id || "all";
    const month = values.to_month ? values.to_month.format("MM") : "";

    const params = new URLSearchParams();

    if (month) {
      params.set("to_month", month);
    }

    navigate({
      pathname: `/budget-ctrl-card-result/${y}/${org}`,
      search: params.toString(),
    });
  };

  const handleReset = () => {
    form.setFieldsValue({
      org_id: "all",
      to_month: null,
    });

    navigate(`/budget-ctrl-card-result/${budgetYear}/all`);
  };

  return (
    <div style={{ padding: 16 }}>
      <Card
        title={`สถานภาพงบประมาณ ปี ${budgetYear} / หน่วย ${selectedOrgLabel}`}
        extra={
          <Button
            icon={<ReloadOutlined />}
            onClick={() => fetchData(budgetYear, orgCode, toMonth)}
          >
            โหลดใหม่
          </Button>
        }
      >
       {/* <BudgetCtrlCardDashboard
          budgetYear={budgetYear}
          orgName={selectedOrgLabel}
          summary={summary}
          treeData={treeData}
        />
*/}
        <Form
          form={form}
          layout="inline"
          onFinish={handleSearch}
          style={{
            marginBottom: 16,
            padding: 12,
            background: "#fafafa",
            borderRadius: 8,
          }}
        >
          <Form.Item
            label="ปีงบประมาณ"
            name="budget_year"
            rules={[{ required: true, message: "กรุณาระบุปีงบประมาณ" }]}
          >
            <Input
              placeholder="2569"
              style={{ width: 140 }}
              onBlur={(e) => {
                const y = e.target.value;
                if (y) fetchOrgs(y);
              }}
            />
          </Form.Item>

          <Form.Item label="หน่วยงาน" name="org_id">
            <Select
              showSearch
              loading={orgLoading}
              placeholder="เลือกหน่วยงาน"
              style={{ width: 460 }}
              options={orgOptions}
              optionFilterProp="label"
              filterOption={(input, option) =>
                String(option?.label || "")
                  .toLowerCase()
                  .includes(input.toLowerCase())
              }
            />
          </Form.Item>

          <Form.Item label="ถึงเดือน" name="to_month">
            <DatePicker
              picker="month"
              format="MM/YYYY"
              placeholder="เลือกเดือน"
              allowClear
              style={{ width: 160 }}
            />
          </Form.Item>

          <Form.Item>
            <Space>
              <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
                ค้นหา
              </Button>

              <Button onClick={handleReset}>ทั้งหมด</Button>
            </Space>
          </Form.Item>
        </Form>

        <BudgetCtrlCardTable
          loading={loading}
          treeData={treeData}
          summary={summary}
          expandedRowKeys={expandedRowKeys}
          setExpandedRowKeys={setExpandedRowKeys}
          showTransferCols={showTransferCols}
          setShowTransferCols={setShowTransferCols}
        />
      </Card>
    </div>
  );
}

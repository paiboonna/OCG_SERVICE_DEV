// src/pages/BudgetControlView.jsx
import React, { useMemo, useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Space, Alert, Row, Col, Card, Typography, Select } from "antd";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip as ReTooltip,
  ResponsiveContainer,
} from "recharts";

import useBudgetData from "../hooks/useBudgetData";
import BudgetControls from "../components/BudgetControls";
import BudgetTable from "../components/BudgetTable";
import { toNum, fmt } from "../utils/number";

const { Text, Title } = Typography;

const BUDGET_ACT_BY_YEAR = {
  2567: 0,
  2568: 0,
  2569: 15170997000.0,
};

export default function BudgetControlView() {
  const { year: paramYear, orgId: paramOrgId } = useParams();
  const navigate = useNavigate();

  const [year, setYear] = useState(Number(paramYear) || 2569);
  const [orgId, setOrgId] = useState(paramOrgId || "ALL");

  const [q, setQ] = useState("");
  const [pageSize, setPageSize] = useState(50);
  const [current, setCurrent] = useState(1);

  useEffect(() => {
    if (year && orgId) {
      navigate(`/budgetcontrol/${year}/${orgId}`, { replace: true });
    }
  }, [year, orgId, navigate]);

  const { loading, error, budgetList, summaryRow, orgOptions } = useBudgetData({
    year,
    orgId,
  });

  const budgetActAmount = BUDGET_ACT_BY_YEAR[year] || 0;

  const safeOrgOptions = useMemo(() => {
    const base = orgOptions?.length
      ? orgOptions
      : [{ value: "ALL", label: "ทั้งหมด" }];

    if (orgId && orgId !== "ALL") {
      const exist = base.some((o) => String(o.value) === String(orgId));
      if (!exist) {
        return [
          ...base,
          { value: String(orgId), label: "กำลังโหลดชื่อหน่วยงาน..." },
        ];
      }
    }

    return base;
  }, [orgOptions, orgId]);

  const yearOptions = [
    { value: 2567, label: "2567" },
    { value: 2568, label: "2568" },
    { value: 2569, label: "2569" },
  ];

  const currentOrgLabel = useMemo(() => {
    if (orgId === "ALL") return "ทั้งหมด";
    const found = safeOrgOptions.find((o) => String(o.value) === String(orgId));
    return found ? found.label : "";
  }, [orgId, safeOrgOptions]);

  const totals = useMemo(() => {
    if (!summaryRow) {
      return {
        all: 0,
        pay: 0,
        net: 0,
        req: 0,
        comm: 0,
        expense: 0,
        remain: 0,
      };
    }

    return {
      all: toNum(summaryRow.all_amount),
      pay: toNum(summaryRow.pay_amount),
      net: toNum(summaryRow.net_amount),
      req: toNum(summaryRow.req_amount),
      comm: toNum(summaryRow.comm_amount),
      expense: toNum(summaryRow.expense_amount),
      remain: toNum(summaryRow.remain_amount),
    };
  }, [summaryRow]);

  const isAllOrg = orgId === "ALL";

  const headerBudgetLabel = isAllOrg ? "พรบ." : "จัดสรร";
  const headerBudgetAmount = isAllOrg ? budgetActAmount : totals.all;

  const payPercentBase =
    headerBudgetAmount > 0 ? (totals.pay / headerBudgetAmount) * 100 : 0;

  const pieBase = totals.pay > 0 ? totals.pay : totals.all;

  const pieItems = [
    {
      key: "req",
      name: "ขอใช้",
      value: totals.req,
      color: "#40a9ff",
    },
    {
      key: "comm",
      name: "ผูกพัน",
      value: totals.comm,
      color: "#fa8c16",
    },
    {
      key: "expense",
      name: "เบิกจ่าย",
      value: totals.expense,
      color: "#52c41a",
    },
    {
      key: "remain",
      name: "คงเหลือ",
      value: totals.remain,
      color: "#13c2c2",
    },
  ];

  const percentOfBase = (v) => (pieBase > 0 ? (v / pieBase) * 100 : 0);

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    if (!kw) return budgetList;

    return budgetList.filter(
      (r) =>
        String(r.budget_code ?? "").toLowerCase().includes(kw) ||
        String(r.budget_name ?? "").toLowerCase().includes(kw)
    );
  }, [q, budgetList]);

  return (
    <>
      <style>
        {`
          .budget-donut-grid {
            display: grid;
            grid-template-columns: minmax(280px,40%) minmax(0, 60%);
            gap: 24px;
            align-items: center;
            min-height: 260px;
          }

          .budget-donut-chart {
            width: 100%;
            height: 280px;
            min-width: 0;
          }

          .budget-donut-meta {
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 8px;
          }

          @media (max-width: 992px) {
            .budget-donut-grid {
              grid-template-columns: 1fr;
              gap: 16px;
            }

            .budget-donut-chart {
              height: 260px;
            }
          }

          @media (max-width: 576px) {
            .budget-donut-chart {
              height: 220px;
            }
          }
        `}
      </style>

      <Space direction="vertical" size="large" style={{ display: "flex" }}>
        <Row align="middle" justify="space-between" gutter={[12, 12]}>
          <Col>
            <Space direction="vertical" size={0}>
              <Title level={4} style={{ margin: 0 }}>
                สรุปภาพรวมงบประมาณ
              </Title>
              <Text type="secondary">
                ปีงบประมาณ: {year} | หน่วยงาน: {currentOrgLabel || "-"}
              </Text>
            </Space>
          </Col>

          <Col>
            <Space wrap>
              <Space size={4} align="center">
                <Text type="secondary">ปีงบประมาณ:</Text>
                <Select
                  value={year}
                  style={{ width: 120 }}
                  options={yearOptions}
                  onChange={(value) => {
                    setYear(value);
                    setOrgId("ALL");
                    setCurrent(1);
                  }}
                />
              </Space>

              <Space size={4} align="center">
                <Text type="secondary">หน่วยงาน:</Text>
                <Select
                  value={orgId}
                  style={{ minWidth: 220 }}
                  options={safeOrgOptions}
                  onChange={(value) => {
                    setOrgId(value);
                    setCurrent(1);
                  }}
                  loading={loading}
                  optionFilterProp="label"
                  showSearch
                />
              </Space>
            </Space>
          </Col>
        </Row>

        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <Row gutter={[24, 24]}>
            <Col xs={24} lg={24}>
              <Card
                title="สถานภาพงบประมาณ [ขอใช้ / ผูกพัน / เบิกจ่าย / คงเหลือ]"
                variant="bordered"
                loading={loading}
              >
                <div className="budget-donut-grid">
                  <div className="budget-donut-chart">
                    <div
                      style={{
                        position: "relative",
                        width: "100%",
                        height: "100%",
                      }}
                    >
                      <ResponsiveContainer>
                        <PieChart>
                          <Pie
                            data={pieItems}
                            dataKey="value"
                            nameKey="name"
                            cx="42%"
                            cy="50%"
                            innerRadius="52%"
                            outerRadius="72%"
                            paddingAngle={2}
                            labelLine={false}
                            label={({ value }) =>
                              `${percentOfBase(value).toFixed(1)}%`
                            }
                          >
                            {pieItems.map((item) => (
                              <Cell key={item.key} fill={item.color} />
                            ))}
                          </Pie>

                          <ReTooltip
                            formatter={(v, name) => [
                              fmt(v),
                              `${name} (${percentOfBase(v).toFixed(1)}%)`,
                            ]}
                          />
                        </PieChart>
                      </ResponsiveContainer>

                      <div
                        style={{
                          position: "absolute",
                          top: "50%",
                          left: "42%",
                          transform: "translate(-50%, -50%)",
                          textAlign: "center",
                          pointerEvents: "none",
                          width: "60%",
                        }}
                      >
                        <div style={{ fontSize: 18, fontWeight: 700 }}>
                          {fmt(pieBase)}
                        </div>
                        <div style={{ fontSize: 12, color: "#888" }}>
                          ฐานเปรียบเทียบ (สั่งจ่าย)
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="budget-donut-meta">
                    <Row
                      gutter={[16, 16]}
                      style={{
                        borderBottom: "1px solid #d9d9d9",
                        paddingBottom: 8,
                        marginBottom: 12,
                      }}
                    >
                      <Col xs={24} md={8}>
                        <Text type="secondary">{headerBudgetLabel}</Text>
                        <div style={{ fontSize: 14, fontWeight: 700 }}>
                          {fmt(headerBudgetAmount)}
                        </div>
                      </Col>

                      <Col xs={24} md={8}>
                        <Text type="secondary">สั่งจ่าย</Text>
                        <div style={{ fontSize: 14, fontWeight: 700 }}>
                          {fmt(totals.pay)}
                        </div>
                      </Col>

                      <Col xs={24} md={8}>
                        <Text type="secondary">สัดส่วนสั่งจ่าย</Text>
                        <div style={{ fontSize: 14, fontWeight: 700 }}>
                          {fmt(payPercentBase)} %
                        </div>
                      </Col>
                    </Row>

                    {pieItems.map((item) => (
                      <div
                        key={item.key}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          flexWrap: "wrap",
                        }}
                      >
                        <span
                          style={{
                            width: 12,
                            height: 12,
                            borderRadius: 2,
                            background: item.color,
                            display: "inline-block",
                            flex: "0 0 12px",
                          }}
                        />

                        <Text style={{ wordBreak: "break-word" }}>
                          {item.name} : {fmt(item.value)}
                        </Text>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            </Col>
          </Row>
        </Space>

        <BudgetControls
          q={q}
          setQ={(text) => {
            setQ(text);
            setCurrent(1);
          }}
          pageSize={pageSize}
          setPageSize={setPageSize}
          setCurrent={setCurrent}
        />

        <BudgetTable
          loading={loading}
          data={filtered}
          summaryRow={summaryRow}
          current={current}
          pageSize={pageSize}
          setCurrent={setCurrent}
        />

        {error && (
          <Alert
            type="error"
            message="เกิดข้อผิดพลาด"
            description={error}
            showIcon
          />
        )}
      </Space>
    </>
  );
}
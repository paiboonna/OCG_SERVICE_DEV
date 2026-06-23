import React, { useEffect, useMemo, useState } from "react";
import {
  Card,
  Table,
  Select,
  Input,
  Button,
  Row,
  Col,
  Statistic,
  Space,
  Tag,
  Typography,
  Alert,
  Spin,
} from "antd";
import {
  SearchOutlined,
  ReloadOutlined,
  ApartmentOutlined,
} from "@ant-design/icons";

const { Title, Text } = Typography;

const numberFormat = new Intl.NumberFormat("th-TH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const BUDGET_YEARS = [2569];

function money(value) {
  return numberFormat.format(Number(value || 0));
}

function safeText(value) {
  return String(value || "").toLowerCase().trim();
}

function makeOption(label, value) {
  return {
    label: `${value} : ${label || "-"}`,
    value,
  };
}

function buildTree(plans = []) {
  return plans.map((plan) => ({
    key: `plan-${plan.plan_code}`,
    level: "PLAN",
    typeName: "แผนงาน",
    code: plan.plan_code,
    name: plan.plan_name,
    amount: plan.amount,
    plan_code: plan.plan_code,
    product_code: null,
    main_activity_code: null,
    children: (plan.products || []).map((product) => ({
      key: `product-${plan.plan_code}-${product.product_code}`,
      level: "PRODUCT",
      typeName: "ผลผลิต/โครงการ",
      code: product.product_code,
      name: product.product_name,
      amount: product.amount,
      plan_code: plan.plan_code,
      product_code: product.product_code,
      main_activity_code: null,
      children: (product.main_activities || []).map((activity) => ({
        key: `activity-${plan.plan_code}-${product.product_code}-${activity.main_activity_code}`,
        level: "ACTIVITY",
        typeName: "กิจกรรมหลัก",
        code: activity.main_activity_code,
        name: activity.main_activity_name,
        amount: activity.amount,
        plan_code: plan.plan_code,
        product_code: product.product_code,
        main_activity_code: activity.main_activity_code,
        children: (activity.budget_items || []).map((item) => ({
          key: `item-${plan.plan_code}-${product.product_code}-${activity.main_activity_code}-${item.seq}-${item.budget_code}`,
          level: "ITEM",
          typeName: "รายการ",
          seq: item.seq,
          code: item.budget_code,
          name: item.budget_item_name,
          amount: item.amount,
          plan_code: plan.plan_code,
          product_code: product.product_code,
          main_activity_code: activity.main_activity_code,
          budget_code: item.budget_code,
        })),
      })),
    })),
  }));
}

function filterTree(nodes = [], filters) {
  const { planCode, productCode, mainActivityCode, keyword } = filters;
  const q = safeText(keyword);

  return nodes
    .map((node) => {
      const children = filterTree(node.children || [], filters);

      const isPlanMatch = !planCode || node.plan_code === planCode;

      const isProductMatch =
        !productCode ||
        node.product_code === productCode ||
        node.level === "PLAN";

      const isActivityMatch =
        !mainActivityCode ||
        node.main_activity_code === mainActivityCode ||
        node.level === "PLAN" ||
        node.level === "PRODUCT";

      const text = safeText(
        [
          node.typeName,
          node.code,
          node.name,
          node.budget_code,
          node.seq,
        ].join(" ")
      );

      const isKeywordMatch = !q || text.includes(q);
      const hasChildren = children.length > 0;

      if (
        (isPlanMatch && isProductMatch && isActivityMatch && isKeywordMatch) ||
        hasChildren
      ) {
        return {
          ...node,
          children: hasChildren ? children : undefined,
        };
      }

      return null;
    })
    .filter(Boolean);
}

function sumItems(nodes = []) {
  let total = 0;

  const walk = (items) => {
    items.forEach((item) => {
      if (item.level === "ITEM") {
        total += Number(item.amount || 0);
      }

      if (item.children?.length) {
        walk(item.children);
      }
    });
  };

  walk(nodes);
  return total;
}

function countLevel(nodes = [], level) {
  let count = 0;

  const walk = (items) => {
    items.forEach((item) => {
      if (item.level === level) {
        count += 1;
      }

      if (item.children?.length) {
        walk(item.children);
      }
    });
  };

  walk(nodes);
  return count;
}

function getAllKeys(nodes = []) {
  const keys = [];

  const walk = (items) => {
    items.forEach((item) => {
      keys.push(item.key);

      if (item.children?.length) {
        walk(item.children);
      }
    });
  };

  walk(nodes);
  return keys;
}

function getLevelTag(level) {
  const map = {
    PLAN: { color: "blue", text: "แผนงาน" },
    PRODUCT: { color: "green", text: "ผลผลิต" },
    ACTIVITY: { color: "gold", text: "กิจกรรมหลัก" },
    ITEM: { color: "purple", text: "รายการ" },
  };

  const item = map[level] || { color: "default", text: level };
  return <Tag color={item.color}>{item.text}</Tag>;
}

export default function BudgetGfmisPage() {
  const [budgetYear, setBudgetYear] = useState(2569);
  const [rawData, setRawData] = useState(null);

  const [planCode, setPlanCode] = useState(null);
  const [productCode, setProductCode] = useState(null);
  const [mainActivityCode, setMainActivityCode] = useState(null);
  const [keyword, setKeyword] = useState("");

  const [expandedRowKeys, setExpandedRowKeys] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState("");

  const loadData = async (year) => {
    try {
      setLoading(true);
      setErrorText("");

      const dataUrl = `${import.meta.env.BASE_URL}data/budget_gfmis_${year}.json`;
      const res = await fetch(dataUrl, {
        cache: "no-store",
      });

      if (!res.ok) {
        throw new Error(`ไม่พบไฟล์ ${dataUrl}`);
      }

      const json = await res.json();
      setRawData(json);
    } catch (err) {
      setRawData(null);
      setErrorText(err?.message || "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(budgetYear);
  }, [budgetYear]);

  const treeData = useMemo(() => {
    return buildTree(rawData?.plans || []);
  }, [rawData]);

  const filteredTree = useMemo(() => {
    return filterTree(treeData, {
      planCode,
      productCode,
      mainActivityCode,
      keyword,
    });
  }, [treeData, planCode, productCode, mainActivityCode, keyword]);

  const planOptions = useMemo(() => {
    return (rawData?.plans || []).map((plan) =>
      makeOption(plan.plan_name, plan.plan_code)
    );
  }, [rawData]);

  const productOptions = useMemo(() => {
    const options = [];

    (rawData?.plans || [])
      .filter((plan) => !planCode || plan.plan_code === planCode)
      .forEach((plan) => {
        (plan.products || []).forEach((product) => {
          options.push(makeOption(product.product_name, product.product_code));
        });
      });

    return options;
  }, [rawData, planCode]);

  const mainActivityOptions = useMemo(() => {
    const map = new Map();

    (rawData?.plans || [])
      .filter((plan) => !planCode || plan.plan_code === planCode)
      .forEach((plan) => {
        (plan.products || [])
          .filter(
            (product) => !productCode || product.product_code === productCode
          )
          .forEach((product) => {
            (product.main_activities || []).forEach((activity) => {
              if (!map.has(activity.main_activity_code)) {
                map.set(
                  activity.main_activity_code,
                  makeOption(
                    activity.main_activity_name,
                    activity.main_activity_code
                  )
                );
              }
            });
          });
      });

    return Array.from(map.values());
  }, [rawData, planCode, productCode]);

  const filteredAmount = useMemo(() => {
    return sumItems(filteredTree);
  }, [filteredTree]);

  const allExpandedKeys = useMemo(() => {
    return getAllKeys(filteredTree);
  }, [filteredTree]);

  const allTreeKeys = useMemo(() => {
    return getAllKeys(treeData);
  }, [treeData]);

  const resetFilters = () => {
    setPlanCode(null);
    setProductCode(null);
    setMainActivityCode(null);
    setKeyword("");
    setExpandedRowKeys([]);
  };

  const showAllData = () => {
    setPlanCode(null);
    setProductCode(null);
    setMainActivityCode(null);
    setKeyword("");

    setTimeout(() => {
      setExpandedRowKeys(allTreeKeys);
    }, 0);
  };

  const columns = [
    {
      title: "โครงสร้างงบประมาณ GFMIS",
      dataIndex: "name",
      key: "name",
      width: 620,
      render: (_, record) => (
        <Space direction="vertical" size={2}>
          <Space wrap>
            {getLevelTag(record.level)}
            <Text strong={record.level !== "ITEM"}>{record.name}</Text>
          </Space>
        </Space>
      ),
    },
    {
      title: "รหัส",
      dataIndex: "code",
      key: "code",
      width: 240,
      render: (value) => (
        <Text code style={{ fontSize: 12 }}>
          {value || "-"}
        </Text>
      ),
    },
    {
      title: "จำนวนเงิน",
      dataIndex: "amount",
      key: "amount",
      width: 190,
      align: "right",
      render: (value) => <Text strong>{money(value)}</Text>,
    },
  ];

  return (
    <div style={{ padding: 16 }}>
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <Card
          style={{
            borderRadius: 16,
            background:
              "linear-gradient(135deg, #f6fbff 0%, #eef7ff 45%, #ffffff 100%)",
          }}
        >
          <Row gutter={[16, 16]} align="middle">
            <Col xs={24} md={16}>
              <Space direction="vertical" size={4}>
                <Title level={3} style={{ margin: 0 }}>
                  <ApartmentOutlined /> โครงสร้างงบประมาณ GFMIS
                </Title>

                {/*<Text type="secondary">
                  แสดงข้อมูลแบบ Tree View จากไฟล์{" "}
                  <Text code>/data/budget_gfmis_{budgetYear}.json</Text>
                </Text>*/}
              </Space>
            </Col>

            <Col xs={24} md={8}>
              <Select
                style={{ width: "100%" }}
                value={budgetYear}
                options={BUDGET_YEARS.map((year) => ({
                  label: `ปีงบประมาณ ${year}`,
                  value: year,
                }))}
                onChange={(value) => {
                  setBudgetYear(value);
                  resetFilters();
                }}
              />
            </Col>
          </Row>
        </Card>

        {errorText && (
          <Alert
            type="error"
            showIcon
            message="โหลดข้อมูลไม่สำเร็จ"
            description={errorText}
          />
        )}

        <Spin spinning={loading}>
         <Row gutter={[16, 16]}>
            <Col xs={12} md={6}>
              <Card
                style={{
                  borderRadius: 16,
                  border: "1px solid #91caff",
                  background: "linear-gradient(135deg, #e6f4ff 0%, #ffffff 100%)",
                  boxShadow: "0 6px 18px rgba(22, 119, 255, 0.12)",
                }}
              >
                <Statistic
                  title={
                    <span style={{ color: "#0958d9", fontWeight: 600 }}>
                      วงเงินรวม
                    </span>
                  }
                  value={Number(rawData?.summary?.total_amount || 0)}
                  precision={2}
                  formatter={(value) => money(value)}
                  suffix="บาท"
                  valueStyle={{
                    color: "#0958d9",
                    fontWeight: 700,
                    fontSize: 20,
                  }}
                />
              </Card>
            </Col>

            <Col xs={12} md={6}>
              <Card
                style={{
                  borderRadius: 16,
                  border: "1px solid #b7eb8f",
                  background: "linear-gradient(135deg, #f6ffed 0%, #ffffff 100%)",
                  boxShadow: "0 6px 18px rgba(82, 196, 26, 0.12)",
                }}
              >
                <Statistic
                  title={
                    <span style={{ color: "#389e0d", fontWeight: 600 }}>
                      วงเงินตามที่เลือก
                    </span>
                  }
                  value={filteredAmount}
                  precision={2}
                  formatter={(value) => money(value)}
                  suffix="บาท"
                  valueStyle={{
                    color: "#389e0d",
                    fontWeight: 700,
                    fontSize: 20,
                  }}
                />
              </Card>
            </Col>
          </Row>

          <Card title="ตัวกรองข้อมูล" style={{ borderRadius: 16, marginTop: 16 }}>
            <Row gutter={[12, 12]}>
              <Col xs={24} md={6}>
                <Select
                  allowClear
                  showSearch
                  style={{ width: "100%" }}
                  placeholder="เลือกแผนงาน"
                  value={planCode}
                  options={planOptions}
                  optionFilterProp="label"
                  onChange={(value) => {
                    setPlanCode(value || null);
                    setProductCode(null);
                    setMainActivityCode(null);
                    setExpandedRowKeys([]);
                  }}
                />
              </Col>

              <Col xs={24} md={6}>
                <Select
                  allowClear
                  showSearch
                  style={{ width: "100%" }}
                  placeholder="เลือกผลผลิต/โครงการ"
                  value={productCode}
                  options={productOptions}
                  optionFilterProp="label"
                  onChange={(value) => {
                    setProductCode(value || null);
                    setMainActivityCode(null);
                    setExpandedRowKeys([]);
                  }}
                />
              </Col>

              <Col xs={24} md={6}>
                <Select
                  allowClear
                  showSearch
                  style={{ width: "100%" }}
                  placeholder="เลือกกิจกรรมหลัก"
                  value={mainActivityCode}
                  options={mainActivityOptions}
                  optionFilterProp="label"
                  onChange={(value) => {
                    setMainActivityCode(value || null);
                    setExpandedRowKeys([]);
                  }}
                />
              </Col>

              <Col xs={24} md={6}>
                <Input
                  allowClear
                  prefix={<SearchOutlined />}
                  placeholder="ค้นหารหัส / ชื่อรายการ"
                  value={keyword}
                  onChange={(e) => {
                    setKeyword(e.target.value);
                    setExpandedRowKeys([]);
                  }}
                />
              </Col>

              <Col xs={24}>
                <Space wrap>
                  <Button type="primary" onClick={showAllData}>
                    แสดงทั้งหมด
                  </Button>

                  <Button onClick={() => setExpandedRowKeys(allExpandedKeys)}>
                    ขยายทั้งหมด
                  </Button>

                  <Button onClick={() => setExpandedRowKeys([])}>
                    ย่อทั้งหมด
                  </Button>

                  <Button icon={<ReloadOutlined />} onClick={resetFilters}>
                    ล้างตัวกรอง
                  </Button>

                  <Button onClick={() => loadData(budgetYear)}>
                    โหลดข้อมูลใหม่
                  </Button>
                </Space>
              </Col>
            </Row>
          </Card>

          <Card
            title={`รายการโครงสร้างงบประมาณ ปี ${budgetYear}`}
            style={{ borderRadius: 16, marginTop: 16 }}
          >
            <Table
              rowKey="key"
              columns={columns}
              dataSource={filteredTree}
              bordered
              size="middle"
              pagination={{
                defaultPageSize: 50,
                showSizeChanger: true,
                pageSizeOptions: [20, 50, 100, 200],
                showTotal: (total) => `ทั้งหมด ${total} รายการ`,
              }}
              expandable={{
                expandedRowKeys,
                onExpandedRowsChange: (keys) => setExpandedRowKeys(keys),
              }}
              scroll={{ x: 1050 }}
            />
          </Card>
        </Spin>
      </Space>
    </div>
  );
}

import React, { useEffect, useMemo, useState } from "react";
import { Alert, Button, Card, Input, Select, Space, Table, Typography, message } from "antd";
import { ReloadOutlined } from "@ant-design/icons";

const { Title, Text } = Typography;

const publicDataUrl = (path) => `${import.meta.env.BASE_URL}${path.replace(/^\/+/, "")}`;

const DATA_URL = publicDataUrl("data/org_unit_tree.json");

const toText = (value) => String(value ?? "").trim();

const toDisplayText = (value) => {
  const text = toText(value);
  return text && text !== "0" ? text : "";
};

function flattenUnitTree(nodes = [], rows = [], path = {}) {
  nodes.forEach((node) => {
    const { children, ...nodeWithoutChildren } = node;
    const currentPath = {
      ...path,
      [`level_${node.level}`]: node.name,
    };

    rows.push({
      ...nodeWithoutChildren,
      path: currentPath,
      __rowKey: node.id || `${node.level}-${node.parent_code || "root"}-${node.code}`,
      __level: Number(node.level) || 0,
      __displayName: node.name,
      __searchText: [
        node.code,
        node.name,
        node.level,
        node.level_name,
        node.parent_code,
        node.rtarf_code,
        node.source_row,
        ...Object.values(currentPath),
      ]
        .map(toText)
        .join(" ")
        .toLowerCase(),
    });

    flattenUnitTree(children || [], rows, currentPath);
  });

  return rows;
}

function countUnits(nodes = []) {
  return nodes.reduce((total, node) => total + 1 + countUnits(node.children || []), 0);
}

export default function OrgUnitPage() {
  const [tree, setTree] = useState([]);
  const [metadata, setMetadata] = useState({});
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [subParentFilter, setSubParentFilter] = useState("all");
  const [operatingUnitFilter, setOperatingUnitFilter] = useState("all");
  const [pageSize, setPageSize] = useState(50);

  const loadOrgUnitTree = async () => {
    try {
      setLoading(true);
      const res = await fetch(DATA_URL);
      const result = await res.json();

      if (!res.ok) {
        throw new Error("โหลดข้อมูลหน่วยงานไม่สำเร็จ");
      }

      setTree(Array.isArray(result.tree) ? result.tree : []);
      setMetadata(result.metadata || {});
    } catch (err) {
      message.error(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลหน่วยงาน");
      setTree([]);
      setMetadata({});
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrgUnitTree();
  }, []);

  const tableRows = useMemo(() => flattenUnitTree(tree), [tree]);

  const subParentOptions = useMemo(() => {
    const rows = tableRows.filter((row) => row.__level === 2);

    return [
      { value: "all", label: "ทุกหน่วยงาน" },
      ...rows.map((row) => ({
        value: row.id,
        label: [toDisplayText(row.code), row.name].filter(Boolean).join(" - "),
        row,
      })),
    ];
  }, [tableRows]);

  const operatingUnitOptions = useMemo(() => {
    const selectedSubParent = tableRows.find((row) => row.id === subParentFilter);
    const rows = tableRows.filter((row) => {
      if (row.__level !== 3) return false;
      if (subParentFilter === "all") return true;

      return row.parent_id === selectedSubParent?.id || row.path?.level_2 === selectedSubParent?.name;
    });

    return [
      { value: "all", label: "ทุกหน่วยปฏิบัติ" },
      ...rows.map((row) => ({
        value: row.id,
        label: [toDisplayText(row.code), row.name].filter(Boolean).join(" - "),
        row,
      })),
    ];
  }, [subParentFilter, tableRows]);

  useEffect(() => {
    if (subParentFilter === "all") return;
    if (!subParentOptions.some((option) => option.value === subParentFilter)) {
      setSubParentFilter("all");
    }
  }, [subParentFilter, subParentOptions]);

  useEffect(() => {
    if (operatingUnitFilter === "all") return;
    if (!operatingUnitOptions.some((option) => option.value === operatingUnitFilter)) {
      setOperatingUnitFilter("all");
    }
  }, [operatingUnitFilter, operatingUnitOptions]);

  const filteredRows = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();
    const selectedSubParent = tableRows.find((row) => row.id === subParentFilter);
    const selectedOperatingUnit = tableRows.find((row) => row.id === operatingUnitFilter);

    return tableRows.filter((row) => {
      const keywordMatched = !keyword || row.__searchText.includes(keyword);
      const subParentMatched =
        subParentFilter === "all" || row.id === subParentFilter || row.path?.level_2 === selectedSubParent?.name;
      const operatingUnitMatched =
        operatingUnitFilter === "all" ||
        row.id === operatingUnitFilter ||
        row.path?.level_3 === selectedOperatingUnit?.name;

      return keywordMatched && subParentMatched && operatingUnitMatched;
    });
  }, [operatingUnitFilter, searchText, subParentFilter, tableRows]);

  const columns = useMemo(
    () => [
      {
        title: "หน่วยงาน นทพ.",
        dataIndex: "__displayName",
        key: "__displayName",
        width: 280,
        fixed: "left",
        render: (value, record) => (
          <span
            style={{
              display: "block",
              paddingLeft: Math.max(record.__level - 1, 0) * 18,
              fontWeight: record.__level === 3 ? 400 : 600,
              whiteSpace: "normal",
              wordBreak: "break-word",
            }}
          >
            {record.__level > 1 ? `- ${value}` : value}
          </span>
        ),
      },
      {
        title: "รหัสหน่วย",
        dataIndex: "code",
        key: "code",
        width: 110,
        align: "center",
        render: (value) => toDisplayText(value) || "-",
      },
      {
        title: "รหัส บก.ทท.",
        dataIndex: "rtarf_code",
        key: "rtarf_code",
        width: 120,
        align: "center",
        render: (value) => toDisplayText(value) || "",
      },
    ],
    []
  );

  const totalUnits = useMemo(() => countUnits(tree), [tree]);

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            <Space direction="vertical" size={2}>
              <Title level={4} style={{ margin: 0 }}>
                ข้อมูลหน่วยงาน นทพ.
              </Title>
              <Text type="secondary">
                แสดงข้อมูล {totalUnits.toLocaleString("th-TH")} หน่วยงาน จาก {metadata.source_file || "org_unit_tree.json"}
              </Text>
            </Space>

            <Space wrap>
              <Select
                showSearch
                value={subParentFilter}
                onChange={(value) => {
                  setSubParentFilter(value);
                  setOperatingUnitFilter("all");
                }}
                style={{ width: 260 }}
                optionFilterProp="label"
                options={subParentOptions}
              />
              <Select
                showSearch
                value={operatingUnitFilter}
                onChange={setOperatingUnitFilter}
                style={{ width: 260 }}
                optionFilterProp="label"
                options={operatingUnitOptions}
              />
              <Input.Search
                allowClear
                placeholder="ค้นหารหัส ชื่อหน่วย หรือรหัส นทพ."
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                style={{ width: 280 }}
              />
              <Button icon={<ReloadOutlined />} onClick={loadOrgUnitTree} loading={loading}>
                รีเฟรช
              </Button>
            </Space>
          </div>

          {!loading && totalUnits === 0 && (
            <Alert type="info" showIcon message="ยังไม่มีข้อมูลหน่วยงานสำหรับแสดงผล" />
          )}

          <Table
            size="small"
            columns={columns}
            dataSource={filteredRows}
            rowKey={(record) => record.__rowKey}
            loading={loading}
            sticky
            tableLayout="fixed"
            scroll={{ x: 510 }}
            pagination={{
              position: ["bottomLeft"],
              pageSize,
              showSizeChanger: true,
              pageSizeOptions: [25, 50, 100, 200],
              onShowSizeChange: (_current, size) => setPageSize(size),
              onChange: (_page, size) => setPageSize(size),
              showTotal: (total) => `ทั้งหมด ${total.toLocaleString("th-TH")} แถว`,
            }}
          />
        </Space>
      </Card>
    </div>
  );
}

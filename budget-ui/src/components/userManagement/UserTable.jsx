// src/components/userManagement/UserTable.jsx
import React, { useMemo } from "react";
import { Table, Tag, Space, Button, Input, Tooltip } from "antd";
import { EditOutlined, StopOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";

export default function UserTable({
  rows,
  loading,
  search,
  onSearchChange,
  onEdit,
  onCancelUser,
  onReactivateUser,
}) {
  const filtered = useMemo(() => {
    const q = (search || "").trim().toLowerCase();
    if (!q) return rows;

    return rows.filter((r) => {
      const s = [
        r.personId,
        r.username,
        r.fullName,
        r.authType,
        r.role,
        r.unitGroupCode,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return s.includes(q);
    });
  }, [rows, search]);

  const columns = [
    {
      title: "personId",
      dataIndex: "personId",
      key: "personId",
      width: 140,
    },
    {
      title: "username",
      dataIndex: "username",
      key: "username",
      width: 160,
      render: (v) => v || <span style={{ color: "#999" }}>-</span>,
    },
    {
      title: "ชื่อผู้ใช้งาน",
      dataIndex: "fullName",
      key: "fullName",
      width: 180,
      render: (v) => v || <span style={{ color: "#999" }}>-</span>,
    },
    {
      title: "Role",
      dataIndex: "role",
      key: "role",
      width: 120,
      render: (v) => <Tag>{v}</Tag>,
    },
    {
      title: "Auth",
      dataIndex: "authType",
      key: "authType",
      width: 120,
      render: (v) =>
        String(v || "EXTERNAL").toUpperCase() === "LOCAL" ? (
          <Tag color="blue">Local</Tag>
        ) : (
          <Tag color="purple">ภายนอก</Tag>
        ),
    },
    {
      title: "unitGroupCode",
      dataIndex: "unitGroupCode",
      key: "unitGroupCode",
      width: 140,
      render: (v) => v || <span style={{ color: "#999" }}>-</span>,
    },
    {
      title: "สถานะ",
      dataIndex: "active",
      key: "active",
      width: 110,
      render: (v) =>
        v ? <Tag color="green">Active</Tag> : <Tag color="default">Inactive</Tag>,
    },
    {
      title: "จัดการ",
      key: "actions",
      width: 200,
      render: (_, row) => (
        <Space>
          <Tooltip title="แก้ไข">
            <Button
              icon={<EditOutlined />}
              onClick={() => onEdit(row)}
            />
          </Tooltip>

          {row.active ? (
            <Tooltip title="ยกเลิก/ปิดใช้งาน">
              <Button
                danger
                icon={<StopOutlined />}
                onClick={() => onCancelUser(row)}
              />
            </Tooltip>
          ) : (
            <Tooltip title="เปิดใช้งานกลับ">
              <Button
                icon={<ReloadOutlined />}
                onClick={() => onReactivateUser(row)}
              />
            </Tooltip>
          )}
        </Space>
      ),
    },
  ];

  return (
    <>
      <div style={{ display: "flex", gap: 12, marginBottom: 12 }}>
        <Input
          prefix={<SearchOutlined />}
          placeholder="ค้นหา: personId / username / ชื่อผู้ใช้งาน / role / unitGroupCode"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          allowClear
        />
      </div>

      <Table
        rowKey={(r) => r.personId || r.username}
        columns={columns}
        dataSource={filtered}
        loading={loading}
        pagination={{ pageSize: 10, showSizeChanger: true }}
        size="middle"
      />
    </>
  );
}

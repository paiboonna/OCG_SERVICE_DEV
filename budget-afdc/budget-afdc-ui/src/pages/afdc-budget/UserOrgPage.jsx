import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from "@ant-design/icons";

const { Title, Text } = Typography;

const roleColors = {
  ADMIN: "red",
  EDITOR: "blue",
  VIEWER: "green",
};

function getAuthUser() {
  try {
    return JSON.parse(localStorage.getItem("auth_user") || "null") || {};
  } catch {
    return {};
  }
}

function getToken() {
  return localStorage.getItem("auth_token") || "";
}

function authHeaders(extra = {}) {
  const token = getToken();
  return {
    Accept: "application/json",
    ...(token ? { Authorization: token } : {}),
    ...extra,
  };
}

async function readJson(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { raw: text };
  }
}

async function requestJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: authHeaders(options.headers || {}),
  });
  const data = await readJson(res);

  if (!res.ok) {
    throw new Error(data?.error || data?.message || data?.detail || "ทำรายการไม่สำเร็จ");
  }

  return data;
}

function flattenOrgUnits(nodes = [], rows = [], parentPath = []) {
  nodes.forEach((node) => {
    const row = {
      id: node.id,
      code: String(node.code || ""),
      name: node.name || "",
      level: Number(node.level) || 0,
      parentCode: String(node.parent_code || ""),
      label: [node.code, node.name].filter(Boolean).join(" - "),
      path: parentPath,
    };

    rows.push(row);
    flattenOrgUnits(node.children || [], rows, [...parentPath, row]);
  });

  return rows;
}

function getSelectedUnit(values, orgRows) {
  const code = values.childUnitCode || values.subUnitCode || values.mainUnitCode || "";
  const unit = orgRows.find((row) => row.code === code);

  return {
    orgUnitCode: unit?.code || "",
    orgUnitName: unit?.name || "",
    orgUnitLevel: unit?.level || null,
    unitGroupCode: unit?.code || "",
  };
}

function resolveUnitFormValues(user, orgRows) {
  const code = String(user?.orgUnitCode || user?.unitGroupCode || "");
  const unit = orgRows.find((row) => row.code === code);

  if (!unit) return {};

  if (unit.level === 1) return { mainUnitCode: unit.code };
  if (unit.level === 2) return { mainUnitCode: unit.parentCode || "00", subUnitCode: unit.code };
  if (unit.level === 3) {
    const sub = orgRows.find((row) => row.code === unit.parentCode);
    return {
      mainUnitCode: sub?.parentCode || "00",
      subUnitCode: unit.parentCode,
      childUnitCode: unit.code,
    };
  }

  return {};
}

function userCanManage(authUser) {
  const role = authUser?.authz?.role || authUser?.role;
  return Boolean(authUser?.authz?.permissions?.canManageUsers || role === "ADMIN" || role === "EDITOR");
}

export default function UserOrgPage() {
  const [form] = Form.useForm();
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState({});
  const [orgRows, setOrgRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [selectedMain, setSelectedMain] = useState();
  const [selectedSub, setSelectedSub] = useState();

  const authUser = useMemo(() => getAuthUser(), []);
  const canManage = userCanManage(authUser);
  const authProviderValue = Form.useWatch("authProvider", form);

  const roleOptions = useMemo(
    () =>
      Object.entries(roles).map(([value, meta]) => ({
        value,
        label: meta?.name ? `${value} - ${meta.name}` : value,
      })),
    [roles]
  );

  const mainUnitOptions = useMemo(
    () => orgRows.filter((row) => row.level === 1).map((row) => ({ value: row.code, label: row.label })),
    [orgRows]
  );

  const subUnitOptions = useMemo(
    () =>
      orgRows
        .filter((row) => row.level === 2 && (!selectedMain || row.parentCode === selectedMain))
        .map((row) => ({ value: row.code, label: row.label })),
    [orgRows, selectedMain]
  );

  const childUnitOptions = useMemo(
    () =>
      orgRows
        .filter((row) => row.level === 3 && (!selectedSub || row.parentCode === selectedSub))
        .map((row) => ({ value: row.code, label: row.label })),
    [orgRows, selectedSub]
  );

  const filteredUsers = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();
    if (!keyword) return users;

    return users.filter((user) =>
      [
        user.personId,
        user.username,
        user.displayName,
        user.fullName,
        user.role,
        user.unitGroupCode,
        user.orgUnitCode,
        user.orgUnitName,
      ].some((value) => String(value || "").toLowerCase().includes(keyword))
    );
  }, [searchText, users]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [rolesResult, usersResult, orgResult] = await Promise.all([
        requestJson("/api/authz/roles"),
        requestJson("/api/authz/users"),
        requestJson("/api/org-unit-tree"),
      ]);

      setRoles(rolesResult.roles || {});
      setUsers(Array.isArray(usersResult.items) ? usersResult.items : []);
      setOrgRows(flattenOrgUnits(Array.isArray(orgResult.tree) ? orgResult.tree : []));
    } catch (err) {
      message.error(err.message || "โหลดข้อมูลสิทธิไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreateModal = () => {
    setEditingUser(null);
    setSelectedMain(undefined);
    setSelectedSub(undefined);
    form.resetFields();
    form.setFieldsValue({ authProvider: "RTARF", role: "VIEWER", active: true });
    setModalOpen(true);
  };

  const openEditModal = (user) => {
    const unitValues = resolveUnitFormValues(user, orgRows);

    setEditingUser(user);
    setSelectedMain(unitValues.mainUnitCode);
    setSelectedSub(unitValues.subUnitCode);
    form.setFieldsValue({
      personId: user.personId,
      username: user.username,
      displayName: user.displayName || user.fullName || "",
      authProvider: user.authProvider || "RTARF",
      role: user.role,
      active: user.active,
      ...unitValues,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      const unit = getSelectedUnit(values, orgRows);
      const payload = {
        personId: values.personId,
        username: values.username,
        displayName: values.displayName,
        authProvider: values.authProvider,
        ...(values.authProvider === "LOCAL" && values.password ? { password: values.password } : {}),
        role: values.role,
        active: values.active,
        ...unit,
      };

      setSaving(true);

      if (editingUser) {
        await requestJson(`/api/authz/users/${encodeURIComponent(editingUser.personId)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        message.success("แก้ไขสิทธิเรียบร้อย");
      } else {
        await requestJson("/api/authz/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        message.success("เพิ่มผู้ใช้เรียบร้อย");
      }

      setModalOpen(false);
      await loadData();
    } catch (err) {
      if (err?.errorFields) return;
      message.error(err.message || "บันทึกข้อมูลไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (user) => {
    try {
      await requestJson(`/api/authz/users/${encodeURIComponent(user.personId)}`, { method: "DELETE" });
      message.success("ลบผู้ใช้เรียบร้อย");
      await loadData();
    } catch (err) {
      message.error(err.message || "ลบผู้ใช้ไม่สำเร็จ");
    }
  };

  const handleToggleActive = async (user) => {
    try {
      const action = user.active ? "cancel" : "activate";
      await requestJson(`/api/authz/users/${encodeURIComponent(user.personId)}/${action}`, { method: "PATCH" });
      await loadData();
    } catch (err) {
      message.error(err.message || "เปลี่ยนสถานะไม่สำเร็จ");
    }
  };

  const columns = [
    {
      title: "Person ID",
      dataIndex: "personId",
      key: "personId",
      width: 150,
      fixed: "left",
    },
    {
      title: "Username",
      dataIndex: "username",
      key: "username",
      width: 180,
    },
    {
      title: "ชื่อผู้ใช้งาน",
      dataIndex: "displayName",
      key: "displayName",
      width: 220,
      render: (value, record) => value || record.fullName || "-",
    },
    {
      title: "Auth",
      dataIndex: "authProvider",
      key: "authProvider",
      width: 110,
      render: (value) => <Tag color={value === "LOCAL" ? "purple" : "cyan"}>{value || "RTARF"}</Tag>,
    },
    {
      title: "สิทธิ",
      dataIndex: "role",
      key: "role",
      width: 190,
      render: (role) => <Tag color={roleColors[role] || "default"}>{roles[role]?.name || role}</Tag>,
    },
    {
      title: "หน่วยงานที่รับผิดชอบ",
      key: "org",
      render: (_, record) => (
        <Space direction="vertical" size={0}>
          <Text>{record.orgUnitName || record.orgUnitCode || record.unitGroupCode || "-"}</Text>
          <Text type="secondary">{record.orgUnitCode || record.unitGroupCode || ""}</Text>
        </Space>
      ),
    },
    {
      title: "สถานะ",
      dataIndex: "active",
      key: "active",
      width: 110,
      align: "center",
      render: (active, record) => (
        <Switch
          checked={active}
          disabled={!canManage}
          checkedChildren="ใช้งาน"
          unCheckedChildren="ปิด"
          onChange={() => handleToggleActive(record)}
        />
      ),
    },
    {
      title: "จัดการ",
      key: "actions",
      width: 150,
      align: "center",
      render: (_, record) => (
        <Space>
          <Button icon={<EditOutlined />} disabled={!canManage} onClick={() => openEditModal(record)} />
          <Popconfirm
            title="ลบผู้ใช้นี้?"
            okText="ลบ"
            cancelText="ยกเลิก"
            disabled={!canManage}
            onConfirm={() => handleDelete(record)}
          >
            <Button danger icon={<DeleteOutlined />} disabled={!canManage} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: 24 }}>
      <Card>
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            <Space direction="vertical" size={2}>
              <Title level={4} style={{ margin: 0 }}>
                กำหนดสิทธิการเข้าถึงข้อมูล
              </Title>
              <Text type="secondary">จัดเก็บสิทธิผู้ใช้ใน data/user_roles.json</Text>
            </Space>

            <Space wrap>
              <Input.Search
                allowClear
                placeholder="ค้นหา username, person id, สิทธิ หรือหน่วยงาน"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                style={{ width: 330 }}
              />
              <Button icon={<ReloadOutlined />} onClick={loadData} loading={loading}>
                Refresh
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal} disabled={!canManage}>
                เพิ่มผู้ใช้
              </Button>
            </Space>
          </div>

          {!canManage && (
            <Alert
              type="info"
              showIcon
              message="บัญชีนี้เป็นสิทธิดูได้อย่างเดียว จึงไม่สามารถเพิ่ม ลบ หรือแก้ไขผู้ใช้ได้"
            />
          )}

          <Table
            bordered
            size="small"
            columns={columns}
            dataSource={filteredUsers}
            rowKey={(record) => record.personId || record.username}
            loading={loading}
            scroll={{ x: 1270 }}
            pagination={{
              pageSize: 20,
              showSizeChanger: true,
              showTotal: (total) => `ทั้งหมด ${total.toLocaleString()} รายการ`,
            }}
          />
        </Space>
      </Card>

      <Modal
        open={modalOpen}
        title={editingUser ? "แก้ไขสิทธิผู้ใช้" : "เพิ่มผู้ใช้"}
        onCancel={() => setModalOpen(false)}
        onOk={handleSave}
        confirmLoading={saving}
        okText="บันทึก"
        cancelText="ยกเลิก"
        width={760}
        destroyOnHidden
      >
          <Form form={form} layout="vertical" requiredMark={false}>
          <Form.Item
            label="ชนิดบัญชี"
            name="authProvider"
            rules={[{ required: true, message: "กรุณาเลือกชนิดบัญชี" }]}
          >
            <Select
              options={[
                { value: "RTARF", label: "Auth ระบบ RTAF" },
                { value: "LOCAL", label: "Auth บนระบบตนเอง" },
              ]}
            />
          </Form.Item>

          <Space style={{ width: "100%" }} size="middle" align="start">
            <Form.Item
              label="Person ID"
              name="personId"
              rules={[{ required: true, message: "กรุณากรอก Person ID" }]}
              style={{ width: 220 }}
            >
              <Input disabled={Boolean(editingUser)} />
            </Form.Item>

            <Form.Item
              label="Username"
              name="username"
              rules={[{ required: true, message: "กรุณากรอก username" }]}
              style={{ width: 240 }}
            >
              <Input />
            </Form.Item>

            <Form.Item
              label="เปิดใช้งาน"
              name="active"
              valuePropName="checked"
              style={{ width: 120 }}
            >
              <Switch checkedChildren="ใช้งาน" unCheckedChildren="ปิด" />
            </Form.Item>
          </Space>

          <Form.Item
            label="ชื่อผู้ใช้งาน"
            name="displayName"
            rules={[{ required: true, message: "กรุณากรอกชื่อผู้ใช้งาน" }]}
          >
            <Input />
          </Form.Item>

          {authProviderValue === "LOCAL" && (
            <Form.Item
              label={editingUser ? "Password ใหม่ (เว้นว่างถ้าไม่เปลี่ยน)" : "Password"}
              name="password"
              rules={[
                {
                  required: !editingUser,
                  message: "กรุณากรอก password สำหรับบัญชี local",
                },
              ]}
            >
              <Input.Password autoComplete="new-password" />
            </Form.Item>
          )}

          <Form.Item label="สิทธิ" name="role" rules={[{ required: true, message: "กรุณาเลือกสิทธิ" }]}>
            <Select options={roleOptions} />
          </Form.Item>

          <Form.Item label="หน่วยงานหลัก" name="mainUnitCode">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              options={mainUnitOptions}
              onChange={(value) => {
                setSelectedMain(value);
                setSelectedSub(undefined);
                form.setFieldsValue({ subUnitCode: undefined, childUnitCode: undefined });
              }}
            />
          </Form.Item>

          <Form.Item label="หน่วยงานรอง" name="subUnitCode">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              options={subUnitOptions}
              disabled={!selectedMain}
              onChange={(value) => {
                setSelectedSub(value);
                form.setFieldsValue({ childUnitCode: undefined });
              }}
            />
          </Form.Item>

          <Form.Item label="หน่วยงานย่อย" name="childUnitCode">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              options={childUnitOptions}
              disabled={!selectedSub}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

// src/pages/UserManagementPage.jsx
import React, { useEffect, useMemo, useState } from "react";
import { Card, Button, Space, message, Modal, Typography } from "antd";
import { PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import UserTable from "../components/userManagement/UserTable";
import UserFormModal from "../components/userManagement/UserFormModal";
import { useAuth } from "../context/AuthContext";
import {
  apiCreateUserRole,
  apiUpdateUserRole,
  apiCancelUserRole,
  apiReactivateUserRole,
  apiListOrgsType8,
  toUnitGroupCode00,
  apiListUserRoles,
} from "../services/authzApi";

const { Title, Text } = Typography;

export default function UserManagementPage() {
  const { user } = useAuth();

  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState("");

  const [orgs, setOrgs] = useState([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState("create");
  const [editing, setEditing] = useState(null);

  // กำหนดสิทธิ์แบบตายตัวเลย
  const rolesOptions = useMemo(() => {
    return [
      { label: "exec", value: "EXEC" },
      { label: "admin", value: "ADMIN" },
      { label: "user1", value: "USER1" },
      { label: "user2", value: "USER2" },
      { label: "user3", value: "USER3" },
      { label: "user4", value: "USER4" },
      { label: "user", value: "USER" },
    ];
  }, []);

  const unitOptions = useMemo(() => {
    const items = (orgs || []).map((o) => {
      const unitCode =
        o.unitCode ||
        o.unit_code ||
        o.orgCode ||
        o.org_code ||
        o.department_code ||
        o.departmentCode ||
        o.biogUnitCode ||
        o.code ||
        "";

      const unitName =
        o.unitName ||
        o.unit_name ||
        o.orgName ||
        o.org_name ||
        o.department_name ||
        o.departmentName ||
        o.department_resp ||
        o.name ||
        "";

      const value = toUnitGroupCode00(unitCode);

      return {
        label: unitName ? `${unitName} (${value})` : value,
        value,
      };
    });

    return [{ label: "ไม่ระบุ", value: "" }, ...items];
  }, [orgs]);

  async function loadAll() {
    setLoading(true);
    try {
      const data = await apiListUserRoles(user);
      setRows(data?.items || []);

      try {
        const orgItems = await apiListOrgsType8(user);
        setOrgs(orgItems || []);
      } catch (e) {
        console.warn("โหลดหน่วยงานไม่สำเร็จ:", e?.message);
      }
    } catch (e) {
      message.error(e.message || "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openCreate() {
    setModalMode("create");
    setEditing(null);
    setModalOpen(true);
  }

  function openEdit(row) {
    setModalMode("edit");
    setEditing(row);
    setModalOpen(true);
  }

  async function handleSubmit(values) {
    try {
      setLoading(true);

      const payload = {
        personId: values.personId,
        username: values.username,
        fullName: values.fullName || "",
        authType: values.authType || "EXTERNAL",
        password: values.authType === "LOCAL" ? values.password : undefined,
        role: values.role,
        unitGroupCode: values.unitGroupCode || "",
        active: values.active !== false,
      };

      if (modalMode === "create") {
        await apiCreateUserRole(user, payload);
        message.success("เพิ่มผู้ใช้งานสำเร็จ");
      } else {
        const key = editing?.personId || editing?.username;
        await apiUpdateUserRole(user, key, payload);
        message.success("บันทึกการแก้ไขสำเร็จ");
      }

      setModalOpen(false);
      await loadAll();
    } catch (e) {
      message.error(e.message || "บันทึกไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }

  async function handleCancelUser(row) {
    Modal.confirm({
      title: "ยืนยันการยกเลิก/ปิดใช้งาน",
      content: (
        <div>
          <Text>ต้องการปิดใช้งานผู้ใช้:</Text>
          <div style={{ marginTop: 6 }}>
            <b>{row.fullName || row.username || row.personId}</b>
          </div>
        </div>
      ),
      okText: "ยืนยัน",
      okButtonProps: { danger: true },
      cancelText: "ยกเลิก",
      onOk: async () => {
        try {
          setLoading(true);
          const key = row.personId || row.username;
          await apiCancelUserRole(user, key);
          message.success("ปิดใช้งานแล้ว");
          await loadAll();
        } catch (e) {
          message.error(e.message || "ทำรายการไม่สำเร็จ");
        } finally {
          setLoading(false);
        }
      },
    });
  }

  async function handleReactivateUser(row) {
    try {
      setLoading(true);
      const key = row.personId || row.username;
      await apiReactivateUserRole(user, key);
      message.success("เปิดใช้งานกลับแล้ว");
      await loadAll();
    } catch (e) {
      message.error(e.message || "ทำรายการไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }

  const initialValues = useMemo(() => {
    if (!editing) {
      return {
        active: true,
        authType: "EXTERNAL",
        role: "USER",
        unitGroupCode: "",
      };
    }

    return {
      personId: editing.personId,
      username: editing.username,
      fullName: editing.fullName || "",
      authType: editing.authType || "EXTERNAL",
      role: editing.role || "USER",
      unitGroupCode: editing.unitGroupCode || "",
      active: editing.active !== false,
    };
  }, [editing]);

  return (
    <Card>
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 12,
          flexWrap: "wrap",
        }}
      >
        <div>
          <Title level={4} style={{ margin: 0 }}>
            จัดการผู้ใช้งาน (User Management)
          </Title>
          <Text type="secondary">
            เพิ่ม/แก้ไข/ยกเลิกผู้ใช้ พร้อมกำหนด Role และหน่วย (Unit)
          </Text>
        </div>

        <Space>
          <Button icon={<ReloadOutlined />} onClick={loadAll} loading={loading}>
            รีเฟรช
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            เพิ่มผู้ใช้งาน
          </Button>
        </Space>
      </div>

      <UserTable
        rows={rows}
        loading={loading}
        search={search}
        onSearchChange={setSearch}
        onEdit={openEdit}
        onCancelUser={handleCancelUser}
        onReactivateUser={handleReactivateUser}
      />

      <UserFormModal
        open={modalOpen}
        mode={modalMode}
        initialValues={initialValues}
        rolesOptions={rolesOptions}
        unitOptions={unitOptions}
        onCancel={() => setModalOpen(false)}
        onSubmit={handleSubmit}
      />
    </Card>
  );
}

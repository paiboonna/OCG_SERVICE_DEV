import React, { useMemo, useState } from "react";
import { Layout, Menu, Button, message, Modal, Descriptions, Tag, Avatar, Tooltip, Spin } from "antd";
import {
  UserOutlined,
  LogoutOutlined,
  MenuUnfoldOutlined,
  MenuFoldOutlined,
  CalendarOutlined,
  FileTextOutlined,
  DatabaseOutlined,
  BarChartOutlined,
  PieChartOutlined,
  TeamOutlined,
  KeyOutlined,
  ScheduleOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const { Header, Sider, Content, Footer } = Layout;
const API_BASE = import.meta.env.VITE_API_URL || "";

const menuItems = [
  {
    key: "/budgetcalendar",
    icon: <CalendarOutlined />,
    label: "ตารางปฏิทินงบประมาณ",
    roles: ["USER", "MANAGER", "ADMIN"],
  },
  {
    key: "/request01",
    icon: <FileTextOutlined />,
    label: "คำของบประมาณรายจ่าย",
    roles: ["USER", "MANAGER", "ADMIN"],
  },
  {
    key: "/project",
    icon: <FileTextOutlined />,
    label: "ข้อมูล/คำขอโครงการ",
    roles: ["USER", "MANAGER", "ADMIN"],
  },
  {
    key: "/budgetcontrol",
    icon: <DatabaseOutlined />,
    label: "ทะเบียนคุมงบประมาณ",
    roles: ["USER", "MANAGER", "ADMIN"],
  },
   
  {
  key: "/budget-ctrl-detail/2569/ALL",
  icon: <DatabaseOutlined />,
  label: "สถานภาพงบประมาณ",
  roles: ["USER", "MANAGER", "ADMIN"],
},
  {
    key: "/spending-result",
    icon: <PieChartOutlined />,
    label: "ผลการเบิกจ่ายและใช้จ่ายฯ",
    roles: ["USER", "MANAGER", "ADMIN"],
  },
  {
    key: "/indicator",
    icon: <BarChartOutlined />,
    label: "ตัวชี้วัด",
    roles: ["USER", "MANAGER", "ADMIN"],
  },
  {
    key: "/duty",
    icon: <ScheduleOutlined />,
    label: "ตารางเวร",
    roles: ["MANAGER", "ADMIN"],
  },
  {
    key: "/users",
    icon: <TeamOutlined />,
    label: "จัดการผู้ใช้งาน",
    roles: ["ADMIN"],
  },
  {
    key: "/person-search",
    icon: <SearchOutlined />,
    label: "ค้นหาบุคคล (RDP)",
    roles: ["USER", "MANAGER", "ADMIN"],
  },
];

const normalizeRole = (r) => String(r || "USER").trim().toUpperCase() || "USER";

const canSeeMenu = (item, role) => {
  const roles = item?.roles;
  if (!roles || roles.length === 0) return true;
  return roles.includes(role);
};

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });

  const ct = (res.headers.get("content-type") || "").toLowerCase();
  const text = await res.text();

  if (res.ok && ct.includes("text/html")) {
    const err = new Error("API returned HTML (likely hitting SPA, not backend). Check VITE_API_URL / proxy.");
    err.status = 502;
    err.data = { raw: text?.slice?.(0, 200) || "" };
    throw err;
  }

  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const err = new Error(data?.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export default function AppLayout({ onlyIndicatorMenu = false, onlyBudgetMenu = false }) {
  //const [collapsed, setCollapsed] = useState(false);
  const [collapsed, setCollapsed] = useState(true);

  const [creatingAccess, setCreatingAccess] = useState(false);
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [accessPayload, setAccessPayload] = useState(null);

  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, authz } = useAuth();

  const role = useMemo(
    () => normalizeRole(user?.role || user?.ROLE || user?.roleName),
    [user?.role, user?.ROLE, user?.roleName]
  );

  const selectedKey = location.pathname.startsWith("/indicator")
    ? "/indicator"
    : location.pathname;

  const accessStatus = useMemo(() => {
    if (!user) return "none";
    if (role === "ADMIN") return "has";
    if (authz?.loading) return "checking";
    if (authz?.me) return "has";
    return "none";
  }, [user, role, authz]);

  const buildAccessPayload = () => {
    const pid = String(user?.authz?.personId || user?.personId || user?.id || user?.idp || "").trim();
    const uname = String(user?.username || user?.user || "").trim();

    const rawUG =
      user?.authz?.unitGroupCode ||
      user?.unitGroupCode ||
      user?.unit?.unitGroupCode ||
      (user?.biogUnitCode ? String(user.biogUnitCode).slice(0, 8) + "00" : "");

    return {
      personId: pid,
      username: uname,
      role: "USER",
      unitGroupCode: String(rawUG || "").trim(),
      active: true,
    };
  };

  const handleOpenRequestAccessModal = () => {
    if (!user) return;

    const payload = buildAccessPayload();

    if (!payload.personId) {
      message.error("ไม่พบ personId จากข้อมูล login");
      return;
    }

    setAccessPayload(payload);
    setAccessModalOpen(true);
  };

  const handleConfirmRequestAccess = async () => {
    if (!accessPayload) return;

    setCreatingAccess(true);
    try {
      await fetchJson(`${API_BASE}/api/authz/users`, {
        method: "POST",
        body: JSON.stringify(accessPayload),
      });

      message.success("เพิ่มสิทธิการเข้าใช้งานสำเร็จ ✅");
      setAccessModalOpen(false);
      setAccessPayload(null);
      window.location.reload();
    } catch (err) {
      if (err?.status === 409) {
        message.info("มีสิทธิ์อยู่แล้ว ✅");
        setAccessModalOpen(false);
        setAccessPayload(null);
        window.location.reload();
      } else if (err?.status === 502) {
        message.error("เรียก API ไม่ถึง backend — ตรวจ VITE_API_URL/Proxy");
      } else {
        console.error(err);
        message.error(`เพิ่มสิทธิไม่สำเร็จ: ${err?.data?.error || err.message}`);
      }
    } finally {
      setCreatingAccess(false);
    }
  };

  const itemsToRender = useMemo(() => {
    if (!user) {
      return menuItems.filter(
        (i) => i.key === "/budgetcontrol" || i.key === "/indicator" 
      );
    }

    const visibleByRole = menuItems.filter((i) => canSeeMenu(i, role));

    if (role === "ADMIN") return visibleByRole;

    if (accessStatus === "none") {
      return visibleByRole.filter((i) => i.key === "/budgetcalendar");
    }

    return visibleByRole;
  }, [user, accessStatus, role]);

  const showRequestAccessBtn =
    !!user &&
    accessStatus === "none" &&
    !!String(user?.authz?.personId || user?.personId || user?.id || user?.idp || "").trim();

  return (
    <Layout style={{ minHeight: "100vh" }}>
      {user && (
        <Sider
          collapsible
          collapsed={collapsed}
          onCollapse={(val) => setCollapsed(val)}
          width={240}
          theme="light"
          style={{ borderRight: "1px solid #f0f0f0" }}
        >
          <div
            style={{
              height: 64,
              display: "flex",
              alignItems: "center",
              justifyContent: collapsed ? "center" : "flex-start",
              paddingLeft: collapsed ? 0 : 12,
              gap: 10,
              fontWeight: 700,
              fontSize: 15,
            }}
          >
            <img
              src="/org_logo.jpg"
              alt="logo"
              style={{ width: collapsed ? 28 : 32, height: "auto" }}
            />
            {!collapsed && <span>OCG-Service</span>}
          </div>

          <Menu
            mode="inline"
            items={itemsToRender}
            selectedKeys={[
              user && accessStatus === "none" ? "/budgetcalendar" : selectedKey,
            ]}
            onClick={({ key }) => navigate(key)}
          />
        </Sider>
      )}

      <Layout>
        <Header
          style={{
            background: "#fff",
            borderBottom: "1px solid #eee",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 16px",
            height: 60,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {user ? (
              <Button
                type="text"
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                onClick={() => setCollapsed(!collapsed)}
              />
            ) : null}
            <span style={{ fontWeight: 300 }}>สำนักงานปลัดบัญชีทหาร</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {user ? (
              <>
                {authz?.loading && (
                  <Spin size="small" />
                )}

                <Avatar
                  size="large"
                  src={user?.avatar || null}
                  icon={!user?.avatar && <UserOutlined />}
                  style={{ backgroundColor: "#1677ff" }}
                >
                  {!user?.avatar && user?.fullName?.substring(0, 1)}
                </Avatar>

                <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.2 }}>
                  <div>
                    <span style={{ fontWeight: 400 }}>{user?.fullName}</span>
                    <span style={{ color: "#888", marginLeft: 8 }}>[{user?.role}]</span>
                  </div>

                  <span style={{ color: "#666", fontSize: 12 }}>
                    {user?.biogPosnameAcm || user?.biogPosnameFull || "-"}
                    {user?.biogUnitname ? ` • ${user.biogUnitname}` : ""}
                  </span>
                </div>

                {showRequestAccessBtn && (
                  <Tooltip title="เพิ่มสิทธิการเข้าใช้งาน (default: USER)">
                    <Button
                      type="primary"
                      icon={<KeyOutlined />}
                      onClick={handleOpenRequestAccessModal}
                      disabled={authz?.loading}
                    >
                      เพิ่มสิทธิการเข้าใช้งาน
                    </Button>
                  </Tooltip>
                )}

                <Tooltip title="ออกจากระบบ">
                  <LogoutOutlined
                    onClick={logout}
                    style={{ fontSize: 18, color: "#d32029", cursor: "pointer" }}
                  />
                </Tooltip>
              </>
            ) : (
              <Button type="primary" onClick={() => navigate("/login")}>
                เข้าสู่ระบบ
              </Button>
            )}
          </div>
        </Header>

        <Modal
          title="ยืนยันการเพิ่มสิทธิการเข้าใช้งาน"
          open={accessModalOpen}
          onOk={handleConfirmRequestAccess}
          onCancel={() => {
            setAccessModalOpen(false);
            setAccessPayload(null);
          }}
          okText="OK"
          cancelText="Cancel"
          confirmLoading={creatingAccess}
        >
          {accessPayload ? (
            <>
              <Descriptions bordered size="small" column={1}>
                <Descriptions.Item label="personId">{accessPayload.personId}</Descriptions.Item>
                <Descriptions.Item label="username">{accessPayload.username || "-"}</Descriptions.Item>
                <Descriptions.Item label="role">
                  <Tag color="blue">{accessPayload.role}</Tag>
                </Descriptions.Item>
                <Descriptions.Item label="unitGroupCode">{accessPayload.unitGroupCode || "-"}</Descriptions.Item>
                <Descriptions.Item label="active">
                  {accessPayload.active ? <Tag color="green">true</Tag> : <Tag color="red">false</Tag>}
                </Descriptions.Item>
              </Descriptions>

              <div style={{ marginTop: 12, color: "#666", fontSize: 12 }}>
                * กด OK เพื่อบันทึกสิทธิ์ลงระบบ
              </div>
            </>
          ) : (
            <div>ไม่พบข้อมูลสำหรับแสดง</div>
          )}
        </Modal>

        <Content style={{ padding: 16 }}>
          <Outlet />
        </Content>

        <Footer style={{ textAlign: "center" }}>
          © {new Date().getFullYear()}.: OCG-SERVICE :. กองเทคโนโลยีดิจิทัล สำนักงานปลัดบัญชีทหาร
        </Footer>
      </Layout>
    </Layout>
  );
}
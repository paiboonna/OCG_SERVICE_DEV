import React, { useMemo, useState } from "react";
import { Layout, Menu, Button, message, Modal, Descriptions, Tag, Avatar, Tooltip, Spin, Dropdown } from "antd";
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
    label: "ปฏิทินงบประมาณ",
    roles: ["USER", "MANAGER", "ADMIN"],
  },
  {
    key: "/ai",
    icon: <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0 }}>AI</span>,
    label: "AI-ด้านปลัดบัญชีและงบประมาณ",
    roles: ["USER", "MANAGER", "ADMIN"],
  },
  {
    key: "planning",
    icon: <FileTextOutlined />,
    label: "วางแผนและจัดทำงบประมาณ",
    children: [
      {
        key: "/request01",
        label: "คำของบประมาณรายจ่าย",
        roles: ["USER", "MANAGER", "ADMIN"],
      },
      {
        key: "/project",
        label: "ข้อมูล/คำขอ โครงการ",
        roles: ["USER", "MANAGER", "ADMIN"],
      },
    ],
  },
  {
    key: "budget-admin",
    icon: <DatabaseOutlined />,
    label: "บริหารงบประมาณ",
    children: [
      {
        key: "/budgetcontrol",
        label: "ทะเบียนคุมงบประมาณ",
        roles: ["USER", "MANAGER", "ADMIN"],
      },
      {
        key: "/budget-ctrl-detail/2569/ALL",
        label: "สถานภาพงบประมาณ",
        roles: ["USER", "MANAGER", "ADMIN"],
      },
    ],
  },
  {
    key: "monitoring",
    icon: <PieChartOutlined />,
    label: "ติดตามตรวจสอบ",
    children: [
      {
        key: "/spending-result",
        label: "ผลการเบิกจ่ายและการใช้จ่าย",
        roles: ["USER", "MANAGER", "ADMIN"],
      },
    ],
  },
  {
    key: "performance-report",
    icon: <BarChartOutlined />,
    label: "รายงานผลการปฏิบัติราชการ",
    children: [
      {
        key: "/indicator",
        label: "ตัวชี้วัด",
        roles: ["USER", "MANAGER", "ADMIN"],
      },
    ],
  },
  {
    key: "service",
    icon: <SearchOutlined />,
    label: "บริการ",
    children: [
      {
        key: "/person-search",
        label: "ค้นหาบุคคล",
        roles: ["USER", "MANAGER", "ADMIN"],
      },
      {
        key: "/duty",
        label: "ตารางเวร",
        roles: ["MANAGER", "ADMIN"],
      },
    ],
  },
  {
    key: "data-management",
    icon: <TeamOutlined />,
    label: "จัดการข้อมูล",
    children: [
      {
        key: "/users",
        label: "จัดการผู้ใช้งาน",
        roles: ["ADMIN"],
      },
    ],
  },
];

const normalizeRole = (r) => String(r || "USER").trim().toUpperCase() || "USER";

const canSeeMenu = (item, role) => {
  const roles = item?.roles;
  if (!roles || roles.length === 0) return true;
  return roles.includes(role);
};

const filterMenuItemsByRole = (items, role) =>
  items
    .map((item) => {
      const children = Array.isArray(item.children)
        ? filterMenuItemsByRole(item.children, role)
        : undefined;

      if (children) {
        return children.length ? { ...item, children } : null;
      }

      return canSeeMenu(item, role) ? item : null;
    })
    .filter(Boolean);

const getSelectedMenuKey = (pathname) => {
  if (pathname.startsWith("/indicator")) return "/indicator";
  if (pathname.startsWith("/budgetcontrol")) return "/budgetcontrol";
  if (pathname.startsWith("/budget-ctrl-detail")) return "/budget-ctrl-detail/2569/ALL";
  if (pathname.startsWith("/duty")) return "/duty";
  if (pathname.startsWith("/request01")) return "/request01";
  if (pathname.startsWith("/project")) return "/project";
  if (pathname.startsWith("/person-search")) return "/person-search";
  if (pathname.startsWith("/users")) return "/users";
  if (pathname.startsWith("/dashboard")) return "/dashboard";
  if (pathname.startsWith("/ai")) return "/ai";
  if (pathname.startsWith("/budgetcalendar")) return "/budgetcalendar";
  return pathname;
};

const defaultOpenKeys = [
  "planning",
  "budget-admin",
  "monitoring",
  "performance-report",
  "service",
  "data-management",
];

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
  const [userInfoOpen, setUserInfoOpen] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, authz } = useAuth();

  const role = useMemo(
    () => normalizeRole(user?.role || user?.ROLE || user?.roleName),
    [user?.role, user?.ROLE, user?.roleName]
  );

  const headerDisplayName = useMemo(
    () =>
      String(
        user?.authz?.fullName ||
          user?.fullName ||
          user?.biogName ||
          user?.username ||
          user?.user ||
          "-"
      ).trim(),
    [user]
  );

  const selectedKey = getSelectedMenuKey(location.pathname);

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

    const visibleByRole = filterMenuItemsByRole(menuItems, role);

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

  const userMenuItems = useMemo(
    () => [
      {
        key: "profile",
        icon: <UserOutlined />,
        label: "ข้อมูลผู้ใช้งาน",
      },
      {
        type: "divider",
      },
      {
        key: "logout",
        icon: <LogoutOutlined />,
        danger: true,
        label: "ออกจากระบบ",
      },
    ],
    []
  );

  const handleUserMenuClick = ({ key }) => {
    if (key === "profile") {
      setUserInfoOpen(true);
      return;
    }

    if (key === "logout") {
      logout();
    }
  };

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
            triggerSubMenuAction="hover"
            subMenuOpenDelay={0}
            subMenuCloseDelay={0.1}
            {...(!collapsed ? { openKeys: defaultOpenKeys } : {})}
            selectedKeys={[
              user && accessStatus === "none" ? "/budgetcalendar" : selectedKey,
            ]}
            onClick={({ key }) => {
              if (String(key).startsWith("/")) navigate(key);
            }}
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
            height: 66,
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
            <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.15 }}>
              <span style={{ fontWeight: 600, fontSize: 19, color: "#1f2937" }}>
                สำนักงานปลัดบัญชีทหาร
              </span>
              <span style={{ fontSize: 12, color: "#8c8c8c", marginTop: 3 }}>
                OCG-Service v.2.0
              </span>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {user ? (
              <>
                {authz?.loading && (
                  <Spin size="small" />
                )}

                <Dropdown
                  trigger={["click"]}
                  placement="bottomRight"
                  menu={{ items: userMenuItems, onClick: handleUserMenuClick }}
                >
                  <Avatar
                    size="large"
                    src={user?.avatar || null}
                    icon={!user?.avatar && <UserOutlined />}
                    style={{ backgroundColor: "#1677ff", cursor: "pointer" }}
                  >
                    {!user?.avatar && headerDisplayName?.substring(0, 1)}
                  </Avatar>
                </Dropdown>

                <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.2 }}>
                  <div>
                    <span style={{ fontWeight: 400 }}>{headerDisplayName}</span>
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

        <Modal
          title="ข้อมูลผู้ใช้งาน"
          open={userInfoOpen}
          onCancel={() => setUserInfoOpen(false)}
          footer={[
            <Button key="close" onClick={() => setUserInfoOpen(false)}>
              ปิด
            </Button>,
            <Button key="logout" danger icon={<LogoutOutlined />} onClick={logout}>
              ออกจากระบบ
            </Button>,
          ]}
        >
          <Descriptions bordered size="small" column={1}>
            <Descriptions.Item label="ชื่อผู้ใช้งาน">{headerDisplayName}</Descriptions.Item>
            <Descriptions.Item label="username">
              {user?.authz?.username || user?.username || user?.user || "-"}
            </Descriptions.Item>
            <Descriptions.Item label="personId">
              {user?.authz?.personId || user?.personId || user?.id || "-"}
            </Descriptions.Item>
            <Descriptions.Item label="role">
              <Tag color="blue">{user?.role || "-"}</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="unitGroupCode">
              {user?.authz?.unitGroupCode || user?.unitGroupCode || "-"}
            </Descriptions.Item>
            <Descriptions.Item label="หน่วยงาน">
              {user?.biogUnitname || "-"}
            </Descriptions.Item>
          </Descriptions>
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

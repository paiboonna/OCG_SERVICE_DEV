import React, { useMemo, useState } from "react";
import { Button, Layout, Menu, Space, Typography } from "antd";
import {
  ApartmentOutlined,
  CalendarOutlined,
  FileTextOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  ProfileOutlined,
  BarChartOutlined,
  TableOutlined,
  UploadOutlined,
  UserOutlined,
  LogoutOutlined,
  SettingOutlined,
  DollarOutlined,
  SwapOutlined,
} from "@ant-design/icons";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const { Header, Sider, Content, Footer } = Layout;
const { Text } = Typography;

const afdcMenuItems = [
  {
    key: "/afdc/calendar",
    icon: <CalendarOutlined />,
    label: "ปฏิทินปฏิบัติงาน",
  },
  {
    key: "/afdc/dashboard",
    icon: <BarChartOutlined />,
    label: "Dashboard",
  },
 /* {
    key: "/afdc/budget-list",
    icon: <FileTextOutlined />,
    label: "รายการงบประมาณ",
  },*/
  
  {
    key: "/afdc/gf-budget",
    icon: <TableOutlined />,
    label: "รายการงบประมาณ GF",
  },
  {
    key: "/afdc/budget-items",
    icon: <ProfileOutlined />,
    label: "รายการงบประมาณ",
  },
  {
    key: "budget-management",
    icon: <FileTextOutlined />,
    label: "\u0e1a\u0e23\u0e34\u0e2b\u0e32\u0e23\u0e07\u0e1a\u0e1b\u0e23\u0e30\u0e21\u0e32\u0e13",
    children: [
      {
        key: "/afdc/budget-control",
        icon: <FileTextOutlined />,
        label: "\u0e17\u0e30\u0e40\u0e1a\u0e35\u0e22\u0e19\u0e04\u0e38\u0e21\u0e07\u0e1a\u0e1b\u0e23\u0e30\u0e21\u0e32\u0e13",
      },
      {
        key: "/afdc/budget-payment",
        icon: <DollarOutlined />,
        label: "\u0e2a\u0e31\u0e48\u0e07\u0e08\u0e48\u0e32\u0e22\u0e07\u0e1a\u0e1b\u0e23\u0e30\u0e21\u0e32\u0e13",
      },
      {
        key: "/afdc/budget-transfer",
        icon: <SwapOutlined />,
        label: "\u0e42\u0e2d\u0e19\u0e07\u0e1a\u0e1b\u0e23\u0e30\u0e21\u0e32\u0e13",
      },
    ],
  },
  {
    key: "/afdc/system",
    icon: <SettingOutlined />,
    label: "\u0e08\u0e31\u0e14\u0e01\u0e32\u0e23\u0e23\u0e30\u0e1a\u0e1a",
    children: [
      {
        key: "/afdc/org-units",
        icon: <ApartmentOutlined />,
        label: "\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e2b\u0e19\u0e48\u0e27\u0e22\u0e07\u0e32\u0e19",
      },
      {
        key: "/afdc/user-org",
        icon: <UserOutlined />,
        label: "\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e1c\u0e39\u0e49\u0e43\u0e0a\u0e49\u0e07\u0e32\u0e19",
      },
      {
        key: "/afdc/import-preview",
        icon: <UploadOutlined />,
        label: "\u0e19\u0e33\u0e40\u0e02\u0e49\u0e32\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25",
      },
    ],
  },
  
];

function filterMenuItemsByRole(items, isAdmin) {
  return items
    .map((item) => {
      if (item.key === "/afdc/user-org" && !isAdmin) return null;
      if (!item.children) return item;

      const children = filterMenuItemsByRole(item.children, isAdmin);
      return children.length ? { ...item, children } : null;
    })
    .filter(Boolean);
}

export default function AfdcLayout() {
  const [collapsed, setCollapsed] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth() || {};

  const authUser = useMemo(() => {
    if (user) return user;

    try {
      return JSON.parse(localStorage.getItem("auth_user") || "null") || {};
    } catch {
      return {};
    }
  }, [user]);

  const isAdmin = (authUser?.authz?.role || authUser?.role) === "ADMIN";
  const displayUserName =
    authUser.displayName ||
    authUser.fullName ||
    authUser.authz?.displayName ||
    authUser.authz?.fullName ||
    authUser.profile?.displayName ||
    authUser.profile?.personName ||
    authUser.profile?.fullName ||
    authUser.username ||
    "ผู้ใช้งาน";
  const displayRole = authUser.authz?.role || authUser.role || "";
  const menuItems = useMemo(
    () => filterMenuItemsByRole(afdcMenuItems, isAdmin),
    [isAdmin]
  );
  const defaultOpenKeys = useMemo(
    () =>
      [
        location.pathname.startsWith("/afdc/org-units") ||
        location.pathname.startsWith("/afdc/user-org") ||
        location.pathname.startsWith("/afdc/import-preview")
          ? "/afdc/system"
          : null,
        location.pathname.startsWith("/afdc/budget-control") ||
        location.pathname.startsWith("/afdc/budget-payment") ||
        location.pathname.startsWith("/afdc/budget-transfer")
          ? "budget-management"
          : null,
      ].filter(Boolean),
    [location.pathname]
  );

  const handleLogout = () => {
    if (typeof logout === "function") {
      logout();
    } else {
      localStorage.removeItem("auth_token");
      localStorage.removeItem("auth_refreshToken");
      localStorage.removeItem("auth_user");
    }

    navigate("/login", { replace: true });
  };

  const selectedKey = useMemo(() => {
    if (location.pathname === "/afdc" || location.pathname.startsWith("/afdc/calendar")) {
      return "/afdc/calendar";
    }

    if (location.pathname === "/afdc" || location.pathname.startsWith("/afdc/dashboard")) {
      return "/afdc/dashboard";
    }

    if (location.pathname.startsWith("/afdc/import-preview")) {
      return "/afdc/import-preview";
    }

    if (location.pathname.startsWith("/afdc/gf-budget")) {
      return "/afdc/gf-budget";
    }

    if (location.pathname.startsWith("/afdc/rtarf-budget")) {
      return "/afdc/rtarf-budget";
    }

    if (location.pathname.startsWith("/afdc/budget-control")) {
      return "/afdc/budget-control";
    }

    if (location.pathname.startsWith("/afdc/budget-payment")) {
      return "/afdc/budget-payment";
    }

    if (location.pathname.startsWith("/afdc/budget-transfer")) {
      return "/afdc/budget-transfer";
    }

    if (location.pathname.startsWith("/afdc/org-units")) {
      return "/afdc/org-units";
    }

    if (location.pathname.startsWith("/afdc/user-org")) {
      return "/afdc/user-org";
    }

    if (location.pathname.startsWith("/afdc/budget-items")) {
      return "/afdc/budget-items";
    }

    return "/afdc/calendar";
  }, [location.pathname]);

  return (
    <Layout style={{ minHeight: "100vh" }}>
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
            src={`${import.meta.env.BASE_URL}org_logo.jpg`}
            alt="logo"
            style={{ width: collapsed ? 28 : 32, height: "auto" }}
          />
          {!collapsed && <span>สำนักงานปลัดบัญชีทหาร</span>}
        </div>

        <Menu
          mode="inline"
          items={menuItems}
          selectedKeys={[selectedKey]}
          defaultOpenKeys={defaultOpenKeys}
          onClick={({ key }) => {
            if (String(key).startsWith("/afdc/") && key !== "/afdc/system") navigate(key);
          }}
        />
      </Sider>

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
            <Button
              type="text"
              icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setCollapsed(!collapsed)}
            />
            <span style={{ fontWeight: 600 }}>งบประมาณ นทพ.</span>
          </div>

          <Space size="middle">
            <Text type="secondary">
              {displayUserName}
              {displayRole ? ` [${displayRole}]` : ""}
            </Text>
            <Button icon={<LogoutOutlined />} onClick={handleLogout}>
              Logout
            </Button>
          </Space>
        </Header>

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

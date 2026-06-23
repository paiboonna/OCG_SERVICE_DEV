import React, { useMemo, useState } from "react";
import { Button, Layout, Menu, Space, Typography } from "antd";
import {
  ApartmentOutlined,
  FileTextOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  ProfileOutlined,
  BarChartOutlined,
  TableOutlined,
  UploadOutlined,
  UserOutlined,
  LogoutOutlined,
} from "@ant-design/icons";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const { Header, Sider, Content, Footer } = Layout;
const { Text } = Typography;

const afdcMenuItems = [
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
    icon: <ProfileOutlined />,
    label: "รายการงบประมาณ GF",
  },
  {
    key: "/afdc/rtarf-budget",
    icon: <TableOutlined />,
    label: "รายการจัดสรรงบประมาณ นทพ.",
  },
  {
    key: "/afdc/budget-control",
    icon: <FileTextOutlined />,
    label: "ทะเบียนคุมงบประมาณ",
  },
 /* {
    key: "/afdc/budget-items",
    icon: <ProfileOutlined />,
    label: "รายการจัดสรรงบประมาณ",
  },*/
  {
    key: "/afdc/org-units",
    icon: <ApartmentOutlined />,
    label: "ข้อมูลหน่วยงาน",
  },
  {
    key: "/afdc/user-org",
    icon: <UserOutlined />,
    label: "จัดการผู้ใช้งาน",
  },
  {
    key: "/afdc/import-preview",
    icon: <UploadOutlined />,
    label: "นำเข้าข้อมูล",
  },
  
];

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

    if (location.pathname.startsWith("/afdc/org-units")) {
      return "/afdc/org-units";
    }

    if (location.pathname.startsWith("/afdc/user-org")) {
      return "/afdc/user-org";
    }

    if (location.pathname.startsWith("/afdc/budget-items")) {
      return "/afdc/budget-items";
    }

    return "/afdc/dashboard";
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
            src="/org_logo.jpg"
            alt="logo"
            style={{ width: collapsed ? 28 : 32, height: "auto" }}
          />
          {!collapsed && <span>AFDC Budget</span>}
        </div>

        <Menu
          mode="inline"
          items={afdcMenuItems}
          selectedKeys={[selectedKey]}
          onClick={({ key }) => navigate(key)}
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
            <span style={{ fontWeight: 300 }}>สำนักงานปลัดบัญชีทหาร</span>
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

import React, { useState } from "react";
import { Alert, Button, Card, Form, Input, Typography } from "antd";
import { LockOutlined, UserOutlined } from "@ant-design/icons";
import { Navigate, useLocation, useNavigate } from "react-router-dom";

const { Title, Text } = Typography;

const API_BASE = import.meta.env.VITE_API_URL || "";
const TOKEN_KEY = "auth_token";
const REFRESH_KEY = "auth_refreshToken";
const USER_KEY = "auth_user";

function getLoginTarget(location) {
  const target = location.state?.from?.pathname;
  return target && target !== "/login" ? target : "/afdc/dashboard";
}

function buildAuthUser(data) {
  const token = String(data?.token || data?.accessToken || data?.access_token || "").trim();
  const refreshToken = String(data?.refreshToken || data?.refresh_token || "").trim();
  const profile = data?.profile || {};

  return {
    token,
    refreshToken,
    userType: data?.userType || "",
    profile,
    displayName: profile?.displayName || profile?.fullName || profile?.personName || profile?.biogName || "",
    fullName: profile?.fullName || profile?.displayName || profile?.personName || profile?.biogName || "",
    username:
      profile?.username ||
      profile?.userName ||
      profile?.loginName ||
      profile?.user ||
      "",
  };
}

async function loadAuthz(token) {
  const res = await fetch(`${API_BASE}/api/authz/me`, {
    headers: {
      Accept: "application/json",
      Authorization: token,
    },
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data?.error || data?.message || "ไม่สามารถตรวจสอบสิทธิการใช้งานได้");
  }

  return data;
}

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (localStorage.getItem(TOKEN_KEY)) {
    return <Navigate to={getLoginTarget(location)} replace />;
  }

  const onFinish = async (values) => {
    if (loading) return;

    setError("");
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          username: values.username,
          password: values.password,
        }),
      });

      const data = await res.json().catch(() => ({}));
      const authUser = buildAuthUser(data);

      if (!res.ok || !authUser.token) {
        throw new Error(data?.message || data?.error || "Login failed");
      }

      const authz = await loadAuthz(authUser.token);
      const userWithAuthz = {
        ...authUser,
        displayName: authz?.displayName || authz?.fullName || authUser.displayName || authUser.username,
        fullName: authz?.fullName || authz?.displayName || authUser.fullName || authUser.username,
        authz,
      };

      localStorage.setItem(TOKEN_KEY, authUser.token);
      localStorage.setItem(REFRESH_KEY, authUser.refreshToken);
      localStorage.setItem(USER_KEY, JSON.stringify(userWithAuthz));

      navigate(getLoginTarget(location), { replace: true });
    } catch (err) {
      setError(err?.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#f4f7fb",
        padding: 16,
      }}
    >
      <Card
        style={{
          width: 390,
          borderRadius: 8,
          boxShadow: "0 12px 32px rgba(15, 23, 42, 0.12)",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <img src="/org_logo.jpg" alt="logo" style={{ width: 58, height: "auto", marginBottom: 12 }} />
          <Title level={4} style={{ margin: 0 }}>
            สำนักงานปลัดบัญชีทหาร
          </Title>
          <Text type="secondary">เข้าสู่ระบบเพื่อใช้งานโปรแกรม</Text>
        </div>

        {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} />}

        <Form layout="vertical" onFinish={onFinish} autoComplete="on" requiredMark={false}>
          <Form.Item
            label="Username"
            name="username"
            rules={[{ required: true, message: "กรุณากรอก username" }]}
          >
            <Input size="large" prefix={<UserOutlined />} autoFocus />
          </Form.Item>

          <Form.Item
            label="Password"
            name="password"
            rules={[{ required: true, message: "กรุณากรอก password" }]}
          >
            <Input.Password size="large" prefix={<LockOutlined />} />
          </Form.Item>

          <Button type="primary" htmlType="submit" block size="large" loading={loading}>
            Login
          </Button>
        </Form>
      </Card>
    </div>
  );
}

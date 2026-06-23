import React, { Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Spin } from "antd";

import AfdcLayout from "./layouts/layout-afdc";
import LoginPage from "./pages/LoginPage";
import BudgetCalendar from "./pages/BudgetCalendar";
import ImportPreviewPage from "./pages/afdc-budget/ImportPreviewPage";
import OrgUnitPage from "./pages/afdc-budget/OrgUnitPage";
import BudgetItemPage from "./pages/afdc-budget/budgetItemPage";
import GfBudgetPage from "./pages/afdc-budget/gfbudgetPage";
import RtarfBudgetPage from "./pages/afdc-budget/rtarfbudgetPage";
import BudgetControlPage from "./pages/afdc-budget/BudgetControlPage";
import BudgetPaymentPage from "./pages/afdc-budget/BudgetPaymentPage";
import UserOrgPage from "./pages/afdc-budget/UserOrgPage";
import DashboardPage from "./pages/afdc-budget/DashboardPage";
import BlankPage from "./pages/afdc-budget/BlankPage";
import BudgetListPages from "./pages/afdc-budget/ิbudgetlistPages";
import { AuthProvider } from "./context/AuthContext";

function PageLoader() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#f5f5f5",
      }}
    >
      <Spin size="large" tip="กำลังโหลด..." />
    </div>
  );
}

function RequireAuth({ children }) {
  const location = useLocation();
  const token = localStorage.getItem("auth_token");

  if (!token) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children;
}

function RequireAdmin({ children }) {
  const token = localStorage.getItem("auth_token");
  let authUser = {};

  try {
    authUser = JSON.parse(localStorage.getItem("auth_user") || "null") || {};
  } catch {
    authUser = {};
  }

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  if ((authUser?.authz?.role || authUser?.role) !== "ADMIN") {
    return <Navigate to="/afdc/calendar" replace />;
  }

  return children;
}

export default function App() {
  const basename = import.meta.env.BASE_URL.replace(/\/$/, "");

  return (
    <BrowserRouter basename={basename}>
      <AuthProvider>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<Navigate to="/afdc/calendar" replace />} />

            <Route
              path="/afdc"
              element={
                <RequireAuth>
                  <AfdcLayout />
                </RequireAuth>
              }
            >
              <Route index element={<Navigate to="calendar" replace />} />
              <Route path="calendar" element={<BudgetCalendar />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="budget-list" element={<BudgetListPages />} />
              <Route path="import-preview" element={<ImportPreviewPage />} />
              <Route path="gf-budget" element={<GfBudgetPage />} />
              <Route path="rtarf-budget" element={<RtarfBudgetPage />} />
              <Route path="budget-control" element={<BudgetControlPage />} />
              <Route path="budget-payment" element={<BudgetPaymentPage />} />
              <Route path="budget-transfer" element={<BlankPage />} />
              <Route path="budget-items" element={<BudgetItemPage />} />
              <Route path="org-units" element={<OrgUnitPage />} />
              <Route
                path="user-org"
                element={
                  <RequireAdmin>
                    <UserOrgPage />
                  </RequireAdmin>
                }
              />
              <Route path="*" element={<Navigate to="calendar" replace />} />
            </Route>

            <Route path="*" element={<Navigate to="/afdc/calendar" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}

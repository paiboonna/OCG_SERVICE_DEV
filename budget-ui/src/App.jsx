import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Spin } from "antd";

import AppLayout from "./layouts/AppLayout";
import AfdcLayout from "./layouts/layout-afdc";
import LoginPage from "./pages/LoginPage";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";

const BudgetCalendar = lazy(() => import("./pages/BudgetCalendar"));
const BudgetAiDataPage = lazy(() => import("./pages/BudgetAiDataPage"));
const BudgetDashboardPage = lazy(() => import("./pages/BudgetDashboardPage"));
const BudgetControlView = lazy(() => import("./pages/BudgetControlView"));
const Request01View = lazy(() => import("./pages/Request01View"));
const ProjectView = lazy(() => import("./pages/ProjectView"));
const IndicatorKpiPage = lazy(() => import("./pages/IndicatorKpiPage"));
const SpendingResultDashboard = lazy(() => import("./pages/SpendingResultDashboard"));
const RequestCostPage = lazy(() => import("./pages/RequestCostPage"));
const DutyCalendar = lazy(() => import("./pages/DutyCalendar"));
const DutyManage = lazy(() => import("./pages/DutyManage"));
const PersonSearch = lazy(() => import("./pages/PersonSearch"));
const UserManagementPage = lazy(() => import("./pages/UserManagementPage"));
const BudgetCtrlDetailPage = lazy(() => import("./pages/budget-ctrl-detail"));
// import BudgetGfmisPage from "./pages/budget_gfmis";

const BudgetCtrlCardResultPage = lazy(() =>  import("./pages/BudgetCtrlCardResultPage")
);

import BudgetGfmisPage from "./pages/BudgetGfmisPage";
import ImportPreviewPage from "./pages/afdc-budget/ImportPreviewPage";
import OrgUnitPage from "./pages/afdc-budget/OrgUnitPage";
import BudgetItemPage from "./pages/afdc-budget/budgetItemPage";
import GfBudgetPage from "./pages/afdc-budget/gfbudgetPage";
import RtarfBudgetPage from "./pages/afdc-budget/rtarfbudgetPage";
import BudgetControlPage from "./pages/afdc-budget/BudgetControlPage";
import UserOrgPage from "./pages/afdc-budget/UserOrgPage";
import DashboardPage from "./pages/afdc-budget/DashboardPage";
import BudgetListPages from "./pages/afdc-budget/ิbudgetlistPages";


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

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<PageLoader />}>
          <Routes>

            

           

            <Route path="/login" element={<LoginPage />} />

            <Route element={<AppLayout onlyIndicatorMenu={true} />}>
              <Route path="/indicator/:year/:orgId" element={<IndicatorKpiPage />} />
            </Route>

            <Route element={<AppLayout onlyBudgetMenu={true} />}>
              <Route path="/budgetcontrol/:year/:orgId" element={<BudgetControlView />} />
            </Route>

            <Route element={<AppLayout onlyBudgetMenu={true} />}>
              <Route path="/budgetcontrol/:year/:orgId" element={<BudgetControlView />} />
            </Route>

             <Route element={<AppLayout onlyBudgetMenu={true} />}>
                <Route path="/budget-gfmis" element={<BudgetGfmisPage />} />
            </Route>

            <Route element={<AppLayout onlyBudgetMenu={true} />}>
                <Route path="/budget-ctrl-card-result/:year" element={<BudgetCtrlCardResultPage />} />
                <Route path="/budget-ctrl-card-result/:year/:orgId" element={<BudgetCtrlCardResultPage />} />
            </Route>
            
          
            <Route path="/request-cost/:year/:requestId" element={<RequestCostPage />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/" element={<Navigate to="/budgetcalendar" replace />} />
                <Route path="/budgetcalendar" element={<BudgetCalendar />} />
                <Route path="/ai" element={<BudgetAiDataPage />} />
                <Route path="/dashboard" element={<BudgetDashboardPage />} />

                <Route path="/budgetcontrol" element={<BudgetControlView />} />

                <Route
                  path="/budget-ctrl-card-result" element={<Navigate to="/budget-ctrl-card-result/2569/all" replace />}
                />

                
               

                <Route path="/request01" element={<Request01View />} />
                <Route path="/project" element={<ProjectView />} />
                <Route path="/indicator" element={<IndicatorKpiPage />} />
                <Route path="/indicator/:year" element={<IndicatorKpiPage />} />
                <Route path="/indicator/:year/:orgId" element={<IndicatorKpiPage />} />
                <Route path="/spending-result" element={<SpendingResultDashboard />} />
                <Route path="/users" element={<UserManagementPage />} />
                <Route path="/duty" element={<DutyCalendar />} />
                <Route path="/duty/manage" element={<DutyManage />} />
                <Route path="/person-search" element={<PersonSearch />} />
              </Route>
            </Route>

             <Route path="/budget-ctrl-detail" element={<BudgetCtrlDetailPage />} />

             <Route element={<AppLayout onlyBudgetMenu={true} />}>
                             <Route path="/budget-ctrl-card-result/:year" element={<BudgetCtrlCardResultPage />} />
                             <Route path="/budget-ctrl-card-result/:year/:orgId" element={<BudgetCtrlCardResultPage />} />
                             <Route path="/budget-ctrl-detail" element={<BudgetCtrlDetailPage />} />
                             <Route path="/budget-ctrl-detail/:year/:orgId" element={<BudgetCtrlDetailPage />} />


              </Route>

              

              <Route path="/afdc" element={<AfdcLayout />}>
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="budget-list" element={<BudgetListPages />} />
                <Route path="import-preview" element={<ImportPreviewPage />} />
                <Route path="gf-budget" element={<GfBudgetPage />} />
                <Route path="rtarf-budget" element={<RtarfBudgetPage />} />
                <Route path="budget-control" element={<BudgetControlPage />} />
                <Route path="budget-items" element={<BudgetItemPage />} />
                <Route path="org-units" element={<OrgUnitPage />} />
                <Route path="user-org" element={<UserOrgPage />} />
                <Route path="*" element={<Navigate to="dashboard" replace />} />
              </Route>

            <Route path="*" element={<Navigate to="/login" replace />} />


          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}

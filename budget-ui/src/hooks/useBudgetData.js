// src/hooks/useBudgetData.js
import { useState, useEffect } from "react";
import axiosClient from "../config/axiosClient";

const toNum = (v) =>
  v == null ? 0 : Number(String(v).replace(/,/g, "")) || 0;

export default function useBudgetData({ year, orgId }) {
  const [state, setState] = useState({
    loading: false,
    error: "",
    budgetList: [],
    summaryRow: null,
    // ✅ เพิ่มเก็บรายชื่อหน่วยงาน ตามปี
    orgOptions: [],
  });

  useEffect(() => {
    if (!year) return; // ✅ เช็คเฉพาะ year พอ

    const fetchData = async () => {
      setState((s) => ({ ...s, loading: true, error: "" }));

      try {
        // ✅ orgId = "ALL" หรือ null ถือเป็น "ทั้งหมด"
        const isAll =
          orgId == null || orgId === "ALL" || orgId === 0 || orgId === "0";

        const url = isAll
          ? `/api/budget-control/${year}` // → ทั้งหมดของปีนั้น
          : `/api/budget-control/${year}/${orgId}`; // → เฉพาะหน่วยงาน

        const res = await axiosClient.get(url);

        const raw = res.data;
        const root = Array.isArray(raw) ? raw[0] : raw || {};
        const orgList = Array.isArray(root.org_list) ? root.org_list : [];

        console.log("orgList sample:", orgList?.[0]);

        let budgetList = [];

        if (isAll) {
          // รวม budget_list ทุกหน่วย
          budgetList = orgList.flatMap((o) =>
            Array.isArray(o.budget_list)
              ? o.budget_list.map((b) => ({
                  ...b,
                  org_id: o.org_id,
                  department_resp: o.department_resp,
                }))
              : []
          );
        } else {
          const org =
            orgList.find(
              (o) => String(o.org_id) === String(orgId)
            ) || orgList[0] || {};
          budgetList = Array.isArray(org.budget_list)
            ? org.budget_list
            : [];
        }

        // ✅ สร้าง summary แถวรวม
        const summaryRow = {
          key: "summary-row",
          isSummary: true,
          budget_code: "รวม",
          budget_name: "รวมยอดทั้งหมด",
          all_amount: toNum(root.sum_all_amount),
          pay_amount: toNum(root.sum_pay_amount),
          net_amount: toNum(root.sum_net_amount),
          req_amount: toNum(root.sum_req_amount),
          comm_amount: toNum(root.sum_comm_amount),
          expense_amount: toNum(root.sum_expense_amount),
          remain_amount: toNum(
            root.sum_remain_amount ?? root.sum_remain ?? 0
          ),
        };

        // ✅ สร้างรายการหน่วยงาน ตามปี (เฉพาะตอนดูทั้งปี)
        {/*let orgOptions = state.orgOptions;
        if (isAll) {
          orgOptions = [
          { value: "ALL", label: "ทั้งหมด" },
          ...orgList.map((o) => ({
            value: String(o.org_id),
            label: o.org_name_th || o.org_name || o.department_name,
          })),
        ];
        }*/}

        let orgOptions = state.orgOptions;
        if (isAll) {
          orgOptions = [
            { value: "ALL", label: "ทั้งหมด" },
            ...orgList.map((o) => ({
              value: String(o.org_id),
              label:
                o.department_resp ||
                o.org_name_th ||
                o.org_name ||
                o.department_name ||
                `หน่วย ${o.org_id}`,
            })),
          ];
        }



        setState({
          loading: false,
          error: "",
          budgetList,
          summaryRow,
          orgOptions,
        });
      } catch (e) {
        setState((s) => ({
          ...s,
          loading: false,
          error: e?.message || "โหลดข้อมูลไม่สำเร็จ",
          budgetList: [],
          summaryRow: null,
          // ถ้า error จะเคลียร์ options หรือใช้ของเดิมก็ได้
          orgOptions: [],
        }));
      }
    };

    fetchData();
  }, [year, orgId]);

  return state;
}

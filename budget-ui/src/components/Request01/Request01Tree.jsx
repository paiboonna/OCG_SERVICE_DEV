// src/components/Request01/Request01Tree.jsx
import React, { useMemo } from "react";
import { Tree } from "antd";

export default function Request01Tree({ data }) {
  const treeData = useMemo(() => {
    if (!Array.isArray(data)) return [];

    return data.map((y) => ({
      title: `ปีงบประมาณ ${y.budget_year} (รวม ${Number(
        y.sum_total_amount ?? 0
      ).toLocaleString()} บาท)`,
      key: `year-${y.budget_year}`,
      children: (y.plans || []).map((p) => ({
        title: `แผนงาน ${p.plan_no} : ${p.plan_name} (รวม ${Number(
          p.sum_total_amount ?? 0
        ).toLocaleString()} บาท)`,
        key: `plan-${y.budget_year}-${p.plan_no}`,
        children: (p.products || []).map((prod) => ({
          title: `ผลผลิต ${prod.product_no} : ${prod.product_name} (รวม ${Number(
            prod.sum_total_amount ?? 0
          ).toLocaleString()} บาท)`,
          key: `prod-${y.budget_year}-${p.plan_no}-${prod.product_no}`,
          children: (prod.main_activities || []).map((m) => ({
            title: `กิจกรรมหลัก ${m.main_activity_no} : ${
              m.main_activity_name
            } (รวม ${Number(m.sum_total_amount ?? 0).toLocaleString()} บาท)`,
            key: `main-${y.budget_year}-${m.main_activity_no}`,
            children: (m.sub_activities || []).map((s) => ({
              title: `กิจกรรมย่อย ${s.sub_activity_no} : ${
                s.sub_activity_name
              } (รวม ${Number(
                s.sum_total_amount ?? 0
              ).toLocaleString()} บาท)`,
              key: `sub-${y.budget_year}-${m.main_activity_no}-${s.sub_activity_no}`,
              children: (s.orgs || []).map((o) => ({
                title: `หน่วยงาน: ${o.org_name}`,
                // ⭐ ใส่ path เต็มให้ไม่ซ้ำทั้ง Tree
                key: `org-${y.budget_year}-${p.plan_no}-${prod.product_no}-${m.main_activity_no}-${s.sub_activity_no}-${o.org_id}`,
                children: (o.requests || []).map((r) => ({
                  title: `${r.name || "-"} : ${Number(
                    r.total_amount ?? 0
                  ).toLocaleString()} บาท`,
                  key: `req-${y.budget_year}-${r.budget_request_id}`,
                })),
              })),
            })),
          })),
        })),
      })),
    }));
  }, [data]);

  return <Tree treeData={treeData} defaultExpandAll />;
}

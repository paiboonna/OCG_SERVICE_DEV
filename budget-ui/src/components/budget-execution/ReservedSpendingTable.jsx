// src/components/budget-execution/ReservedSpendingTable.jsx
import React from "react";
import { Table } from "antd";

const fmt = (n) =>
  new Intl.NumberFormat("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n ?? 0);

// helper ดึง amount จาก balances ตาม doc_type
const getBalance = (row, type) => {
  if (!Array.isArray(row.balances)) return 0;
  const found = row.balances.find((b) => b.doc_type === type);
  return found ? Number(found.amount || 0) : 0;
};

export default function ReservedSpendingTable({ items }) {
  const dataSource = (items || []).map((row) => ({
    ...row,
    balancePO: getBalance(row, "PO"),
    balanceCX: getBalance(row, "CX"),
    balanceCK: getBalance(row, "CK"),
    balanceTOTAL: getBalance(row, "TOTAL"),
  }));

  const columns = [
    {
      title: "ประเภทงบ",
      dataIndex: "budget_type_name",
      key: "budget_type_name",
    },
    {
      title: "วงเงินกัน (ลบ.)",
      dataIndex: "total_budget",
      key: "total_budget",
      align: "right",
      render: (v) => fmt(v),
    },
    {
      title: "เบิกจ่ายแล้ว (ลบ.)",
      dataIndex: "spent_amount",
      key: "spent_amount",
      align: "right",
      render: (v) => fmt(v),
    },
    {
      title: "ร้อยละเบิกจ่าย",
      dataIndex: "spent_percent",
      key: "spent_percent",
      align: "right",
      render: (v) => (v != null ? `${fmt(v)} %` : "-"),
    },
    {
      title: "เหลือจ่าย (%)",
      dataIndex: "remaining_to_spend_percent",
      key: "remaining_to_spend_percent",
      align: "right",
      render: (v) => (v != null ? `${fmt(v)} %` : "-"),
    },
    {
      title: "PO (ลบ.)",
      dataIndex: "balancePO",
      key: "balancePO",
      align: "right",
      render: (v) => fmt(v),
    },
    {
      title: "CX (ลบ.)",
      dataIndex: "balanceCX",
      key: "balanceCX",
      align: "right",
      render: (v) => fmt(v),
    },
    {
      title: "CK (ลบ.)",
      dataIndex: "balanceCK",
      key: "balanceCK",
      align: "right",
      render: (v) => fmt(v),
    },
    {
      title: "รวมคงเหลือ (ลบ.)",
      dataIndex: "balanceTOTAL",
      key: "balanceTOTAL",
      align: "right",
      render: (v) => fmt(v),
    },
  ];

  return (
    <Table
      dataSource={dataSource}
      columns={columns}
      rowKey={(row) => row.id || row.budget_type_code}
      size="small"
      pagination={false}
    />
  );
}

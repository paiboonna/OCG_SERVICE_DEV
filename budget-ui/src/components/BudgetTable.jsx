import { Table, Typography, Tooltip, Checkbox } from "antd";
import { useMemo, useState } from "react";
import { fmt, toNum } from "../utils/number";

const { Text } = Typography;

const COLORS = {
  req: "#1890ff", // ขอใช้
  comm: "#fa8c16", // ผูกพัน
  expense: "#52c41a", // เบิกจ่าย
  remain: "#13c2c2", // คงเหลือ
};

export default function BudgetTable({
  loading,
  data, // array ของแถวที่กรองแล้ว (ไม่รวม summary)
  summaryRow, // object แถวสรุป (หรือ null)
  current,
  pageSize,
  setCurrent,
}) {
  const [visibleCols, setVisibleCols] = useState({
    all_amount: false, // default ซ่อนคอลัมน์ "จัดสรร"
  });

  // หน้าแรกแทรกสรุปไว้บนสุด
  const dataSource = useMemo(() => {
    const rows = (data || []).map((x, i) => ({ ...x, key: x.budget_code ?? i }));
    if (current === 1 && summaryRow) return [summaryRow, ...rows];
    return rows;
  }, [data, current, summaryRow]);

  const baseColumns = [
    {
      title: "ลำดับ",
      key: "index",
      width: 60,
      align: "center",
      render: (_, row, idx) => {
        if (row.isSummary) return <b style={{ fontSize: 12 }}></b>;
        const base = (current - 1) * pageSize;
        const offset = current === 1 && summaryRow ? idx - 1 : idx;
        return <span style={{ fontSize: 12 }}>{base + offset + 1}</span>;
      },
    },
    {
      title: "รหัสงบประมาณ",
      dataIndex: "budget_code",
      key: "budget_code",
      width: 165,
      render: (v, row) =>
        row.isSummary ? (
          <b style={{ fontSize: 12 }}></b>
        ) : (
          <Text code style={{ fontSize: 12 }}>
            {v}
          </Text>
        ),
    },
    {
      title: "ชื่อรายการ",
      dataIndex: "budget_name",
      key: "budget_name",
      width: 250,
      ellipsis: true,
      render: (v, row) =>
        row.isSummary ? (
          <b style={{ fontSize: 12 }}>{v}</b>
        ) : (
          <Text style={{ fontSize: 12 }}>{v}</Text>
        ),
    },
    {
      title: "จัดสรร",
      dataIndex: "all_amount",
      key: "all_amount",
      align: "right",
      render: (v, row) =>
        row.isSummary ? (
          <b style={{ fontSize: 12, color: "#595959" }}>{fmt(v)}</b>
        ) : (
          <Text className="col-small" style={{ color: "#595959" }}>
            {fmt(toNum(v))}
          </Text>
        ),
    },
    {
      title: "สั่งจ่าย",
      dataIndex: "pay_amount",
      key: "pay_amount",
      align: "right",
      render: (v, row) =>
        row.isSummary ? (
          <b style={{ fontSize: 12 }}>{fmt(v)}</b>
        ) : (
          <Text className="col-small">{fmt(toNum(v))}</Text>
        ),
    },
    {
      title: "สุทธิ",
      dataIndex: "net_amount",
      key: "net_amount",
      align: "right",
      render: (v, row) => {
        const displayFmt = (val) => (toNum(val) === 0 ? "-" : fmt(toNum(val)));

        if (row.isSummary) {
          return <b style={{ fontSize: 12 }}>{fmt(v)}</b>;
        }

        const transferOut = toNum(row.transfer_out);
        const transferIn = toNum(row.transfer_in);
        const returnAmount = toNum(row.return_amount);

        const tooltipContent = (
          <div style={{ minWidth: 200 }}>
            <div>🔻 โอนลด: {displayFmt(transferOut)}</div>
            <div>🔺 โอนเพิ่ม: {displayFmt(transferIn)}</div>
            <div>↩️ ส่งคืน: {displayFmt(returnAmount)}</div>
          </div>
        );

        return (
          <Tooltip title={tooltipContent} placement="topRight">
            <Text className="col-small" style={{ cursor: "pointer" }}>
              {fmt(toNum(v))}
            </Text>
          </Tooltip>
        );
      },
    },
    {
      title: "ขอใช้",
      dataIndex: "req_amount",
      key: "req_amount",
      align: "right",
      render: (v, row) =>
        row.isSummary ? (
          <b style={{ fontSize: 12, color: COLORS.req }}>{fmt(v)}</b>
        ) : (
          <Text className="col-small" style={{ color: COLORS.req }}>
            {fmt(toNum(v))}
          </Text>
        ),
    },
    {
      title: "ผูกพัน",
      dataIndex: "comm_amount",
      key: "comm_amount",
      align: "right",
      render: (v, row) =>
        row.isSummary ? (
          <b style={{ fontSize: 12, color: COLORS.comm }}>{fmt(v)}</b>
        ) : (
          <Text className="col-small" style={{ color: COLORS.comm }}>
            {fmt(toNum(v))}
          </Text>
        ),
    },
    {
      title: "เบิกจ่าย",
      dataIndex: "expense_amount",
      key: "expense_amount",
      align: "right",
      render: (v, row) =>
        row.isSummary ? (
          <b style={{ fontSize: 12, color: COLORS.expense }}>{fmt(v)}</b>
        ) : (
          <Text className="col-small" style={{ color: COLORS.expense }}>
            {fmt(toNum(v))}
          </Text>
        ),
    },
    {
      title: "คงเหลือ(สั่งจ่าย)",
      dataIndex: "remain_amount",
      key: "remain_amount",
      align: "right",
      render: (v, row) =>
        row.isSummary ? (
          <b style={{ fontSize: 12, color: COLORS.remain }}>{fmt(v)}</b>
        ) : (
          <Text className="col-small" style={{ color: COLORS.remain }}>
            {fmt(toNum(v))}
          </Text>
        ),
    },
  ];

  const columns = useMemo(() => {
    return baseColumns.filter((col) => {
      if (col.key === "all_amount") return visibleCols.all_amount;
      return true;
    });
  }, [visibleCols]);

  return (
    <>
      
        <div
          style={{
            marginBottom: 8,
            display: "flex",
            justifyContent: "flex-end", // 👉 ดันไปขวา
          }}
        >
        <Checkbox
            checked={visibleCols.all_amount}
            onChange={(e) =>
              setVisibleCols((prev) => ({
                ...prev,
                all_amount: e.target.checked,
              }))
            }
          >
            แสดงคอลัมน์ "จัดสรร"
          </Checkbox>
        </div>

      <Table
        size="middle"
        bordered
        loading={loading}
        dataSource={dataSource}
        columns={columns}
        rowKey={(r) => r.key || r.budget_code}
        rowClassName={(row) => (row.isSummary ? "summary-row" : "")}
        onChange={(pg) => setCurrent(pg.current)}
        pagination={{
          current,
          pageSize,
          showSizeChanger: false,
          total: dataSource.length,
          showTotal: (t, range) => `${range[0]}-${range[1]} จาก ${t} รายการ`,
        }}
        // scroll={{ x: 1200 }}
      />
    </>
  );
}
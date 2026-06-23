import React, { useMemo, useState } from "react";
import { Button, Checkbox, Space, Table, Tooltip, Tag } from "antd";
import {
  PlusSquareOutlined,
  MinusSquareOutlined,
} from "@ant-design/icons";
import {
  collectAllKeys,
  formatBudgetCode,
  isCode99,
  money,
} from "./budgetCtrlCard.utils";

const numberFields = [
  "total_allocate",
  "pay",
  "trans_in",
  "trans_out",
  "send_back",
  "net",
  "request",
  "ch",
  "withdraw",
  "withdraw_over",
  "withdraw_net",
  "total_net",
];

const emptySummary = () =>
  numberFields.reduce((acc, field) => {
    acc[field] = 0;
    return acc;
  }, {});

export default function BudgetCtrlCardTable({
  loading = false,
  treeData = [],
  summary = {},
  expandedRowKeys = [],
  setExpandedRowKeys = () => {},
  showTransferCols = false,
  setShowTransferCols = () => {},
}) {
  const [showItemRows, setShowItemRows] = useState(true);
  const [showOnlyCode99, setShowOnlyCode99] = useState(false);
  const [showOnlyReturn, setShowOnlyReturn] = useState(false);

  const displayTreeData = useMemo(() => {
    const removeItemRows = (rows = []) =>
      rows
        .map((row) => {
          if (!row.children?.length) return row;

          const children = removeItemRows(
            row.children.filter((child) => child.level !== "รายการ")
          );

          return {
            ...row,
            children,
          };
        })
        .filter(Boolean);

    const filterItemRows = (rows = []) =>
      rows
        .map((row) => {
          if (row.level === "รายการ") {
            const matchCode99 = isCode99(row.running_no || row.code);
            const matchReturn = Number(row.send_back || 0) > 0;

            const passCode99 = !showOnlyCode99 || matchCode99;
            const passReturn = !showOnlyReturn || matchReturn;

            return passCode99 && passReturn ? { ...row } : null;
          }

          const children = filterItemRows(row.children || []);

          if (children.length > 0) {
            return {
              ...row,
              children,
            };
          }

          return null;
        })
        .filter(Boolean);

    if (showOnlyCode99 || showOnlyReturn) {
      return filterItemRows(treeData);
    }

    if (!showItemRows) {
      return removeItemRows(treeData);
    }

    return treeData;
  }, [treeData, showItemRows, showOnlyCode99, showOnlyReturn]);

  const displaySummary = useMemo(() => {
    if (!showOnlyCode99 && !showOnlyReturn) {
      return summary || {};
    }

    const result = emptySummary();

    const walk = (rows = []) => {
      rows.forEach((row) => {
        if (row.level === "รายการ" && row.running_no) {
          numberFields.forEach((field) => {
            result[field] += Number(row[field] || 0);
          });
        }

        if (row.children?.length) {
          walk(row.children);
        }
      });
    };

    walk(displayTreeData);
    return result;
  }, [displayTreeData, showOnlyCode99, showOnlyReturn, summary]);

  const columns = useMemo(() => {
    const baseColumns = [
      {
        title: (
          <Space size={4}>
            <span>รายการ</span>
            <Button
              size="small"
              type="text"
              title="ขยายทั้งหมด"
              icon={<PlusSquareOutlined />}
              onClick={() => setExpandedRowKeys(collectAllKeys(displayTreeData))}
            />
            <Button
              size="small"
              type="text"
              title="ย่อทั้งหมด"
              icon={<MinusSquareOutlined />}
              onClick={() => setExpandedRowKeys([])}
            />
          </Space>
        ),
        dataIndex: "name",
        width: 420,
        fixed: "left",
        render: (text, row) => {
          if (row.level === "รายการ") {
            const code = row.running_no || row.code;
            const is99 = isCode99(code);
            const hasReturn = Number(row.send_back || 0) > 0;

            return (
              <div className="bc-item-row">
                <div className="bc-item-code">
                  {formatBudgetCode(code)}
                  {is99 && (
                    <Tag color="orange" style={{ marginLeft: 6 }}>
                      99
                    </Tag>
                  )}
                  {hasReturn && (
                    <Tag color="red" style={{ marginLeft: 4 }}>
                      ส่งคืน
                    </Tag>
                  )}
                </div>

                <Tooltip title={text}>
                  <div className="bc-item-name">- {text || "-"}</div>
                </Tooltip>
              </div>
            );
          }

          const label = row.code ? `${row.code} ${text || ""}` : text || "-";

          return (
            <div className="bc-tree-label" title={label}>
              <b>{row.level ? `${row.level}: ` : ""}</b>
              {label}
            </div>
          );
        },
      },
    ];

    const transferColumns = showTransferCols
      ? [
          {
            title: "จัดสรร",
            dataIndex: "total_allocate",
            align: "right",
            width: 120,
            render: money,
          },
          {
            title: "สั่งจ่าย",
            dataIndex: "pay",
            align: "right",
            width: 120,
            render: money,
          },
          {
            title: "โอนเพิ่ม",
            dataIndex: "trans_in",
            align: "right",
            width: 120,
            render: money,
          },
          {
            title: "โอนลด",
            dataIndex: "trans_out",
            align: "right",
            width: 120,
            render: money,
          },
          {
            title: "ส่งคืน",
            dataIndex: "send_back",
            align: "right",
            width: 120,
            render: money,
          },
        ]
      : [];

    const amountColumns = [
      {
        title: "เงินประจำงวดสุทธิ",
        dataIndex: "net",
        align: "right",
        width: 135,
        render: money,
      },
      {
        title: "ขอใช้",
        dataIndex: "request",
        align: "right",
        width: 120,
        render: money,
      },
      {
        title: "ผูกพัน",
        dataIndex: "ch",
        align: "right",
        width: 120,
        render: money,
      },
      {
        title: "เบิกสุทธิ",
        dataIndex: "withdraw_net",
        align: "right",
        width: 120,
        render: money,
      },
      {
        title: "เงินประจำงวดคงเหลือ",
        dataIndex: "total_net",
        align: "right",
        width: 145,
        render: money,
      },
    ];

    return [...baseColumns, ...transferColumns, ...amountColumns];
  }, [showTransferCols, displayTreeData, setExpandedRowKeys]);

  const summaryTitle = useMemo(() => {
    if (showOnlyCode99 && showOnlyReturn) {
      return "รวมเฉพาะรหัส 99 และรายการที่ส่งคืน";
    }

    if (showOnlyCode99) return "รวมเฉพาะรหัส 99";
    if (showOnlyReturn) return "รวมเฉพาะรายการที่ส่งคืน";

    return "รวมทั้งหมด";
  }, [showOnlyCode99, showOnlyReturn]);

  return (
    <>
      <style>{`
        .budget-ctrl-card-table .ant-table-row-indent {
          width: 10px !important;
          padding-left: 0 !important;
        }

        .budget-ctrl-card-table .ant-table-cell {
          font-size: 12px;
        }

        .budget-ctrl-card-table .ant-table-thead > tr > th {
          font-size: 12px;
          text-align: center !important;
          padding: 6px 8px !important;
        }

        .budget-ctrl-card-table .ant-table-tbody > tr > td {
          padding: 5px 8px !important;
        }

        .budget-ctrl-card-table .ant-table-row-level-0 > td:first-child {
          padding-left: 6px !important;
          font-weight: 700;
          background: #f0f7ff;
        }

        .budget-ctrl-card-table .ant-table-row-level-1 > td:first-child {
          padding-left: 14px !important;
          font-weight: 600;
          background: #fafafa;
        }

        .budget-ctrl-card-table .ant-table-row-level-2 > td:first-child {
          padding-left: 22px !important;
          font-weight: 600;
        }

        .budget-ctrl-card-table .ant-table-row-level-3 > td:first-child {
          padding-left: 30px !important;
        }

        .budget-ctrl-card-table .ant-table-row-level-4 > td:first-child {
          padding-left: 38px !important;
        }

        .budget-ctrl-card-table .ant-table-row-level-5 > td:first-child {
          padding-left: 46px !important;
        }

        .bc-item-row {
          line-height: 1.35;
        }

        .bc-item-code {
          color: #666;
          font-size: 11px;
          white-space: nowrap;
        }

        .bc-item-name {
          display: -webkit-box;
          -webkit-line-clamp: 1;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }

        .bc-tree-label {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .bc-row-return > td {
          background: #fff1f0 !important;
        }

        .bc-row-code99 > td {
          background: #fff7e6 !important;
        }

        .bc-row-code99.bc-row-return > td {
          background: #fff2e8 !important;
        }
      `}</style>

      <div
        style={{
          marginBottom: 12,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <Space wrap>
          <Checkbox
            checked={showItemRows}
            disabled={showOnlyCode99 || showOnlyReturn}
            onChange={(e) => setShowItemRows(e.target.checked)}
          >
            แสดงรายการงบประมาณ
          </Checkbox>

          <Checkbox
            checked={showOnlyCode99}
            onChange={(e) => {
              const checked = e.target.checked;
              setShowOnlyCode99(checked);
              if (checked) {
                setShowItemRows(true);
                setExpandedRowKeys(collectAllKeys(displayTreeData));
              }
            }}
          >
            แสดงเฉพาะรหัส 99
          </Checkbox>

          <Checkbox
            checked={showOnlyReturn}
            onChange={(e) => {
              const checked = e.target.checked;
              setShowOnlyReturn(checked);

              if (checked) {
                setShowItemRows(true);
                setShowTransferCols(true);
                setExpandedRowKeys(collectAllKeys(displayTreeData));
              }
            }}
          >
            แสดงเฉพาะรายการที่ส่งคืน
          </Checkbox>
        </Space>

        <Checkbox
          checked={showTransferCols}
          onChange={(e) => setShowTransferCols(e.target.checked)}
        >
          แสดง จัดสรร/สั่งจ่าย/โอนเพิ่ม/โอนลด/ส่งคืน
        </Checkbox>
      </div>

      <Table
        className="budget-ctrl-card-table"
        rowKey="key"
        loading={loading}
        columns={columns}
        dataSource={displayTreeData}
        bordered
        size="small"
        tableLayout="fixed"
        rowClassName={(row) => {
          if (row.level !== "รายการ") return "";

          const classes = [];

          if (isCode99(row.running_no || row.code)) {
            classes.push("bc-row-code99");
          }

          if (Number(row.send_back || 0) > 0) {
            classes.push("bc-row-return");
          }

          return classes.join(" ");
        }}
        expandable={{
          expandedRowKeys,
          onExpandedRowsChange: (keys) => setExpandedRowKeys(keys),
          indentSize: 18,
        }}
        scroll={{ x: 1100, y: "calc(100vh - 360px)" }}
        pagination={{
          defaultPageSize: 50,
          showSizeChanger: true,
          pageSizeOptions: [50, 100, 200, 500],
          position: ["topRight"],
          showTotal: (total) => `ทั้งหมด ${total} รายการ`,
        }}
        summary={() => (
          <Table.Summary fixed="top">
            <Table.Summary.Row
              style={{
                background:
                  showOnlyCode99 || showOnlyReturn ? "#fff7e6" : "#e6f4ff",
                fontWeight: 700,
              }}
            >
              {columns.map((col, index) => {
                if (index === 0) {
                  return (
                    <Table.Summary.Cell key={index} index={index}>
                      {summaryTitle}
                    </Table.Summary.Cell>
                  );
                }

                const field = col.dataIndex;

                return (
                  <Table.Summary.Cell key={index} index={index} align="right">
                    {field ? money(displaySummary?.[field]) : ""}
                  </Table.Summary.Cell>
                );
              })}
            </Table.Summary.Row>
          </Table.Summary>
        )}
      />
    </>
  );
}
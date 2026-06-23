import React from "react";
import {
  Avatar,
  Button,
  Card,
  Col,
  Divider,
  Empty,
  Input,
  Row,
  Space,
  Spin,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import {
  CheckCircleOutlined,
  CloudSyncOutlined,
  DatabaseOutlined,
  FileSearchOutlined,
  MessageOutlined,
  PoweroffOutlined,
  SafetyCertificateOutlined,
  UploadOutlined,
  WarningOutlined,
} from "@ant-design/icons";

const { Text, Title } = Typography;

const providerDisplayNames = {
  openai: "OPENAI",
  thaillm: "THAILLM",
  anthropic: "ANTHROPIC",
};

function documentDetailText(doc, formatDate) {
  if (doc.error) return `อ่านไม่ได้: ${doc.error}`;

  const parts = [`แก้ไขล่าสุด ${formatDate(doc.modifiedAt)}`];
  if (doc.ocrUsed) {
    const confidence =
      typeof doc.ocrConfidence === "number"
        ? `, confidence ${Math.round(doc.ocrConfidence)}%`
        : "";
    const pages = doc.ocrProcessedPages
      ? `, ${doc.ocrProcessedPages}/${doc.ocrPageCount || doc.ocrProcessedPages} หน้า`
      : "";
    parts.push(`OCR: ${doc.ocrType || "image"}${confidence}${pages}`);
  }

  return parts.join(" • ");
}

export default function BudgetAiSidebar({
  apiBase,
  loadingStatus,
  readyProviders,
  status,
  togglingProvider,
  toggleProvider,
  fileInputRef,
  uploadDocuments,
  uploadFolder,
  setUploadFolder,
  reloadDocuments,
  uploadingDocuments,
  folder,
  setFolder,
  visibleDocuments,
  formatDate,
}) {
  return (
    <Col xs={24} lg={7} xl={6}>
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <Card bordered className="ai-sidebar-card" style={{ borderRadius: 8 }}>
          <Space direction="vertical" size={12} style={{ width: "100%" }}>
            <div>
              <Title level={5} style={{ margin: 0 }}>
                สถานะ Budget AI
              </Title>
              <Text type="secondary">เชื่อมต่อที่ {apiBase}</Text>
            </div>

            {loadingStatus ? (
              <Space>
                <Spin size="small" />
                <Text type="secondary">กำลังโหลดสถานะ...</Text>
              </Space>
            ) : (
              <>
                <Space align="start">
                  <Avatar
                    icon={readyProviders.length ? <CheckCircleOutlined /> : <WarningOutlined />}
                    style={{
                      background: readyProviders.length ? "#f6ffed" : "#fff7e6",
                      color: readyProviders.length ? "#237804" : "#ad6800",
                    }}
                  />
                  <div>
                    <Text strong>
                      {readyProviders.length ? `พร้อมใช้ ${readyProviders.length} ช่องทาง` : "ยังไม่มี LLM API key"}
                    </Text>
                    <Text type="secondary" style={{ display: "block", fontSize: 12 }}>
                      โหลดล่าสุด {formatDate(status?.loadedAt)}
                    </Text>
                  </div>
                </Space>

                <Space className="ai-provider-buttons" wrap size={[4, 4]} style={{ width: "100%" }}>
                  {(status?.providers || []).map((item) => (
                    <Tooltip
                      key={item.id}
                      title={
                        item.enabled
                          ? `Disable ${providerDisplayNames[item.id] || item.label}`
                          : `Enable ${providerDisplayNames[item.id] || item.label}`
                      }
                    >
                      <Button
                        size="small"
                        type={item.enabled ? "primary" : "default"}
                        icon={item.enabled ? <CheckCircleOutlined /> : <PoweroffOutlined />}
                        loading={togglingProvider === item.id}
                        onClick={() => toggleProvider(item.id, !item.enabled)}
                        aria-label={
                          item.enabled
                            ? `Disable ${providerDisplayNames[item.id] || item.label}`
                            : `Enable ${providerDisplayNames[item.id] || item.label}`
                        }
                        style={{
                          height: 22,
                          paddingInline: 6,
                          fontSize: 10,
                          lineHeight: "20px",
                          whiteSpace: "nowrap",
                          borderColor: item.enabled && item.ready ? "#52c41a" : undefined,
                          color: item.enabled && item.ready ? "#237804" : undefined,
                          background: item.enabled && item.ready ? "#f6ffed" : undefined,
                        }}
                      >
                        {providerDisplayNames[item.id] || item.label}
                      </Button>
                    </Tooltip>
                  ))}
                </Space>

                <Divider style={{ margin: "4px 0" }} />

                <Row gutter={[8, 8]}>
                  <Col span={12}>
                    <Card size="small" styles={{ body: { padding: 10 } }}>
                      <Space>
                        <DatabaseOutlined style={{ color: "#0f62fe" }} />
                        <div>
                          <Text strong>{status?.documentCount || 0}</Text>
                          <Text type="secondary" style={{ display: "block", fontSize: 12 }}>
                            เอกสาร
                          </Text>
                        </div>
                      </Space>
                    </Card>
                  </Col>
                  <Col span={12}>
                    <Card size="small" styles={{ body: { padding: 10 } }}>
                      <Space>
                        <FileSearchOutlined style={{ color: "#0f62fe" }} />
                        <div>
                          <Text strong>{status?.chunkCount || 0}</Text>
                          <Text type="secondary" style={{ display: "block", fontSize: 12 }}>
                            ส่วนข้อมูล
                          </Text>
                        </div>
                      </Space>
                    </Card>
                  </Col>
                </Row>
              </>
            )}
          </Space>
        </Card>

        <Card bordered className="ai-sidebar-card" style={{ borderRadius: 8 }}>
          <Title level={5} style={{ marginTop: 0 }}>
            หมวดเอกสาร
          </Title>
          <Space direction="vertical" size={10} style={{ width: "100%", marginBottom: 10 }}>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.md,.csv,.json,.pdf,.xlsx,.xls,.doc,.docx,.jpg,.jpeg,.png,.tif,.tiff,.webp"
              onChange={uploadDocuments}
              style={{ display: "none" }}
            />

                <Input
                  addonBefore="Folder"
                  value={uploadFolder}
                  onChange={(event) => setUploadFolder(event.target.value)}
                  placeholder="general หรือ folder/subfolder"
                  allowClear
                />

                <Row gutter={8}>
                  <Col span={12}>
                    <Button block icon={<CloudSyncOutlined />} onClick={reloadDocuments}>
                      โหลดเอกสารใหม่
                    </Button>
                  </Col>
                  <Col span={12}>
                    <Button
                      block
                      type="primary"
                      icon={<UploadOutlined />}
                      loading={uploadingDocuments}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Upload file
                    </Button>
                  </Col>
                </Row>
          </Space>
          <Space wrap>
            {(status?.folders || []).length ? (
              status.folders.map((name) => (
                <Tag
                  key={name}
                  color={folder === name ? "blue" : "default"}
                  style={{ cursor: "pointer" }}
                  onClick={() => setFolder(name)}
                >
                  {name}
                </Tag>
              ))
            ) : (
              <Text type="secondary">ยังไม่พบโฟลเดอร์เอกสาร</Text>
            )}
          </Space>
        </Card>

        <Card bordered className="ai-sidebar-card" style={{ borderRadius: 8 }}>
          <Title level={5} style={{ marginTop: 0 }}>
            เอกสารที่อ่านได้
          </Title>
          <div
            style={{
              maxHeight: 280,
              overflowY: "auto",
              paddingRight: 4,
            }}
          >
            <Space direction="vertical" size={10} style={{ width: "100%" }}>
              {visibleDocuments.map((doc) => (
                <div
                  key={doc.id}
                  style={{
                    paddingBottom: 10,
                    borderBottom: "1px solid #f0f0f0",
                  }}
                >
                  <Space align="start">
                    <FileSearchOutlined style={{ color: doc.error ? "#ad6800" : "#0f62fe", marginTop: 3 }} />
                    <div>
                      <Text strong style={{ wordBreak: "break-word" }}>
                        {doc.relativePath}
                      </Text>
                      <Text type="secondary" style={{ display: "block", fontSize: 12 }}>
                        {documentDetailText(doc, formatDate)}
                      </Text>
                    </div>
                  </Space>
                </div>
              ))}
              {!visibleDocuments.length ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ยังไม่มีเอกสารในหมวดนี้" />
              ) : null}
            </Space>
          </div>
        </Card>

        <Card bordered className="ai-sidebar-card" style={{ borderRadius: 8 }}>
          <Space direction="vertical" size={10}>
            <Space>
              <SafetyCertificateOutlined style={{ color: "#237804" }} />
              <Text strong>ขอบเขตคำตอบ</Text>
            </Space>
            <Space align="start">
              <MessageOutlined style={{ color: "#0f62fe", marginTop: 4 }} />
              <Text>
                AI จะตอบจากบริบทเอกสารที่ค้นพบเป็นหลัก และแสดง source เพื่อให้ตรวจสอบย้อนหลังได้
              </Text>
            </Space>
          </Space>
        </Card>
      </Space>
    </Col>
  );
}

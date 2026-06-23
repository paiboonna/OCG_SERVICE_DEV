// src/components/userManagement/UserFormModal.jsx
import React, { useEffect } from "react";
import { Modal, Form, Input, Select, Switch, Row, Col, Segmented } from "antd";

export default function UserFormModal({
  open,
  mode,
  initialValues,
  rolesOptions = [],
  unitOptions = [],
  onCancel,
  onSubmit,
}) {
  const [form] = Form.useForm();
  const authType = Form.useWatch("authType", form);

  useEffect(() => {
    if (open) {
      form.setFieldsValue({
        personId: initialValues?.personId || "",
        username: initialValues?.username || "",
        fullName: initialValues?.fullName || "",
        authType: initialValues?.authType || "EXTERNAL",
        role: initialValues?.role || "USER",
        unitGroupCode: initialValues?.unitGroupCode || "",
        active: initialValues?.active !== false,
      });
    } else {
      form.resetFields();
    }
  }, [open, initialValues, form]);

  const handleFinish = (values) => {
    onSubmit({
      ...values,
      unitGroupCode: values.unitGroupCode || "",
    });
  };

  return (
    <Modal
      open={open}
      title={mode === "create" ? "เพิ่มผู้ใช้งานใหม่" : "แก้ไขผู้ใช้งาน"}
      onCancel={onCancel}
      onOk={() => form.submit()}
      okText={mode === "create" ? "เพิ่มผู้ใช้งาน" : "บันทึก"}
      cancelText="ยกเลิก"
      destroyOnClose
      width={720}
    >
      <Form form={form} layout="vertical" onFinish={handleFinish}>
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item
              label="personId"
              name="personId"
              rules={[{ required: true, message: "กรุณาระบุ personId" }]}
            >
              <Input placeholder="เช่น 1333900208" disabled={mode === "edit"} />
            </Form.Item>
          </Col>

          <Col xs={24} md={12}>
            <Form.Item
              label="username"
              name="username"
              rules={[{ required: true, message: "กรุณาระบุ username" }]}
            >
              <Input placeholder="เช่น chatchan.kob" disabled={mode === "edit"} />
            </Form.Item>
          </Col>

          <Col xs={24} md={12}>
            <Form.Item
              label="ชื่อผู้ใช้งาน"
              name="fullName"
              rules={[{ required: true, message: "กรุณาระบุชื่อผู้ใช้งาน" }]}
            >
              <Input placeholder="เช่น ไพบูลย์ นาคำ" />
            </Form.Item>
          </Col>

          <Col xs={24} md={12}>
            <Form.Item
              label="Auth"
              name="authType"
              rules={[{ required: true, message: "กรุณาเลือกชนิดการยืนยันตัวตน" }]}
            >
              <Segmented
                block
                options={[
                  { label: "ภายนอก", value: "EXTERNAL" },
                  { label: "Local", value: "LOCAL" },
                ]}
              />
            </Form.Item>
          </Col>

          {authType === "LOCAL" && (
            <Col xs={24} md={12}>
              <Form.Item
                label="รหัสผ่าน Local"
                name="password"
                rules={[
                  {
                    required: mode === "create",
                    message: "กรุณาระบุรหัสผ่านสำหรับผู้ใช้ Local",
                  },
                ]}
              >
                <Input.Password placeholder={mode === "edit" ? "เว้นว่างถ้าไม่เปลี่ยนรหัสผ่าน" : "รหัสผ่าน"} />
              </Form.Item>
            </Col>
          )}

          <Col xs={24} md={12}>
            <Form.Item
              label="สิทธิ์ (Role)"
              name="role"
              rules={[{ required: true, message: "กรุณาเลือก Role" }]}
            >
              <Select
                placeholder="เลือกสิทธิ์"
                options={rolesOptions}
              />
            </Form.Item>
          </Col>

          <Col xs={24} md={12}>
            <Form.Item label="หน่วย/กอง (เลือกจากรายการ)">
              <Select
                showSearch
                allowClear
                placeholder="ค้นหาหน่วยงาน"
                options={unitOptions}
                optionFilterProp="label"
                onChange={(value) => {
                  form.setFieldsValue({
                    unitGroupCode: value || "",
                  });
                }}
                filterOption={(input, option) =>
                  String(option?.label || "")
                    .toLowerCase()
                    .includes(input.toLowerCase())
                }
              />
            </Form.Item>
          </Col>

          <Col xs={24} md={12}>
            <Form.Item
              label="รหัสหน่วยผู้ใช้ (unitGroupCode)"
              name="unitGroupCode"
            >
              <Input placeholder="พิมพ์รหัสเองได้ เช่น 61600007" />
            </Form.Item>
          </Col>

          <Col xs={24} md={12}>
            <Form.Item
              label="สถานะใช้งาน"
              name="active"
              valuePropName="checked"
            >
              <Switch checkedChildren="Active" unCheckedChildren="Inactive" />
            </Form.Item>
          </Col>
        </Row>
      </Form>
    </Modal>
  );
}

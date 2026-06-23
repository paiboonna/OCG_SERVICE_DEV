import React from "react";
import { Input } from "antd";

export default function FilterBarSection({ keyword, setKeyword }) {
  return (
    <div
      style={{
        background: "#fafafa",
        padding: 16,
        borderRadius: 8,
        marginTop: 8,
      }}
    >
      <Input.Search
        placeholder="ค้นหาตามคำค้น"
        value={keyword}
        onChange={(event) => setKeyword(event.target.value)}
        allowClear
        style={{ maxWidth: 520 }}
      />
    </div>
  );
}

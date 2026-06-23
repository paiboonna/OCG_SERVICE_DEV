// src/components/Request01/useRequest01.js
import { useState, useEffect } from "react";
import axiosClient from "../../config/axiosClient";

export default function useRequest01({ year }) {
  const [state, setState] = useState({
    loading: false,
    error: "",
    data: [],
  });

  useEffect(() => {
    if (!year) return;

    const fetchData = async () => {
      setState((s) => ({ ...s, loading: true, error: "" }));

      try {
        // ✅ ดึงข้อมูลทั้งปี (ทุกหน่วยงาน) จาก API
        const url = `/api/request01/${year}`;
        const res = await axiosClient.get(url);

        setState({
          loading: false,
          error: "",
          data: Array.isArray(res.data) ? res.data : [],
        });
      } catch (err) {
        console.error(err);
        setState({
          loading: false,
          error: err?.message || "โหลดข้อมูลไม่สำเร็จ",
          data: [],
        });
      }
    };

    fetchData();
  }, [year]);

  return state;
}

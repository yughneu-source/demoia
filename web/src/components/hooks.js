import { useCallback, useEffect, useRef, useState } from 'react';
import http from '../api/http';

// 通用分页表格数据钩子
export function useTable(url, initialParams = {}) {
  const [data, setData] = useState({ rows: [], total: 0 });
  const [loading, setLoading] = useState(false);
  const [params, setParams] = useState({ page: 1, pageSize: 20, ...initialParams });
  const paramsRef = useRef(params);
  paramsRef.current = params;

  const load = useCallback(async (override) => {
    const p = { ...paramsRef.current, ...override };
    if (override) setParams(p);
    setLoading(true);
    try {
      setData(await http.get(url, { params: p }));
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => { load(); }, [load]);

  const pagination = {
    current: params.page,
    pageSize: params.pageSize,
    total: data.total,
    showSizeChanger: true,
    showTotal: (t) => `共 ${t} 条`,
    onChange: (page, pageSize) => load({ page, pageSize }),
  };
  return { data, loading, params, load, pagination, search: (vals) => load({ ...vals, page: 1 }) };
}

// 基础资料缓存(仓库/账户/分类等下拉)
export function useOptions(url) {
  const [options, setOptions] = useState([]);
  const reload = useCallback(() => { http.get(url).then(setOptions); }, [url]);
  useEffect(() => { reload(); }, [reload]);
  return [options, reload];
}

export const fmtMoney = (n) => `¥${Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const LEVELS = { retail: '零售客户', wholesale: '批发客户', vip: '大客户' };
export const PRICE_FIELD = { retail: 'retail_price', wholesale: 'wholesale_price', vip: 'vip_price' };
export const ROLES = { admin: '老板(管理员)', manager: '店长', clerk: '店员' };
export const ACCOUNT_TYPES = { cash: '现金', wechat: '微信', alipay: '支付宝', bank: '银行' };
export const BIZ_TYPES = {
  sale: '销售出库', sale_return: '销售退货', purchase: '采购入库', purchase_return: '采购退货',
  transfer_in: '调拨入库', transfer_out: '调拨出库', stocktake: '盘点调整', void: '作废冲销',
};

import { Router } from 'express';
import { db, tx, genNo, logOp } from '../db.js';
import { permRequired } from '../auth.js';
import { createBizOrder } from './orders.js';

const r = Router();

// 欠货登记: 客户要货但当前缺货, 先记欠货, 到货后交货核销
r.post('/', permRequired('sale'), (req, res) => {
  const { customer_id, items, remark = '' } = req.body || {};
  if (!customer_id) return res.status(400).json({ message: '请选择客户' });
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ message: '请添加欠货明细' });
  const result = tx(() => {
    const no = genNo('backorder');
    const ins = db.prepare('INSERT INTO backorders (backorder_no, customer_id, product_id, sku_id, qty, price, user_id, remark) VALUES (?,?,?,?,?,?,?,?)');
    for (const it of items) {
      const qty = Number(it.qty);
      if (!it.sku_id || !qty || qty <= 0) throw Object.assign(new Error('欠货数量必须大于0'), { status: 400 });
      const sku = db.prepare('SELECT product_id FROM product_skus WHERE id=?').get(it.sku_id);
      if (!sku) throw Object.assign(new Error('SKU不存在'), { status: 400 });
      ins.run(no, customer_id, sku.product_id, it.sku_id, qty, Number(it.price) || 0, req.user.id, remark);
    }
    return { backorder_no: no };
  });
  logOp(req.user.id, '欠货登记', result.backorder_no);
  res.json(result);
});

// 欠货列表(按行) + 汇总
r.get('/', permRequired('sale'), (req, res) => {
  const { keyword = '', customer_id, status, page = 1, pageSize = 20 } = req.query;
  const conds = [];
  const args = [];
  if (keyword) { conds.push('(b.backorder_no LIKE ? OR c.name LIKE ? OR p.name LIKE ? OR p.code LIKE ?)'); args.push(...Array(4).fill(`%${keyword}%`)); }
  if (customer_id) { conds.push('b.customer_id=?'); args.push(customer_id); }
  if (status !== undefined && status !== '') { conds.push('b.status=?'); args.push(status); }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const base = `FROM backorders b JOIN customers c ON c.id=b.customer_id JOIN products p ON p.id=b.product_id
    JOIN product_skus k ON k.id=b.sku_id JOIN users u ON u.id=b.user_id ${where}`;
  const total = db.prepare(`SELECT COUNT(*) c ${base}`).get(...args).c;
  const pendingQty = db.prepare(`SELECT COALESCE(SUM(CASE WHEN b.status=1 THEN b.qty END),0) s ${base}`).get(...args).s;
  const rows = db.prepare(`SELECT b.*, c.name AS customer_name, p.code, p.name AS product_name, k.color, k.size, u.name AS user_name,
    COALESCE((SELECT SUM(qty) FROM stocks WHERE sku_id=b.sku_id),0) AS available_stock
    ${base} ORDER BY b.status ASC, b.id DESC LIMIT ? OFFSET ?`)
    .all(...args, Number(pageSize), (Number(page) - 1) * Number(pageSize));
  res.json({ total, rows, pendingQty });
});

// 交货核销: 选中若干欠货行, 自动生成销货单(出库+记账), 标记已交货
r.post('/deliver', permRequired('sale'), (req, res) => {
  const { ids, warehouse_id, account_id, paid_amount = 0 } = req.body || {};
  if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ message: '请选择要交货的欠货记录' });
  if (!warehouse_id) return res.status(400).json({ message: '请选择出货仓库' });
  const result = tx(() => {
    const rows = ids.map((id) => db.prepare('SELECT * FROM backorders WHERE id=?').get(id));
    if (rows.some((x) => !x || x.status !== 1)) throw Object.assign(new Error('包含不存在或非欠货中的记录'), { status: 400 });
    const customerIds = [...new Set(rows.map((x) => x.customer_id))];
    if (customerIds.length > 1) throw Object.assign(new Error('一次只能为同一客户交货'), { status: 400 });
    const order = createBizOrder('sale', {
      partner_id: customerIds[0],
      warehouse_id,
      account_id,
      paid_amount,
      remark: `欠货交货: ${[...new Set(rows.map((x) => x.backorder_no))].join(',')}`,
      items: rows.map((x) => ({ sku_id: x.sku_id, qty: x.qty, price: x.price })),
    }, req.user.id);
    const upd = db.prepare(`UPDATE backorders SET status=2, deliver_order_no=?, delivered_at=datetime('now','localtime') WHERE id=?`);
    for (const x of rows) upd.run(order.order_no, x.id);
    return order;
  });
  logOp(req.user.id, '欠货交货', result.order_no);
  res.json(result);
});

// 取消欠货
r.post('/cancel/:id', permRequired('sale'), (req, res) => {
  const row = db.prepare('SELECT * FROM backorders WHERE id=?').get(req.params.id);
  if (!row) return res.status(404).json({ message: '记录不存在' });
  if (row.status !== 1) return res.status(400).json({ message: '仅欠货中的记录可取消' });
  db.prepare('UPDATE backorders SET status=0 WHERE id=?').run(req.params.id);
  logOp(req.user.id, '取消欠货', row.backorder_no);
  res.json({ ok: true });
});

export default r;

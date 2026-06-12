import { Router } from 'express';
import { db, tx, genNo, moveStock, changeAccountBalance, logOp } from '../db.js';
import { permRequired } from '../auth.js';

const r = Router();

// stockDir: 库存方向; moneyDir: 资金账户方向; debtDir: 往来欠款方向(客户欠我/我欠供应商, 退货为冲减)
export const TYPES = {
  sale:            { perm: 'sale',     stockDir: -1, partner: 'customers', moneyDir: 1,  debtDir: 1 },
  sale_return:     { perm: 'sale',     stockDir: 1,  partner: 'customers', moneyDir: -1, debtDir: -1 },
  purchase:        { perm: 'purchase', stockDir: 1,  partner: 'suppliers', moneyDir: -1, debtDir: 1 },
  purchase_return: { perm: 'purchase', stockDir: -1, partner: 'suppliers', moneyDir: 1,  debtDir: -1 },
};

function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

// 开单核心逻辑(销售/采购/退货通用, 供路由与欠货交货复用; 需在事务内调用)
export function createBizOrder(type, body, userId) {
  const cfg = TYPES[type];
  const { partner_id, warehouse_id, items, discount_amount = 0, paid_amount = 0, account_id, remark = '' } = body || {};
  if (!warehouse_id) throw Object.assign(new Error('请选择仓库'), { status: 400 });
  if (!Array.isArray(items) || !items.length) throw Object.assign(new Error('请添加商品明细'), { status: 400 });
  if (type.startsWith('purchase') && !partner_id) throw Object.assign(new Error('请选择供应商'), { status: 400 });
  {
    const orderNo = genNo(type);
    let totalQty = 0, totalAmount = 0, totalCost = 0;
    const lineRows = [];
    for (const it of items) {
      const qty = Number(it.qty);
      const price = round2(it.price);
      if (!it.sku_id || !qty || qty <= 0) throw Object.assign(new Error('明细数量必须大于0'), { status: 400 });
      const sku = db.prepare('SELECT k.id, k.product_id, p.cost_price FROM product_skus k JOIN products p ON p.id=k.product_id WHERE k.id=?').get(it.sku_id);
      if (!sku) throw Object.assign(new Error(`SKU不存在: ${it.sku_id}`), { status: 400 });
      const amount = round2(qty * price);
      totalQty += qty;
      totalAmount = round2(totalAmount + amount);
      // 进货单按进价记成本; 其余单据按商品当前加权成本快照
      const cost = type === 'purchase' ? price : sku.cost_price;
      totalCost = round2(totalCost + qty * cost);
      lineRows.push({ ...it, qty, price, amount, product_id: sku.product_id, cost });
    }
    const finalAmount = round2(totalAmount - Number(discount_amount || 0));
    const paid = round2(paid_amount);
    const debt = round2(finalAmount - paid);
    if (debt !== 0 && !partner_id) throw Object.assign(new Error('挂账单据必须选择往来单位'), { status: 400 });
    if (paid !== 0 && !account_id) throw Object.assign(new Error('有收付款时必须选择结算账户'), { status: 400 });

    const info = db.prepare(`INSERT INTO biz_orders
      (order_no, type, partner_id, warehouse_id, user_id, total_qty, total_amount, discount_amount, final_amount, paid_amount, debt_amount, total_cost, account_id, remark)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(orderNo, type, partner_id || null, warehouse_id, userId, totalQty, totalAmount,
        round2(discount_amount), finalAmount, paid, debt, totalCost, account_id || null, remark);
    const orderId = info.lastInsertRowid;

    const insItem = db.prepare('INSERT INTO biz_order_items (order_id, product_id, sku_id, qty, price, amount, cost_price) VALUES (?,?,?,?,?,?,?)');
    for (const it of lineRows) {
      insItem.run(orderId, it.product_id, it.sku_id, it.qty, it.price, it.amount, it.cost);
      moveStock({ skuId: it.sku_id, warehouseId: warehouse_id, change: cfg.stockDir * it.qty, bizType: type, bizNo: orderNo });
    }

    // 进货加权平均成本更新(按商品维度)
    if (type === 'purchase') {
      const byProduct = {};
      for (const it of lineRows) {
        byProduct[it.product_id] = byProduct[it.product_id] || { qty: 0, amount: 0 };
        byProduct[it.product_id].qty += it.qty;
        byProduct[it.product_id].amount += it.qty * it.price;
      }
      for (const [pid, agg] of Object.entries(byProduct)) {
        const stockQty = db.prepare(`SELECT COALESCE(SUM(s.qty),0) q FROM stocks s JOIN product_skus k ON k.id=s.sku_id WHERE k.product_id=?`).get(pid).q;
        const old = db.prepare('SELECT cost_price FROM products WHERE id=?').get(pid);
        const prevQty = stockQty - agg.qty; // 入库前数量
        const newCost = stockQty > 0 ? round2((Math.max(prevQty, 0) * old.cost_price + agg.amount) / stockQty) : round2(agg.amount / agg.qty);
        db.prepare('UPDATE products SET cost_price=? WHERE id=?').run(newCost, pid);
      }
    }

    // 资金与欠款: 销售收款入账, 采购付款出账; 欠款记到往来单位
    changeAccountBalance(account_id, cfg.moneyDir * paid);
    if (partner_id && debt !== 0) {
      db.prepare(`UPDATE ${cfg.partner} SET debt = debt + ? WHERE id=?`).run(cfg.debtDir * debt, partner_id);
    }
    return { id: orderId, order_no: orderNo };
  }
}

// 开单(通用): items: [{sku_id, qty, price}]
r.post('/:type', (req, res, next) => {
  const cfg = TYPES[req.params.type];
  if (!cfg) return res.status(404).json({ message: '单据类型错误' });
  permRequired(cfg.perm)(req, res, next);
}, (req, res) => {
  const result = tx(() => createBizOrder(req.params.type, req.body, req.user.id));
  logOp(req.user.id, `开单:${req.params.type}`, result.order_no);
  res.json(result);
});

// 单据列表
r.get('/:type', (req, res) => {
  const cfg = TYPES[req.params.type];
  if (!cfg) return res.status(404).json({ message: '单据类型错误' });
  const { keyword = '', start, end, partner_id, status, page = 1, pageSize = 20 } = req.query;
  const partnerTable = cfg.partner;
  const conds = ['o.type=?'];
  const args = [req.params.type];
  if (keyword) { conds.push('(o.order_no LIKE ? OR pt.name LIKE ?)'); args.push(`%${keyword}%`, `%${keyword}%`); }
  if (start) { conds.push("o.created_at >= ?"); args.push(`${start} 00:00:00`); }
  if (end) { conds.push("o.created_at <= ?"); args.push(`${end} 23:59:59`); }
  if (partner_id) { conds.push('o.partner_id=?'); args.push(partner_id); }
  if (status !== undefined && status !== '') { conds.push('o.status=?'); args.push(status); }
  const where = `WHERE ${conds.join(' AND ')}`;
  const base = `FROM biz_orders o LEFT JOIN ${partnerTable} pt ON pt.id=o.partner_id LEFT JOIN users u ON u.id=o.user_id LEFT JOIN warehouses w ON w.id=o.warehouse_id ${where}`;
  const total = db.prepare(`SELECT COUNT(*) c ${base}`).get(...args).c;
  const sums = db.prepare(`SELECT COALESCE(SUM(CASE WHEN o.status=1 THEN o.final_amount END),0) amount,
    COALESCE(SUM(CASE WHEN o.status=1 THEN o.total_qty END),0) qty ${base}`).get(...args);
  const rows = db.prepare(`SELECT o.*, pt.name AS partner_name, u.name AS user_name, w.name AS warehouse_name
    ${base} ORDER BY o.id DESC LIMIT ? OFFSET ?`).all(...args, Number(pageSize), (Number(page) - 1) * Number(pageSize));
  res.json({ total, rows, sums });
});

// 单据详情
r.get('/detail/:id', (req, res) => {
  const order = db.prepare('SELECT * FROM biz_orders WHERE id=?').get(req.params.id);
  if (!order) return res.status(404).json({ message: '单据不存在' });
  const cfg = TYPES[order.type];
  const partner = order.partner_id ? db.prepare(`SELECT id, name, phone FROM ${cfg.partner} WHERE id=?`).get(order.partner_id) : null;
  const items = db.prepare(`
    SELECT i.*, p.code, p.name, p.unit, k.color, k.size
    FROM biz_order_items i JOIN products p ON p.id=i.product_id JOIN product_skus k ON k.id=i.sku_id
    WHERE i.order_id=? ORDER BY i.id`).all(req.params.id);
  const user = db.prepare('SELECT name FROM users WHERE id=?').get(order.user_id);
  const warehouse = db.prepare('SELECT name FROM warehouses WHERE id=?').get(order.warehouse_id);
  const account = order.account_id ? db.prepare('SELECT name FROM accounts WHERE id=?').get(order.account_id) : null;
  const shop = db.prepare('SELECT * FROM shop WHERE id=1').get();
  res.json({ ...order, partner, items, user_name: user?.name, warehouse_name: warehouse?.name, account_name: account?.name, shop });
});

// 作废单据: 反向冲销库存/资金/欠款
r.post('/void/:id', (req, res, next) => {
  const order = db.prepare('SELECT * FROM biz_orders WHERE id=?').get(req.params.id);
  if (!order) return res.status(404).json({ message: '单据不存在' });
  if (!order.status) return res.status(400).json({ message: '单据已作废' });
  req.order = order;
  permRequired(TYPES[order.type].perm)(req, res, next);
}, (req, res) => {
  const order = req.order;
  const cfg = TYPES[order.type];
  tx(() => {
    const items = db.prepare('SELECT * FROM biz_order_items WHERE order_id=?').all(order.id);
    for (const it of items) {
      moveStock({ skuId: it.sku_id, warehouseId: order.warehouse_id, change: -cfg.stockDir * it.qty, bizType: 'void', bizNo: order.order_no, allowNegative: true });
    }
    changeAccountBalance(order.account_id, -cfg.moneyDir * order.paid_amount);
    if (order.partner_id && order.debt_amount !== 0) {
      db.prepare(`UPDATE ${cfg.partner} SET debt = debt - ? WHERE id=?`).run(cfg.debtDir * order.debt_amount, order.partner_id);
    }
    db.prepare('UPDATE biz_orders SET status=0 WHERE id=?').run(order.id);
  });
  logOp(req.user.id, '作废单据', order.order_no);
  res.json({ ok: true });
});

export default r;

import { Router } from 'express';
import { db, tx, genNo, moveStock } from '../db.js';
import { permRequired } from '../auth.js';

const r = Router();

// 库存查询(按商品聚合, 可展开SKU)
r.get('/stocks', permRequired('inventory:read'), (req, res) => {
  const { keyword = '', warehouse_id = 0, category_id, only_warning, page = 1, pageSize = 20 } = req.query;
  const whConds = warehouse_id ? 'AND s.warehouse_id = ?' : '';
  const conds = ['p.status=1'];
  const args = [];
  if (keyword) { conds.push('(p.name LIKE ? OR p.code LIKE ?)'); args.push(`%${keyword}%`, `%${keyword}%`); }
  if (category_id) { conds.push('p.category_id=?'); args.push(category_id); }
  const stockExpr = `COALESCE((SELECT SUM(s.qty) FROM stocks s JOIN product_skus k ON k.id=s.sku_id WHERE k.product_id=p.id ${whConds}), 0)`;
  const whArgs = warehouse_id ? [Number(warehouse_id)] : [];
  if (only_warning === '1') conds.push(`((p.min_stock > 0 AND ${stockExpr} < p.min_stock) OR (p.max_stock > 0 AND ${stockExpr} > p.max_stock))`);
  const warnArgs = only_warning === '1' ? [...whArgs, ...whArgs] : [];
  const where = `WHERE ${conds.join(' AND ')}`;
  const total = db.prepare(`SELECT COUNT(*) c FROM products p ${where}`).get(...args, ...warnArgs).c;
  const rows = db.prepare(`
    SELECT p.id, p.code, p.name, p.unit, p.cost_price, p.retail_price, p.min_stock, p.max_stock,
      c.name AS category_name, ${stockExpr} AS stock_qty,
      ${stockExpr} * p.cost_price AS stock_cost
    FROM products p LEFT JOIN categories c ON c.id=p.category_id
    ${where} ORDER BY p.id DESC LIMIT ? OFFSET ?
  `).all(...whArgs, ...whArgs, ...args, ...warnArgs, Number(pageSize), (Number(page) - 1) * Number(pageSize));
  const summary = db.prepare(`SELECT COALESCE(SUM(${stockExpr}),0) qty, COALESCE(SUM(${stockExpr} * p.cost_price),0) cost
    FROM products p ${where}`).get(...whArgs, ...whArgs, ...args, ...warnArgs);
  res.json({ total, rows, summary });
});

// 单品各仓SKU库存明细
r.get('/stocks/:productId/skus', permRequired('inventory:read'), (req, res) => {
  const { warehouse_id = 0 } = req.query;
  const rows = db.prepare(`
    SELECT k.id AS sku_id, k.color, k.size, k.barcode,
      ${req.query.warehouse_id ? 'COALESCE((SELECT qty FROM stocks WHERE sku_id=k.id AND warehouse_id=?),0)' : 'COALESCE((SELECT SUM(qty) FROM stocks WHERE sku_id=k.id),0)'} AS qty
    FROM product_skus k WHERE k.product_id=? ORDER BY k.id
  `).all(...(req.query.warehouse_id ? [Number(warehouse_id)] : []), req.params.productId);
  res.json(rows);
});

// 出入库流水
r.get('/flows', permRequired('inventory:read'), (req, res) => {
  const { keyword = '', warehouse_id, biz_type, start, end, page = 1, pageSize = 20 } = req.query;
  const conds = [];
  const args = [];
  if (keyword) { conds.push('(p.name LIKE ? OR p.code LIKE ? OR f.biz_no LIKE ?)'); args.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`); }
  if (warehouse_id) { conds.push('f.warehouse_id=?'); args.push(warehouse_id); }
  if (biz_type) { conds.push('f.biz_type=?'); args.push(biz_type); }
  if (start) { conds.push('f.created_at >= ?'); args.push(`${start} 00:00:00`); }
  if (end) { conds.push('f.created_at <= ?'); args.push(`${end} 23:59:59`); }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const base = `FROM stock_flows f JOIN product_skus k ON k.id=f.sku_id JOIN products p ON p.id=k.product_id JOIN warehouses w ON w.id=f.warehouse_id ${where}`;
  const total = db.prepare(`SELECT COUNT(*) c ${base}`).get(...args).c;
  const rows = db.prepare(`SELECT f.*, p.code, p.name, k.color, k.size, w.name AS warehouse_name
    ${base} ORDER BY f.id DESC LIMIT ? OFFSET ?`).all(...args, Number(pageSize), (Number(page) - 1) * Number(pageSize));
  res.json({ total, rows });
});

// ---------- 调拨 ----------
r.post('/transfers', permRequired('inventory'), (req, res) => {
  const { from_warehouse_id, to_warehouse_id, items, remark = '' } = req.body || {};
  if (!from_warehouse_id || !to_warehouse_id) return res.status(400).json({ message: '请选择调出/调入仓库' });
  if (Number(from_warehouse_id) === Number(to_warehouse_id)) return res.status(400).json({ message: '调出与调入仓库不能相同' });
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ message: '请添加调拨明细' });
  const result = tx(() => {
    const no = genNo('transfer');
    let totalQty = 0;
    const info = db.prepare('INSERT INTO transfers (transfer_no, from_warehouse_id, to_warehouse_id, user_id, total_qty, remark) VALUES (?,?,?,?,?,?)')
      .run(no, from_warehouse_id, to_warehouse_id, req.user.id, 0, remark);
    const tid = info.lastInsertRowid;
    const ins = db.prepare('INSERT INTO transfer_items (transfer_id, product_id, sku_id, qty) VALUES (?,?,?,?)');
    for (const it of items) {
      const qty = Number(it.qty);
      if (!it.sku_id || !qty || qty <= 0) throw Object.assign(new Error('调拨数量必须大于0'), { status: 400 });
      const sku = db.prepare('SELECT product_id FROM product_skus WHERE id=?').get(it.sku_id);
      ins.run(tid, sku.product_id, it.sku_id, qty);
      moveStock({ skuId: it.sku_id, warehouseId: from_warehouse_id, change: -qty, bizType: 'transfer_out', bizNo: no });
      moveStock({ skuId: it.sku_id, warehouseId: to_warehouse_id, change: qty, bizType: 'transfer_in', bizNo: no });
      totalQty += qty;
    }
    db.prepare('UPDATE transfers SET total_qty=? WHERE id=?').run(totalQty, tid);
    return { id: tid, transfer_no: no };
  });
  res.json(result);
});

r.get('/transfers', permRequired('inventory:read'), (req, res) => {
  const { page = 1, pageSize = 20 } = req.query;
  const total = db.prepare('SELECT COUNT(*) c FROM transfers').get().c;
  const rows = db.prepare(`SELECT t.*, w1.name AS from_name, w2.name AS to_name, u.name AS user_name
    FROM transfers t JOIN warehouses w1 ON w1.id=t.from_warehouse_id JOIN warehouses w2 ON w2.id=t.to_warehouse_id JOIN users u ON u.id=t.user_id
    ORDER BY t.id DESC LIMIT ? OFFSET ?`).all(Number(pageSize), (Number(page) - 1) * Number(pageSize));
  res.json({ total, rows });
});

r.get('/transfers/:id', permRequired('inventory:read'), (req, res) => {
  const t = db.prepare('SELECT * FROM transfers WHERE id=?').get(req.params.id);
  if (!t) return res.status(404).json({ message: '调拨单不存在' });
  const items = db.prepare(`SELECT i.*, p.code, p.name, k.color, k.size FROM transfer_items i
    JOIN products p ON p.id=i.product_id JOIN product_skus k ON k.id=i.sku_id WHERE i.transfer_id=?`).all(req.params.id);
  res.json({ ...t, items });
});

// ---------- 盘点 ----------
r.post('/stocktakes', permRequired('inventory'), (req, res) => {
  const { warehouse_id, items, remark = '' } = req.body || {};
  if (!warehouse_id) return res.status(400).json({ message: '请选择盘点仓库' });
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ message: '请添加盘点明细' });
  const result = tx(() => {
    const no = genNo('stocktake');
    const info = db.prepare('INSERT INTO stocktakes (stocktake_no, warehouse_id, user_id, remark) VALUES (?,?,?,?)')
      .run(no, warehouse_id, req.user.id, remark);
    const sid = info.lastInsertRowid;
    const ins = db.prepare('INSERT INTO stocktake_items (stocktake_id, product_id, sku_id, book_qty, actual_qty, diff_qty) VALUES (?,?,?,?,?,?)');
    for (const it of items) {
      const actual = Number(it.actual_qty);
      if (!it.sku_id || actual < 0 || Number.isNaN(actual)) throw Object.assign(new Error('实盘数不能为负'), { status: 400 });
      const sku = db.prepare('SELECT product_id FROM product_skus WHERE id=?').get(it.sku_id);
      const book = db.prepare('SELECT COALESCE(qty,0) qty FROM stocks WHERE warehouse_id=? AND sku_id=?').get(warehouse_id, it.sku_id)?.qty ?? 0;
      const diff = actual - book;
      ins.run(sid, sku.product_id, it.sku_id, book, actual, diff);
      if (diff !== 0) moveStock({ skuId: it.sku_id, warehouseId: warehouse_id, change: diff, bizType: 'stocktake', bizNo: no, allowNegative: true });
    }
    return { id: sid, stocktake_no: no };
  });
  res.json(result);
});

r.get('/stocktakes', permRequired('inventory:read'), (req, res) => {
  const { page = 1, pageSize = 20 } = req.query;
  const total = db.prepare('SELECT COUNT(*) c FROM stocktakes').get().c;
  const rows = db.prepare(`SELECT s.*, w.name AS warehouse_name, u.name AS user_name,
    (SELECT COUNT(*) FROM stocktake_items WHERE stocktake_id=s.id) AS item_count,
    (SELECT COALESCE(SUM(diff_qty),0) FROM stocktake_items WHERE stocktake_id=s.id) AS total_diff
    FROM stocktakes s JOIN warehouses w ON w.id=s.warehouse_id JOIN users u ON u.id=s.user_id
    ORDER BY s.id DESC LIMIT ? OFFSET ?`).all(Number(pageSize), (Number(page) - 1) * Number(pageSize));
  res.json({ total, rows });
});

r.get('/stocktakes/:id', permRequired('inventory:read'), (req, res) => {
  const s = db.prepare('SELECT * FROM stocktakes WHERE id=?').get(req.params.id);
  if (!s) return res.status(404).json({ message: '盘点单不存在' });
  const items = db.prepare(`SELECT i.*, p.code, p.name, k.color, k.size FROM stocktake_items i
    JOIN products p ON p.id=i.product_id JOIN product_skus k ON k.id=i.sku_id WHERE i.stocktake_id=?`).all(req.params.id);
  res.json({ ...s, items });
});

export default r;

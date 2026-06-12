import { Router } from 'express';
import { db, tx } from '../db.js';
import { permRequired } from '../auth.js';

const r = Router();

// 商品列表(含总库存) 支持关键字/分类/状态筛选
r.get('/', permRequired('product:read'), (req, res) => {
  const { keyword = '', category_id, status, page = 1, pageSize = 20 } = req.query;
  const conds = [];
  const args = [];
  if (keyword) {
    conds.push('(p.name LIKE ? OR p.code LIKE ? OR EXISTS (SELECT 1 FROM product_skus k WHERE k.product_id=p.id AND k.barcode=?))');
    args.push(`%${keyword}%`, `%${keyword}%`, keyword);
  }
  if (category_id) { conds.push('p.category_id=?'); args.push(category_id); }
  if (status !== undefined && status !== '') { conds.push('p.status=?'); args.push(status); }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) c FROM products p ${where}`).get(...args).c;
  const rows = db.prepare(`
    SELECT p.*, c.name AS category_name,
      COALESCE((SELECT SUM(s.qty) FROM stocks s JOIN product_skus k ON k.id=s.sku_id WHERE k.product_id=p.id), 0) AS total_stock
    FROM products p LEFT JOIN categories c ON c.id=p.category_id
    ${where} ORDER BY p.id DESC LIMIT ? OFFSET ?
  `).all(...args, Number(pageSize), (Number(page) - 1) * Number(pageSize));
  res.json({ total, rows });
});

// 商品详情(含SKU与各仓库存)
r.get('/:id', permRequired('product:read'), (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id=?').get(req.params.id);
  if (!product) return res.status(404).json({ message: '商品不存在' });
  const skus = db.prepare(`
    SELECT k.*, COALESCE((SELECT SUM(qty) FROM stocks WHERE sku_id=k.id), 0) AS total_stock
    FROM product_skus k WHERE k.product_id=? ORDER BY k.id
  `).all(req.params.id);
  const stocks = db.prepare(`
    SELECT s.warehouse_id, w.name AS warehouse_name, s.sku_id, s.qty
    FROM stocks s JOIN product_skus k ON k.id=s.sku_id JOIN warehouses w ON w.id=s.warehouse_id
    WHERE k.product_id=?
  `).all(req.params.id);
  res.json({ ...product, skus, stocks });
});

// SKU搜索(开单选货用): 关键字 + 仓库, 返回SKU矩阵与库存
r.get('/sku/search', permRequired('product:read'), (req, res) => {
  const { keyword = '', warehouse_id = 0 } = req.query;
  const rows = db.prepare(`
    SELECT k.id AS sku_id, k.color, k.size, k.barcode, p.id AS product_id, p.code, p.name, p.unit,
      p.retail_price, p.wholesale_price, p.vip_price, p.cost_price,
      COALESCE((SELECT qty FROM stocks WHERE sku_id=k.id AND warehouse_id=?), 0) AS stock
    FROM product_skus k JOIN products p ON p.id=k.product_id
    WHERE p.status=1 AND k.status=1 AND (p.name LIKE ? OR p.code LIKE ? OR k.barcode=?)
    ORDER BY p.id DESC, k.id LIMIT 300
  `).all(Number(warehouse_id), `%${keyword}%`, `%${keyword}%`, keyword);
  res.json(rows);
});

function validateProduct(body) {
  const { code, name } = body || {};
  if (!code || !name) throw Object.assign(new Error('货号和品名必填'), { status: 400 });
}

// 新增商品(含SKU矩阵: colors[] × sizes[])
r.post('/', permRequired('product'), (req, res) => {
  validateProduct(req.body);
  const { code, name, category_id, unit, brand, season, retail_price, wholesale_price, vip_price, cost_price,
    min_stock, max_stock, remark, colors = [''], sizes = [''] } = req.body;
  const id = tx(() => {
    const info = db.prepare(`INSERT INTO products
      (code, name, category_id, unit, brand, season, retail_price, wholesale_price, vip_price, cost_price, min_stock, max_stock, remark)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(code, name, Number(category_id) || 0, unit || '件', brand || '', season || '',
        Number(retail_price) || 0, Number(wholesale_price) || 0, Number(vip_price) || 0, Number(cost_price) || 0,
        Number(min_stock) || 0, Number(max_stock) || 0, remark || '');
    const pid = info.lastInsertRowid;
    const ins = db.prepare('INSERT INTO product_skus (product_id, color, size, barcode) VALUES (?,?,?,?)');
    const cs = colors.length ? colors : [''];
    const ss = sizes.length ? sizes : [''];
    for (const c of cs) for (const s of ss) ins.run(pid, c, s, `${code}${c ? '-' + c : ''}${s ? '-' + s : ''}`);
    return pid;
  });
  res.json({ id });
});

// 编辑商品基础信息 + 增补SKU(不删除已有SKU,保护历史数据)
r.put('/:id', permRequired('product'), (req, res) => {
  validateProduct(req.body);
  const { code, name, category_id, unit, brand, season, retail_price, wholesale_price, vip_price, cost_price,
    min_stock, max_stock, remark, status, colors, sizes } = req.body;
  tx(() => {
    db.prepare(`UPDATE products SET code=?, name=?, category_id=?, unit=?, brand=?, season=?,
      retail_price=?, wholesale_price=?, vip_price=?, cost_price=?, min_stock=?, max_stock=?, remark=?, status=? WHERE id=?`)
      .run(code, name, Number(category_id) || 0, unit || '件', brand || '', season || '',
        Number(retail_price) || 0, Number(wholesale_price) || 0, Number(vip_price) || 0, Number(cost_price) || 0,
        Number(min_stock) || 0, Number(max_stock) || 0, remark || '', status ?? 1, req.params.id);
    if (Array.isArray(colors) && Array.isArray(sizes)) {
      const ins = db.prepare('INSERT OR IGNORE INTO product_skus (product_id, color, size, barcode) VALUES (?,?,?,?)');
      const cs = colors.length ? colors : [''];
      const ss = sizes.length ? sizes : [''];
      for (const c of cs) for (const s of ss) ins.run(req.params.id, c, s, `${code}${c ? '-' + c : ''}${s ? '-' + s : ''}`);
    }
  });
  res.json({ ok: true });
});

// 删除商品(仅限无业务记录的商品, 否则建议停用)
r.delete('/:id', permRequired('product'), (req, res) => {
  const used = db.prepare(`SELECT COUNT(*) c FROM biz_order_items WHERE product_id=?`).get(req.params.id).c;
  if (used) return res.status(400).json({ message: '该商品已有业务单据，不能删除，可改为停用' });
  tx(() => {
    db.prepare('DELETE FROM stocks WHERE sku_id IN (SELECT id FROM product_skus WHERE product_id=?)').run(req.params.id);
    db.prepare('DELETE FROM product_skus WHERE product_id=?').run(req.params.id);
    db.prepare('DELETE FROM products WHERE id=?').run(req.params.id);
  });
  res.json({ ok: true });
});

export default r;

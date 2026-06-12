import { Router } from 'express';
import { db } from '../db.js';
import { permRequired } from '../auth.js';

const r = Router();

function range(req) {
  const today = new Date().toISOString().slice(0, 10);
  const start = req.query.start || today;
  const end = req.query.end || today;
  return [`${start} 00:00:00`, `${end} 23:59:59`];
}

// 经营概况(首页看板)
r.get('/dashboard', permRequired('dashboard'), (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const dayStat = (type, day) => db.prepare(`SELECT COUNT(*) cnt, COALESCE(SUM(final_amount),0) amount, COALESCE(SUM(total_qty),0) qty,
    COALESCE(SUM(final_amount - total_cost),0) profit
    FROM biz_orders WHERE type=? AND status=1 AND created_at LIKE ?`).get(type, `${day}%`);
  const sale = dayStat('sale', today);
  const saleReturn = dayStat('sale_return', today);
  const purchase = dayStat('purchase', today);
  // 近30天销售走势
  const trend = db.prepare(`SELECT substr(created_at,1,10) day, COALESCE(SUM(final_amount),0) amount,
    COALESCE(SUM(final_amount - total_cost),0) profit
    FROM biz_orders WHERE type='sale' AND status=1 AND created_at >= datetime('now','localtime','-30 days')
    GROUP BY day ORDER BY day`).all();
  const receivable = db.prepare('SELECT COALESCE(SUM(debt),0) s FROM customers WHERE debt > 0').get().s;
  const payable = db.prepare('SELECT COALESCE(SUM(debt),0) s FROM suppliers WHERE debt > 0').get().s;
  const stockInfo = db.prepare(`SELECT COALESCE(SUM(s.qty),0) qty, COALESCE(SUM(s.qty * p.cost_price),0) cost
    FROM stocks s JOIN product_skus k ON k.id=s.sku_id JOIN products p ON p.id=k.product_id WHERE p.status=1`).get();
  const warningCount = db.prepare(`SELECT COUNT(*) c FROM products p WHERE p.status=1 AND (
    (p.min_stock > 0 AND COALESCE((SELECT SUM(s.qty) FROM stocks s JOIN product_skus k ON k.id=s.sku_id WHERE k.product_id=p.id),0) < p.min_stock) OR
    (p.max_stock > 0 AND COALESCE((SELECT SUM(s.qty) FROM stocks s JOIN product_skus k ON k.id=s.sku_id WHERE k.product_id=p.id),0) > p.max_stock))`).get().c;
  // 今日热销 top5
  const topProducts = db.prepare(`SELECT p.name, p.code, SUM(i.qty) qty, SUM(i.amount) amount
    FROM biz_order_items i JOIN biz_orders o ON o.id=i.order_id JOIN products p ON p.id=i.product_id
    WHERE o.type='sale' AND o.status=1 AND o.created_at LIKE ?
    GROUP BY i.product_id ORDER BY amount DESC LIMIT 5`).all(`${today}%`);
  res.json({
    todaySale: { count: sale.cnt, amount: sale.amount, qty: sale.qty, profit: sale.profit - saleReturn.profit },
    todayReturn: { count: saleReturn.cnt, amount: saleReturn.amount },
    todayPurchase: { count: purchase.cnt, amount: purchase.amount },
    trend, receivable, payable,
    stockQty: stockInfo.qty, stockCost: stockInfo.cost, warningCount, topProducts,
  });
});

// 销售统计: 按 day/product/customer/user 维度
r.get('/sales', permRequired('report'), (req, res) => {
  const [start, end] = range(req);
  const dim = req.query.dim || 'day';
  const dims = {
    day: { key: "substr(o.created_at,1,10)", label: "substr(o.created_at,1,10)", joins: '', group: 'day' },
    product: { key: 'i.product_id', label: "p.code || ' ' || p.name", joins: 'JOIN biz_order_items i ON i.order_id=o.id JOIN products p ON p.id=i.product_id', group: 'i.product_id' },
    customer: { key: 'o.partner_id', label: "COALESCE(c.name,'散客')", joins: 'LEFT JOIN customers c ON c.id=o.partner_id', group: 'o.partner_id' },
    user: { key: 'o.user_id', label: 'u.name', joins: 'JOIN users u ON u.id=o.user_id', group: 'o.user_id' },
  };
  const d = dims[dim] || dims.day;
  let rows;
  if (dim === 'product') {
    rows = db.prepare(`SELECT ${d.label} AS label, SUM(i.qty) qty, SUM(i.amount) amount,
      SUM(i.amount - i.qty * i.cost_price) profit
      FROM biz_orders o ${d.joins}
      WHERE o.type='sale' AND o.status=1 AND o.created_at BETWEEN ? AND ?
      GROUP BY ${d.group} ORDER BY amount DESC`).all(start, end);
  } else {
    rows = db.prepare(`SELECT ${d.label} AS label, COUNT(*) cnt, SUM(o.total_qty) qty, SUM(o.final_amount) amount,
      SUM(o.final_amount - o.total_cost) profit
      FROM biz_orders o ${d.joins}
      WHERE o.type='sale' AND o.status=1 AND o.created_at BETWEEN ? AND ?
      GROUP BY ${d.group} ORDER BY ${dim === 'day' ? 'label' : 'amount DESC'}`).all(start, end);
  }
  res.json(rows);
});

// 利润表: 销售-退货-成本-费用
r.get('/profit', permRequired('report'), (req, res) => {
  const [start, end] = range(req);
  const agg = (type) => db.prepare(`SELECT COALESCE(SUM(final_amount),0) amount, COALESCE(SUM(total_cost),0) cost
    FROM biz_orders WHERE type=? AND status=1 AND created_at BETWEEN ? AND ?`).get(type, start, end);
  const sale = agg('sale');
  const saleReturn = agg('sale_return');
  const expense = db.prepare(`SELECT COALESCE(SUM(amount),0) s FROM expenses WHERE status=1 AND expense_date BETWEEN ? AND ?`)
    .get(start.slice(0, 10), end.slice(0, 10)).s;
  const netSales = sale.amount - saleReturn.amount;
  const netCost = sale.cost - saleReturn.cost;
  const grossProfit = netSales - netCost;
  res.json({
    saleAmount: sale.amount, returnAmount: saleReturn.amount, netSales,
    cost: netCost, grossProfit, expense, netProfit: grossProfit - expense,
  });
});

// 滞销/热销榜
r.get('/movers', permRequired('report'), (req, res) => {
  const [start, end] = range(req);
  const hot = db.prepare(`SELECT p.id, p.code, p.name, SUM(i.qty) qty, SUM(i.amount) amount
    FROM biz_order_items i JOIN biz_orders o ON o.id=i.order_id JOIN products p ON p.id=i.product_id
    WHERE o.type='sale' AND o.status=1 AND o.created_at BETWEEN ? AND ?
    GROUP BY i.product_id ORDER BY qty DESC LIMIT 20`).all(start, end);
  // 滞销: 期间无销量且有库存的商品
  const slow = db.prepare(`SELECT p.id, p.code, p.name,
    COALESCE((SELECT SUM(s.qty) FROM stocks s JOIN product_skus k ON k.id=s.sku_id WHERE k.product_id=p.id),0) stock_qty
    FROM products p WHERE p.status=1
    AND p.id NOT IN (SELECT i.product_id FROM biz_order_items i JOIN biz_orders o ON o.id=i.order_id
      WHERE o.type='sale' AND o.status=1 AND o.created_at BETWEEN ? AND ?)
    AND COALESCE((SELECT SUM(s.qty) FROM stocks s JOIN product_skus k ON k.id=s.sku_id WHERE k.product_id=p.id),0) > 0
    ORDER BY stock_qty DESC LIMIT 20`).all(start, end);
  res.json({ hot, slow });
});

export default r;

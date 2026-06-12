import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, 'syt.db'));
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  role TEXT NOT NULL DEFAULT 'clerk',       -- admin/manager/clerk
  status INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS shop (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL DEFAULT '我的店铺',
  contact TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  address TEXT DEFAULT '',
  ticket_footer TEXT DEFAULT ''             -- 小票底部留言
);

CREATE TABLE IF NOT EXISTS warehouses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  remark TEXT DEFAULT '',
  status INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS accounts (              -- 资金账户
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'cash',        -- cash/wechat/alipay/bank
  balance REAL NOT NULL DEFAULT 0,
  status INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  parent_id INTEGER DEFAULT 0,
  sort INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS colors (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, sort INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sizes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, sort INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,                -- 货号
  name TEXT NOT NULL,
  category_id INTEGER DEFAULT 0,
  unit TEXT DEFAULT '件',
  brand TEXT DEFAULT '',
  season TEXT DEFAULT '',
  retail_price REAL NOT NULL DEFAULT 0,     -- 零售价
  wholesale_price REAL NOT NULL DEFAULT 0,  -- 批发价
  vip_price REAL NOT NULL DEFAULT 0,        -- 大客户价
  cost_price REAL NOT NULL DEFAULT 0,       -- 成本价(加权平均)
  min_stock REAL DEFAULT 0,                 -- 库存下限预警
  max_stock REAL DEFAULT 0,
  remark TEXT DEFAULT '',
  status INTEGER NOT NULL DEFAULT 1,        -- 1在售 0停用
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS product_skus (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id),
  color TEXT NOT NULL DEFAULT '',
  size TEXT NOT NULL DEFAULT '',
  barcode TEXT DEFAULT '',
  status INTEGER NOT NULL DEFAULT 1,
  UNIQUE(product_id, color, size)
);

CREATE TABLE IF NOT EXISTS stocks (
  warehouse_id INTEGER NOT NULL,
  sku_id INTEGER NOT NULL,
  qty REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (warehouse_id, sku_id)
);

CREATE TABLE IF NOT EXISTS stock_flows (           -- 出入库流水
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku_id INTEGER NOT NULL,
  warehouse_id INTEGER NOT NULL,
  change REAL NOT NULL,
  balance REAL NOT NULL,                    -- 变动后该仓该SKU余量
  biz_type TEXT NOT NULL,                   -- sale/sale_return/purchase/purchase_return/transfer_in/transfer_out/stocktake/void
  biz_no TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  level TEXT NOT NULL DEFAULT 'retail',     -- retail零售/wholesale批发/vip大客户
  address TEXT DEFAULT '',
  debt REAL NOT NULL DEFAULT 0,             -- 应收欠款(客户欠我)
  remark TEXT DEFAULT '',
  status INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  contact TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  address TEXT DEFAULT '',
  debt REAL NOT NULL DEFAULT 0,             -- 应付欠款(我欠供应商)
  remark TEXT DEFAULT '',
  status INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 统一业务单据表: 销货单/销售退货/进货单/采购退货
CREATE TABLE IF NOT EXISTS biz_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,                       -- sale/sale_return/purchase/purchase_return
  partner_id INTEGER,                       -- 客户或供应商id
  warehouse_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,                 -- 经手人
  total_qty REAL NOT NULL DEFAULT 0,
  total_amount REAL NOT NULL DEFAULT 0,     -- 折前金额
  discount_amount REAL NOT NULL DEFAULT 0,  -- 整单优惠
  final_amount REAL NOT NULL DEFAULT 0,     -- 应收/应付
  paid_amount REAL NOT NULL DEFAULT 0,      -- 实收/实付
  debt_amount REAL NOT NULL DEFAULT 0,      -- 本单欠款
  total_cost REAL NOT NULL DEFAULT 0,       -- 成本合计(销售单用于算毛利)
  account_id INTEGER,
  remark TEXT DEFAULT '',
  status INTEGER NOT NULL DEFAULT 1,        -- 1有效 0已作废
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS biz_order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES biz_orders(id),
  product_id INTEGER NOT NULL,
  sku_id INTEGER NOT NULL,
  qty REAL NOT NULL,
  price REAL NOT NULL,                      -- 成交单价
  amount REAL NOT NULL,
  cost_price REAL NOT NULL DEFAULT 0        -- 成本快照
);

CREATE TABLE IF NOT EXISTS transfers (             -- 调拨单
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transfer_no TEXT NOT NULL UNIQUE,
  from_warehouse_id INTEGER NOT NULL,
  to_warehouse_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  total_qty REAL NOT NULL DEFAULT 0,
  remark TEXT DEFAULT '',
  status INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS transfer_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transfer_id INTEGER NOT NULL REFERENCES transfers(id),
  product_id INTEGER NOT NULL,
  sku_id INTEGER NOT NULL,
  qty REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS stocktakes (            -- 盘点单
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stocktake_no TEXT NOT NULL UNIQUE,
  warehouse_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  remark TEXT DEFAULT '',
  status INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS stocktake_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stocktake_id INTEGER NOT NULL REFERENCES stocktakes(id),
  product_id INTEGER NOT NULL,
  sku_id INTEGER NOT NULL,
  book_qty REAL NOT NULL,                   -- 账面数
  actual_qty REAL NOT NULL,                 -- 实盘数
  diff_qty REAL NOT NULL                    -- 盈亏
);

CREATE TABLE IF NOT EXISTS payments (              -- 收款单/付款单(核销欠款)
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payment_no TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,                       -- receive收款/pay付款
  partner_id INTEGER NOT NULL,
  account_id INTEGER NOT NULL,
  amount REAL NOT NULL,
  user_id INTEGER NOT NULL,
  remark TEXT DEFAULT '',
  status INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS expenses (              -- 经营开支
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  expense_no TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT '其他',   -- 房租/水电/工资/物流/其他
  amount REAL NOT NULL,
  account_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  expense_date TEXT NOT NULL,
  remark TEXT DEFAULT '',
  status INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS backorders (            -- 欠货登记(客户要货但缺货)
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  backorder_no TEXT NOT NULL,
  customer_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  sku_id INTEGER NOT NULL,
  qty REAL NOT NULL,
  price REAL NOT NULL DEFAULT 0,
  user_id INTEGER NOT NULL,
  remark TEXT DEFAULT '',
  status INTEGER NOT NULL DEFAULT 1,        -- 1欠货中 2已交货 0已取消
  deliver_order_no TEXT DEFAULT '',         -- 交货生成的销货单号
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  delivered_at TEXT
);

CREATE TABLE IF NOT EXISTS op_logs (               -- 操作日志
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  action TEXT NOT NULL,
  detail TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE INDEX IF NOT EXISTS idx_flows_sku ON stock_flows(sku_id, warehouse_id);
CREATE INDEX IF NOT EXISTS idx_orders_type ON biz_orders(type, status, created_at);
CREATE INDEX IF NOT EXISTS idx_items_order ON biz_order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_skus_product ON product_skus(product_id);
CREATE INDEX IF NOT EXISTS idx_backorders ON backorders(status, customer_id);
`);

// 旧库升级: 商品图片列
try { db.exec('ALTER TABLE products ADD COLUMN image TEXT DEFAULT \'\''); } catch { /* 列已存在 */ }

// ---------- 通用辅助 ----------
export function tx(fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

const NO_PREFIX = { sale: 'XS', sale_return: 'XT', purchase: 'JH', purchase_return: 'CT', transfer: 'DB', stocktake: 'PD', receive: 'SK', pay: 'FK', expense: 'ZC', backorder: 'QH' };

export function genNo(type) {
  const prefix = NO_PREFIX[type] || 'DJ';
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const like = `${prefix}${ymd}-%`;
  const row =
    db.prepare(`SELECT order_no AS no FROM biz_orders WHERE order_no LIKE ? UNION ALL
                SELECT transfer_no FROM transfers WHERE transfer_no LIKE ? UNION ALL
                SELECT stocktake_no FROM stocktakes WHERE stocktake_no LIKE ? UNION ALL
                SELECT payment_no FROM payments WHERE payment_no LIKE ? UNION ALL
                SELECT expense_no FROM expenses WHERE expense_no LIKE ? UNION ALL
                SELECT backorder_no FROM backorders WHERE backorder_no LIKE ?
                ORDER BY no DESC LIMIT 1`).get(like, like, like, like, like, like);
  const seq = row ? parseInt(row.no.split('-')[1], 10) + 1 : 1;
  return `${prefix}${ymd}-${String(seq).padStart(4, '0')}`;
}

// 操作日志
export function logOp(userId, action, detail = '') {
  db.prepare('INSERT INTO op_logs (user_id, action, detail) VALUES (?,?,?)').run(userId, action, String(detail).slice(0, 500));
}

// 库存变动并记流水, qtyChange 正为入库负为出库
export function moveStock({ skuId, warehouseId, change, bizType, bizNo, allowNegative = false }) {
  db.prepare('INSERT OR IGNORE INTO stocks (warehouse_id, sku_id, qty) VALUES (?, ?, 0)').run(warehouseId, skuId);
  const cur = db.prepare('SELECT qty FROM stocks WHERE warehouse_id=? AND sku_id=?').get(warehouseId, skuId);
  const balance = cur.qty + change;
  if (balance < 0 && !allowNegative) {
    const sku = db.prepare(`SELECT p.name, p.code, s.color, s.size FROM product_skus s JOIN products p ON p.id=s.product_id WHERE s.id=?`).get(skuId);
    throw Object.assign(new Error(`库存不足: ${sku.name}(${sku.code}) ${sku.color}/${sku.size} 当前${cur.qty}, 需要${-change}`), { status: 400 });
  }
  db.prepare('UPDATE stocks SET qty=? WHERE warehouse_id=? AND sku_id=?').run(balance, warehouseId, skuId);
  db.prepare('INSERT INTO stock_flows (sku_id, warehouse_id, change, balance, biz_type, biz_no) VALUES (?,?,?,?,?,?)')
    .run(skuId, warehouseId, change, balance, bizType, bizNo);
  return balance;
}

export function changeAccountBalance(accountId, delta) {
  if (!accountId || !delta) return;
  db.prepare('UPDATE accounts SET balance = balance + ? WHERE id=?').run(delta, accountId);
}

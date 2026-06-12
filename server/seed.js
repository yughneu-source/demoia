// 演示数据: node seed.js (需在空库或已初始化库上运行, 幂等跳过)
import { db } from './db.js';
import { hashPassword } from './auth.js';

if (db.prepare('SELECT COUNT(*) c FROM products').get().c) {
  console.log('已存在商品数据, 跳过演示数据生成');
  process.exit(0);
}

db.exec('BEGIN');

// 用户/仓库/账户(若 bootstrap 未跑过)
if (!db.prepare('SELECT COUNT(*) c FROM users').get().c) {
  db.prepare("INSERT INTO users (username, password_hash, name, role) VALUES ('admin', ?, '老板', 'admin')").run(hashPassword('123456'));
}
db.prepare("INSERT INTO users (username, password_hash, name, role) VALUES ('zhang', ?, '张店长', 'manager')").run(hashPassword('123456'));
db.prepare("INSERT INTO users (username, password_hash, name, role) VALUES ('li', ?, '李店员', 'clerk')").run(hashPassword('123456'));
if (!db.prepare('SELECT COUNT(*) c FROM warehouses').get().c) db.prepare("INSERT INTO warehouses (name) VALUES ('总仓')").run();
db.prepare("INSERT INTO warehouses (name, remark) VALUES ('门店仓', '前店库存')").run();
if (!db.prepare('SELECT COUNT(*) c FROM accounts').get().c) {
  for (const [name, type] of [['现金', 'cash'], ['微信', 'wechat'], ['支付宝', 'alipay'], ['银行卡', 'bank']]) {
    db.prepare('INSERT INTO accounts (name, type) VALUES (?, ?)').run(name, type);
  }
}
db.prepare('INSERT OR IGNORE INTO shop (id, name) VALUES (1, ?)').run('我的店铺');
db.prepare("UPDATE shop SET name='秦风服饰批发行', contact='王老板', phone='13800138000', address='广州市白云区石井服装城A区101', ticket_footer='货品售出, 7天内凭小票可调换'").run();

// 分类/颜色/尺码
const cats = ['T恤', '衬衫', '牛仔裤', '连衣裙', '外套', '卫衣'];
for (const c of cats) db.prepare('INSERT INTO categories (name) VALUES (?)').run(c);
for (const c of ['黑色', '白色', '灰色', '藏青', '卡其', '红色']) db.prepare('INSERT INTO colors (name) VALUES (?)').run(c);
for (const s of ['S', 'M', 'L', 'XL', '2XL']) db.prepare('INSERT INTO sizes (name) VALUES (?)').run(s);

// 商品 + SKU
const products = [
  ['A001', '纯棉圆领短袖T恤', 1, 25, 18, 16, 12, ['黑色', '白色', '灰色'], ['M', 'L', 'XL']],
  ['A002', '重磅落肩宽松T恤', 1, 39, 29, 26, 19, ['黑色', '白色'], ['M', 'L', 'XL', '2XL']],
  ['B001', '免烫商务长袖衬衫', 2, 89, 62, 56, 38, ['白色', '藏青'], ['M', 'L', 'XL']],
  ['C001', '弹力修身直筒牛仔裤', 3, 99, 68, 62, 45, ['藏青', '黑色'], ['S', 'M', 'L', 'XL']],
  ['D001', '法式碎花连衣裙', 4, 129, 88, 79, 52, ['红色', '白色'], ['S', 'M', 'L']],
  ['E001', '工装连帽夹克外套', 5, 159, 112, 99, 70, ['卡其', '黑色'], ['M', 'L', 'XL']],
  ['F001', '加绒圆领卫衣', 6, 79, 55, 49, 32, ['黑色', '灰色'], ['M', 'L', 'XL', '2XL']],
];
const insP = db.prepare(`INSERT INTO products (code, name, category_id, retail_price, wholesale_price, vip_price, cost_price, min_stock)
  VALUES (?,?,?,?,?,?,?,10)`);
const insK = db.prepare('INSERT INTO product_skus (product_id, color, size, barcode) VALUES (?,?,?,?)');
for (const [code, name, cat, rp, wp, vp, cp, colors, sizes] of products) {
  const pid = insP.run(code, name, cat, rp, wp, vp, cp).lastInsertRowid;
  for (const c of colors) for (const s of sizes) insK.run(pid, c, s, `${code}-${c}-${s}`);
}

// 客户/供应商
const customers = [
  ['散客', '', 'retail'], ['老陈服装店', '13900001111', 'wholesale'], ['潮流前线(连锁)', '13900002222', 'vip'],
  ['小美精品屋', '13900003333', 'wholesale'], ['优衣社区店', '13900004444', 'wholesale'],
];
for (const [name, phone, level] of customers) db.prepare('INSERT INTO customers (name, phone, level) VALUES (?,?,?)').run(name, phone, level);
const suppliers = [
  ['广州十三行批发商行', '阿强', '13700001111'], ['杭州四季青服饰', '刘姐', '13700002222'], ['东莞针织厂直供', '黄厂长', '13700003333'],
];
for (const [name, contact, phone] of suppliers) db.prepare('INSERT INTO suppliers (name, contact, phone) VALUES (?,?,?)').run(name, contact, phone);

db.exec('COMMIT');
console.log('演示基础数据已生成: 账号 admin/123456 (老板), zhang/123456 (店长), li/123456 (店员)');
console.log('提示: 库存为0, 请先通过【采购进货】入库后再开销售单, 或直接做一次盘点录入期初库存');

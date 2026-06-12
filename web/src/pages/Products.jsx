import React, { useState } from 'react';
import { Table, Input, Button, Space, Tag, Modal, Form, Select, InputNumber, message, Popconfirm, Drawer, Descriptions, Upload, Image } from 'antd';
import { UploadOutlined, DownloadOutlined, BarcodeOutlined } from '@ant-design/icons';
import http from '../api/http';
import { useTable, useOptions, fmtMoney, downloadCsv, parseCsv } from '../components/hooks';
import BarcodePrint from '../components/BarcodePrint.jsx';

// 图片压缩为最长边320的jpeg base64
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => {
      const scale = Math.min(1, 320 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

export default function Products() {
  const { data, loading, pagination, search, load } = useTable('/products');
  const [categories] = useOptions('/base/categories');
  const [colors] = useOptions('/base/colors');
  const [sizes] = useOptions('/base/sizes');
  const [keyword, setKeyword] = useState('');
  const [categoryId, setCategoryId] = useState();
  const [editing, setEditing] = useState(null);   // null | {} 新增 | 商品对象
  const [detail, setDetail] = useState(null);
  const [barcodeProduct, setBarcodeProduct] = useState(null);
  const [image, setImage] = useState('');
  const [importing, setImporting] = useState(false);
  const [form] = Form.useForm();

  const doImport = async (file) => {
    setImporting(true);
    try {
      const rows = parseCsv(await file.text());
      if (!rows.length) return message.warning('文件无有效数据，表头需含: 货号,品名(可选: 分类,单位,零售价,批发价,大客户价,成本价,颜色,尺码,库存下限,备注; 颜色尺码用|分隔)');
      const res = await http.post('/products/import', { rows });
      Modal.info({
        title: '导入完成',
        content: <div>新建 {res.created} 款，跳过已存在 {res.skipped} 款{res.errors?.length > 0 && <div style={{ color: '#cf1322' }}>{res.errors.join('；')}</div>}</div>,
      });
      load();
    } finally {
      setImporting(false);
    }
    return false;
  };

  const openEdit = async (record) => {
    if (record) {
      const full = await http.get(`/products/${record.id}`);
      form.setFieldsValue({ ...full, colors: [...new Set(full.skus.map((s) => s.color).filter(Boolean))], sizes: [...new Set(full.skus.map((s) => s.size).filter(Boolean))] });
      setImage(full.image || '');
      setEditing(full);
    } else {
      form.resetFields();
      setImage('');
      setEditing({});
    }
  };

  const save = async () => {
    const vals = await form.validateFields();
    vals.image = image;
    if (editing.id) {
      await http.put(`/products/${editing.id}`, vals);
      message.success('已保存（新增颜色/尺码会补建SKU，原SKU保留）');
    } else {
      await http.post('/products', vals);
      message.success('商品已创建');
    }
    setEditing(null);
    load();
  };

  const remove = async (id) => {
    await http.delete(`/products/${id}`);
    message.success('已删除');
    load();
  };

  const showDetail = async (record) => setDetail(await http.get(`/products/${record.id}`));

  return (
    <div>
      <Space style={{ marginBottom: 12 }} wrap>
        <h2 style={{ margin: 0 }}>商品列表</h2>
        <Input placeholder="货号/品名/条码" value={keyword} onChange={(e) => setKeyword(e.target.value)} onPressEnter={() => search({ keyword, category_id: categoryId })} allowClear style={{ width: 200 }} />
        <Select placeholder="分类" allowClear style={{ width: 140 }} value={categoryId} onChange={setCategoryId}
          options={categories.map((c) => ({ value: c.id, label: c.name }))} />
        <Button type="primary" onClick={() => search({ keyword, category_id: categoryId })}>查询</Button>
        <Button onClick={() => openEdit(null)}>+ 新增商品</Button>
        <Upload accept=".csv" showUploadList={false} beforeUpload={doImport}>
          <Button icon={<UploadOutlined />} loading={importing}>导入CSV</Button>
        </Upload>
        <Button icon={<DownloadOutlined />} onClick={() => downloadCsv('/export/products', { _filename: '商品资料' })}>导出CSV</Button>
      </Space>
      <Table
        rowKey="id" size="small" loading={loading} dataSource={data.rows} pagination={pagination}
        columns={[
          { title: '图片', dataIndex: 'image', width: 56, render: (v) => v ? <Image src={v} width={36} height={36} style={{ objectFit: 'cover', borderRadius: 4 }} /> : <span style={{ color: '#ccc' }}>无</span> },
          { title: '货号', dataIndex: 'code', render: (v, r) => <a onClick={() => showDetail(r)}>{v}</a> },
          { title: '品名', dataIndex: 'name', ellipsis: true },
          { title: '分类', dataIndex: 'category_name', render: (v) => v || '-' },
          { title: '零售价', dataIndex: 'retail_price', align: 'right', render: fmtMoney },
          { title: '批发价', dataIndex: 'wholesale_price', align: 'right', render: fmtMoney },
          { title: '大客户价', dataIndex: 'vip_price', align: 'right', render: fmtMoney },
          { title: '成本价', dataIndex: 'cost_price', align: 'right', render: fmtMoney },
          {
            title: '总库存', dataIndex: 'total_stock', align: 'right',
            render: (v, r) => <span style={{ color: r.min_stock > 0 && v < r.min_stock ? '#cf1322' : undefined }}>{v}{r.min_stock > 0 && v < r.min_stock && ' ⚠'}</span>,
          },
          { title: '状态', dataIndex: 'status', render: (v) => (v ? <Tag color="green">在售</Tag> : <Tag>停用</Tag>) },
          {
            title: '操作', width: 120,
            render: (_, r) => (
              <Space>
                <a onClick={() => openEdit(r)}>编辑</a>
                <a onClick={async () => setBarcodeProduct(await http.get(`/products/${r.id}`))} title="打印条码标签"><BarcodeOutlined /></a>
                <Popconfirm title="确定删除该商品？（有单据的商品不可删）" onConfirm={() => remove(r.id)}><a style={{ color: '#cf1322' }}>删除</a></Popconfirm>
              </Space>
            ),
          },
        ]}
      />

      <Modal title={editing?.id ? '编辑商品' : '新增商品'} open={!!editing} onOk={save} onCancel={() => setEditing(null)} width={720} destroyOnClose>
        <Form form={form} layout="vertical">
          <Space size="middle" wrap>
            <Form.Item name="code" label="货号" rules={[{ required: true, message: '必填' }]}><Input style={{ width: 150 }} placeholder="如 A003" /></Form.Item>
            <Form.Item name="name" label="品名" rules={[{ required: true, message: '必填' }]}><Input style={{ width: 240 }} /></Form.Item>
            <Form.Item name="category_id" label="分类"><Select style={{ width: 130 }} allowClear options={categories.map((c) => ({ value: c.id, label: c.name }))} /></Form.Item>
            <Form.Item name="unit" label="单位" initialValue="件"><Input style={{ width: 70 }} /></Form.Item>
          </Space>
          <Space size="middle" wrap>
            <Form.Item name="retail_price" label="零售价" rules={[{ required: true, message: '必填' }]}><InputNumber min={0} prefix="¥" style={{ width: 120 }} /></Form.Item>
            <Form.Item name="wholesale_price" label="批发价"><InputNumber min={0} prefix="¥" style={{ width: 120 }} /></Form.Item>
            <Form.Item name="vip_price" label="大客户价"><InputNumber min={0} prefix="¥" style={{ width: 120 }} /></Form.Item>
            <Form.Item name="cost_price" label="成本价(进货自动加权)"><InputNumber min={0} prefix="¥" style={{ width: 150 }} /></Form.Item>
          </Space>
          <Space size="middle" wrap>
            <Form.Item name="colors" label="颜色(留空则无颜色规格)"><Select mode="multiple" style={{ width: 280 }} options={colors.map((c) => ({ value: c.name, label: c.name }))} placeholder="选择颜色" /></Form.Item>
            <Form.Item name="sizes" label="尺码"><Select mode="multiple" style={{ width: 280 }} options={sizes.map((s) => ({ value: s.name, label: s.name }))} placeholder="选择尺码" /></Form.Item>
          </Space>
          <Space size="middle" wrap>
            <Form.Item name="min_stock" label="库存下限预警"><InputNumber min={0} style={{ width: 120 }} /></Form.Item>
            <Form.Item name="max_stock" label="库存上限预警"><InputNumber min={0} style={{ width: 120 }} /></Form.Item>
            {editing?.id && <Form.Item name="status" label="状态" initialValue={1}><Select style={{ width: 100 }} options={[{ value: 1, label: '在售' }, { value: 0, label: '停用' }]} /></Form.Item>}
          </Space>
          <Form.Item label="商品图片">
            <Space align="start">
              {image && <Image src={image} width={64} height={64} style={{ objectFit: 'cover', borderRadius: 4 }} />}
              <Upload accept="image/*" showUploadList={false}
                beforeUpload={async (f) => { setImage(await compressImage(f)); return false; }}>
                <Button icon={<UploadOutlined />}>{image ? '更换图片' : '上传图片'}</Button>
              </Upload>
              {image && <Button onClick={() => setImage('')}>移除</Button>}
            </Space>
          </Form.Item>
          <Form.Item name="remark" label="备注"><Input.TextArea rows={2} /></Form.Item>
        </Form>
      </Modal>
      <BarcodePrint product={barcodeProduct} open={!!barcodeProduct} onClose={() => setBarcodeProduct(null)} />

      <Drawer title={detail && `${detail.code} ${detail.name}`} open={!!detail} onClose={() => setDetail(null)} width={620}>
        {detail && (
          <>
            <Descriptions size="small" column={2} style={{ marginBottom: 12 }}>
              <Descriptions.Item label="零售价">{fmtMoney(detail.retail_price)}</Descriptions.Item>
              <Descriptions.Item label="批发价">{fmtMoney(detail.wholesale_price)}</Descriptions.Item>
              <Descriptions.Item label="大客户价">{fmtMoney(detail.vip_price)}</Descriptions.Item>
              <Descriptions.Item label="成本价">{fmtMoney(detail.cost_price)}</Descriptions.Item>
            </Descriptions>
            <Table
              size="small" rowKey="id" pagination={false}
              dataSource={detail.skus}
              columns={[
                { title: '颜色', dataIndex: 'color', render: (v) => v || '-' },
                { title: '尺码', dataIndex: 'size', render: (v) => v || '-' },
                { title: '条码', dataIndex: 'barcode' },
                { title: '总库存', dataIndex: 'total_stock', align: 'right' },
              ]}
            />
          </>
        )}
      </Drawer>
    </div>
  );
}

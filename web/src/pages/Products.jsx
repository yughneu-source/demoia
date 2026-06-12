import React, { useState } from 'react';
import { Table, Input, Button, Space, Tag, Modal, Form, Select, InputNumber, message, Popconfirm, Drawer, Descriptions } from 'antd';
import http from '../api/http';
import { useTable, useOptions, fmtMoney } from '../components/hooks';

export default function Products() {
  const { data, loading, pagination, search, load } = useTable('/products');
  const [categories] = useOptions('/base/categories');
  const [colors] = useOptions('/base/colors');
  const [sizes] = useOptions('/base/sizes');
  const [keyword, setKeyword] = useState('');
  const [categoryId, setCategoryId] = useState();
  const [editing, setEditing] = useState(null);   // null | {} 新增 | 商品对象
  const [detail, setDetail] = useState(null);
  const [form] = Form.useForm();

  const openEdit = async (record) => {
    if (record) {
      const full = await http.get(`/products/${record.id}`);
      form.setFieldsValue({ ...full, colors: [...new Set(full.skus.map((s) => s.color).filter(Boolean))], sizes: [...new Set(full.skus.map((s) => s.size).filter(Boolean))] });
      setEditing(full);
    } else {
      form.resetFields();
      setEditing({});
    }
  };

  const save = async () => {
    const vals = await form.validateFields();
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
      </Space>
      <Table
        rowKey="id" size="small" loading={loading} dataSource={data.rows} pagination={pagination}
        columns={[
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
          <Form.Item name="remark" label="备注"><Input.TextArea rows={2} /></Form.Item>
        </Form>
      </Modal>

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

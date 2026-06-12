import React, { useState } from 'react';
import { Table, Input, Button, Space, Tag, Modal, Form, Select, message, Drawer, Checkbox, Descriptions } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import http from '../api/http';
import { useTable, fmtMoney, LEVELS, downloadCsv } from '../components/hooks';

const META = {
  customers: { title: '客户管理', name: '客户', debtLabel: '欠款(应收)', stmtTypes: { sale: '销货', sale_return: '销售退货', receive: '收款' } },
  suppliers: { title: '供应商管理', name: '供应商', debtLabel: '应付欠款', stmtTypes: { purchase: '进货', purchase_return: '采购退货', pay: '付款' } },
};

export default function Partners({ kind }) {
  const meta = META[kind];
  const isCustomer = kind === 'customers';
  const [sp] = useSearchParams();
  const { data, loading, pagination, search, load } = useTable(`/partners/${kind}`, { has_debt: sp.get('has_debt') || undefined });
  const [keyword, setKeyword] = useState('');
  const [hasDebt, setHasDebt] = useState(sp.get('has_debt') === '1');
  const [editing, setEditing] = useState(null);
  const [stmt, setStmt] = useState(null);
  const [form] = Form.useForm();

  const save = async () => {
    const vals = await form.validateFields();
    if (editing.id) await http.put(`/partners/${kind}/${editing.id}`, vals);
    else await http.post(`/partners/${kind}`, vals);
    message.success('已保存');
    setEditing(null);
    load();
  };

  const openStmt = async (r) => setStmt(await http.get(`/partners/${kind}/${r.id}/statement`));

  return (
    <div>
      <Space style={{ marginBottom: 12 }} wrap>
        <h2 style={{ margin: 0 }}>{meta.title}</h2>
        <Input placeholder="名称/电话" value={keyword} onChange={(e) => setKeyword(e.target.value)}
          onPressEnter={() => search({ keyword, has_debt: hasDebt ? '1' : undefined })} allowClear style={{ width: 180 }} />
        <Checkbox checked={hasDebt} onChange={(e) => setHasDebt(e.target.checked)}>仅看有欠款</Checkbox>
        <Button type="primary" onClick={() => search({ keyword, has_debt: hasDebt ? '1' : undefined })}>查询</Button>
        <Button onClick={() => { form.resetFields(); setEditing({}); }}>+ 新增{meta.name}</Button>
        <Button icon={<DownloadOutlined />} onClick={() => downloadCsv(`/export/${kind}`, { _filename: meta.title })}>导出</Button>
        <span style={{ color: '#999' }}>{meta.debtLabel}合计: <b style={{ color: '#fa8c16' }}>{fmtMoney(data.sumDebt)}</b></span>
      </Space>
      <Table
        rowKey="id" size="small" loading={loading} dataSource={data.rows} pagination={pagination}
        columns={[
          { title: '名称', dataIndex: 'name', render: (v, r) => <a onClick={() => openStmt(r)}>{v}</a> },
          ...(isCustomer
            ? [{ title: '等级', dataIndex: 'level', render: (v) => <Tag color={{ retail: 'default', wholesale: 'blue', vip: 'gold' }[v]}>{LEVELS[v]}</Tag> }]
            : [{ title: '联系人', dataIndex: 'contact' }]),
          { title: '电话', dataIndex: 'phone' },
          { title: '地址', dataIndex: 'address', ellipsis: true },
          { title: meta.debtLabel, dataIndex: 'debt', align: 'right', render: (v) => <b style={{ color: v > 0 ? '#fa8c16' : v < 0 ? '#3f8600' : undefined }}>{fmtMoney(v)}</b> },
          { title: '状态', dataIndex: 'status', render: (v) => (v ? <Tag color="green">正常</Tag> : <Tag>停用</Tag>) },
          {
            title: '操作', width: 130,
            render: (_, r) => (
              <Space>
                <a onClick={() => { form.setFieldsValue(r); setEditing(r); }}>编辑</a>
                <a onClick={() => openStmt(r)}>对账单</a>
              </Space>
            ),
          },
        ]}
      />

      <Modal title={editing?.id ? `编辑${meta.name}` : `新增${meta.name}`} open={!!editing} onOk={save} onCancel={() => setEditing(null)} destroyOnClose>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '必填' }]}><Input /></Form.Item>
          {isCustomer ? (
            <Form.Item name="level" label="客户等级(决定开单默认取价)" initialValue="retail">
              <Select options={Object.entries(LEVELS).map(([v, l]) => ({ value: v, label: l }))} />
            </Form.Item>
          ) : (
            <Form.Item name="contact" label="联系人"><Input /></Form.Item>
          )}
          <Form.Item name="phone" label="电话"><Input /></Form.Item>
          <Form.Item name="address" label="地址"><Input /></Form.Item>
          <Form.Item name="remark" label="备注"><Input.TextArea rows={2} /></Form.Item>
          {editing?.id && <Form.Item name="status" label="状态" initialValue={1}><Select options={[{ value: 1, label: '正常' }, { value: 0, label: '停用' }]} /></Form.Item>}
        </Form>
      </Modal>

      <Drawer title={`对账单 - ${stmt?.customer?.name || stmt?.supplier?.name || ''}`} open={!!stmt} onClose={() => setStmt(null)} width={680}>
        {stmt && (
          <>
            <Descriptions size="small" column={2} style={{ marginBottom: 12 }}>
              <Descriptions.Item label="当前欠款"><b style={{ color: '#fa8c16' }}>{fmtMoney((stmt.customer || stmt.supplier).debt)}</b></Descriptions.Item>
              <Descriptions.Item label="电话">{(stmt.customer || stmt.supplier).phone || '-'}</Descriptions.Item>
            </Descriptions>
            <Table
              size="small" rowKey="no" pagination={false} dataSource={stmt.rows}
              columns={[
                { title: '时间', dataIndex: 'created_at', width: 160 },
                { title: '类型', dataIndex: 'type', render: (v) => meta.stmtTypes[v] || v },
                { title: '单号', dataIndex: 'no' },
                { title: '金额', dataIndex: 'amount', align: 'right', render: fmtMoney },
                { title: '实收付', dataIndex: 'paid_amount', align: 'right', render: fmtMoney },
                { title: '挂账', dataIndex: 'debt_amount', align: 'right', render: (v) => <span style={{ color: v ? '#fa8c16' : undefined }}>{fmtMoney(v)}</span> },
              ]}
            />
          </>
        )}
      </Drawer>
    </div>
  );
}

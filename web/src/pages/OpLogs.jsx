import React from 'react';
import { Table, Tag } from 'antd';
import { useTable } from '../components/hooks';

export default function OpLogs() {
  const { data, loading, pagination } = useTable('/base/oplogs', { pageSize: 50 });
  return (
    <div>
      <h2 style={{ marginTop: 0 }}>操作日志</h2>
      <Table
        rowKey="id" size="small" loading={loading} dataSource={data.rows} pagination={pagination}
        columns={[
          { title: '时间', dataIndex: 'created_at', width: 170 },
          { title: '操作人', dataIndex: 'user_name', width: 120 },
          { title: '动作', dataIndex: 'action', width: 160, render: (v) => <Tag>{v}</Tag> },
          { title: '内容', dataIndex: 'detail' },
        ]}
      />
    </div>
  );
}

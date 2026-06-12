import React, { useState } from 'react';
import { Row, Col, Card, List, Input, Button, Space, Popconfirm, message } from 'antd';
import http from '../api/http';
import { useOptions } from '../components/hooks';

function SimpleList({ title, url, items, reload, placeholder }) {
  const [name, setName] = useState('');
  const add = async () => {
    if (!name.trim()) return;
    await http.post(url, { name: name.trim() });
    setName('');
    reload();
  };
  const remove = async (id) => {
    await http.delete(`${url}/${id}`);
    message.success('已删除');
    reload();
  };
  return (
    <Card title={title} size="small">
      <Space.Compact style={{ width: '100%', marginBottom: 8 }}>
        <Input placeholder={placeholder} value={name} onChange={(e) => setName(e.target.value)} onPressEnter={add} />
        <Button type="primary" onClick={add}>添加</Button>
      </Space.Compact>
      <List
        size="small" dataSource={items}
        renderItem={(it) => (
          <List.Item actions={[
            <Popconfirm key="d" title="确定删除？" onConfirm={() => remove(it.id)}><a style={{ color: '#cf1322' }}>删除</a></Popconfirm>,
          ]}>{it.name}</List.Item>
        )}
      />
    </Card>
  );
}

export default function Categories() {
  const [categories, reloadCats] = useOptions('/base/categories');
  const [colors, reloadColors] = useOptions('/base/colors');
  const [sizes, reloadSizes] = useOptions('/base/sizes');
  return (
    <div>
      <h2 style={{ marginTop: 0 }}>基础资料：分类 / 颜色 / 尺码</h2>
      <Row gutter={16}>
        <Col span={8}><SimpleList title="商品分类" url="/base/categories" items={categories} reload={reloadCats} placeholder="如: 卫衣" /></Col>
        <Col span={8}><SimpleList title="颜色" url="/base/colors" items={colors} reload={reloadColors} placeholder="如: 米白" /></Col>
        <Col span={8}><SimpleList title="尺码" url="/base/sizes" items={sizes} reload={reloadSizes} placeholder="如: 3XL" /></Col>
      </Row>
    </div>
  );
}

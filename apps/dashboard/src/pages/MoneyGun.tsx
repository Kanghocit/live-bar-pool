import { useEffect, useState } from 'react';
import { Button, Card, Form, Input, InputNumber, Space, Switch, Typography, message } from 'antd';
import type { MoneyGunConfig } from '@neon/contracts';
import { api } from '../api/client';

export default function MoneyGunPage() {
  const [form] = Form.useForm<MoneyGunConfig>();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api
      .getConfig()
      .then((c) => form.setFieldsValue(c.moneyGun))
      .catch(() => message.error('Failed to load Money Gun config'));
  }, [form]);

  const onSave = async () => {
    setLoading(true);
    try {
      const values = await form.validateFields();
      const next = await api.patchMoneyGun(values);
      form.setFieldsValue(next);
      message.success('Money Gun settings saved');
    } catch {
      message.error('Save failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <div>
        <Typography.Title level={3}>Money Gun</Typography.Title>
        <Typography.Paragraph type="secondary">
          Per-user gift threshold (single gift qualifies — no multi-viewer sum).
        </Typography.Paragraph>
      </div>
      <Card style={{ maxWidth: 560 }}>
        <Form form={form} layout="vertical" initialValues={{ enabled: true }}>
          <Form.Item name="enabled" label="Enabled" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item name="giftThreshold" label="Gift threshold (diamonds)" rules={[{ required: true }]}>
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="duration" label="Duration (ms)">
            <InputNumber min={1000} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="cooldown" label="Cooldown (ms)">
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="maxQueueSize" label="Max queue size">
            <InputNumber min={1} max={50} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="particleLimit" label="Particle limit">
            <InputNumber min={20} max={1000} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="podiumId" label="Podium ID">
            <Input />
          </Form.Item>
          <Form.Item name="characterId" label="Character ID">
            <Input />
          </Form.Item>
          <Button type="primary" loading={loading} onClick={() => void onSave()}>
            Save
          </Button>
        </Form>
      </Card>
    </Space>
  );
}

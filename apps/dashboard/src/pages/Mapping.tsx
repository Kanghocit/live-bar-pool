import { useEffect, useState } from 'react';
import { Button, Form, Input, InputNumber, Select, Space, Switch, Table, Typography, message } from 'antd';
import type { MappingRule, GameAction } from '@neon/contracts';
import { api } from '../api/client';

const ACTIONS: GameAction[] = ['join_bar', 'join_pool', 'join_rest', 'water_slide', 'diving', 'money_gun'];

export default function MappingPage() {
  const [rules, setRules] = useState<MappingRule[]>([]);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const cfg = await api.getConfig();
    setRules(cfg.mappings);
  };

  useEffect(() => {
    void load().catch(() => message.error('Failed to load mappings'));
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const next = await api.putMappings(rules);
      setRules(next);
      message.success('Mappings saved');
    } catch {
      message.error('Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <div>
        <Typography.Title level={3}>Event Mapping</Typography.Title>
        <Typography.Paragraph type="secondary">
          Map chat / gift rules → water_slide, diving, or money_gun.
        </Typography.Paragraph>
      </div>
      <Table
        rowKey="id"
        dataSource={rules}
        pagination={false}
        columns={[
          {
            title: 'On',
            dataIndex: 'enabled',
            width: 70,
            render: (v, row) => (
              <Switch
                checked={v}
                onChange={(checked) =>
                  setRules((rs) => rs.map((r) => (r.id === row.id ? { ...r, enabled: checked } : r)))
                }
              />
            ),
          },
          { title: 'Source', dataIndex: 'source', width: 100 },
          {
            title: 'Trigger',
            dataIndex: 'trigger',
            render: (v, row) => (
              <Input
                value={v}
                onChange={(e) =>
                  setRules((rs) => rs.map((r) => (r.id === row.id ? { ...r, trigger: e.target.value } : r)))
                }
              />
            ),
          },
          {
            title: 'Action',
            dataIndex: 'action',
            width: 160,
            render: (v, row) => (
              <Select
                value={v}
                style={{ width: 140 }}
                options={ACTIONS.map((a) => ({ value: a, label: a }))}
                onChange={(action) =>
                  setRules((rs) => rs.map((r) => (r.id === row.id ? { ...r, action } : r)))
                }
              />
            ),
          },
          {
            title: 'Min 💎',
            dataIndex: 'minDiamonds',
            width: 100,
            render: (v, row) => (
              <InputNumber
                value={v}
                min={0}
                onChange={(n) =>
                  setRules((rs) =>
                    rs.map((r) => (r.id === row.id ? { ...r, minDiamonds: Number(n) || 0 } : r)),
                  )
                }
              />
            ),
          },
          {
            title: 'Duration ms',
            dataIndex: 'durationMs',
            width: 120,
            render: (v, row) => (
              <InputNumber
                value={v}
                min={500}
                onChange={(n) =>
                  setRules((rs) =>
                    rs.map((r) => (r.id === row.id ? { ...r, durationMs: Number(n) || 1000 } : r)),
                  )
                }
              />
            ),
          },
        ]}
      />
      <Form layout="inline">
        <Button
          onClick={() =>
            setRules((rs) => [
              ...rs,
              {
                id: `rule-${Date.now()}`,
                enabled: true,
                source: 'chat',
                trigger: 'hello',
                match: 'contains',
                action: 'water_slide',
                durationMs: 5000,
                label: 'New rule',
              },
            ])
          }
        >
          Add rule
        </Button>
        <Button type="primary" loading={saving} onClick={() => void save()}>
          Save mappings
        </Button>
      </Form>
    </Space>
  );
}

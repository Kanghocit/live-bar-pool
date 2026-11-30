import { useEffect, useState } from 'react';
import { Badge, Button, Card, Col, Input, InputNumber, Row, Space, Switch, Tag, Typography, message } from 'antd';
import type { EventLogEntry, GiftTierConfig } from '@neon/contracts';
import { DEFAULT_GIFT_TIERS } from '@neon/contracts';
import { api } from '../api/client';

/** Game overlay URL: same origin in `npm run live`, the Vite game server in dev. */
const GAME_URL = import.meta.env.PROD
  ? `${location.origin}/`
  : (import.meta.env.VITE_GAME_URL as string) || 'http://127.0.0.1:5173/';

const GIFTS = [
  { name: 'Rose', diamonds: 1, label: 'Rose · 1' },
  { name: 'Finger Heart', diamonds: 5, label: 'Tim · 5' },
  { name: 'Universe', diamonds: 50, label: 'Universe · 50' },
  { name: 'Galaxy', diamonds: 1000, label: 'Galaxy · 1k' },
];

interface LogLine {
  id: string;
  at: number;
  text: string;
  ok: boolean;
}

function describe(entry: EventLogEntry): LogLine {
  const who = entry.inbound?.nickname || entry.command?.donorName || '?';
  const said = entry.inbound?.comment || entry.inbound?.giftName || entry.inbound?.type || '';
  const did = entry.command?.action;
  const ok = entry.result === 'accepted' || entry.result === 'queued';
  const outcome = did ? `→ ${did}` : `(${entry.result}${entry.reason ? `: ${entry.reason}` : ''})`;
  return { id: entry.id, at: entry.at, ok, text: `${who} · ${said} ${outcome}` };
}

export default function ControlPage() {
  const [viewer, setViewer] = useState('Khach01');
  const [chat, setChat] = useState('');
  const [djThreshold, setDjThreshold] = useState<number | null>(null);
  const [gunThreshold, setGunThreshold] = useState<number | null>(null);
  const [giftTiers, setGiftTiers] = useState<GiftTierConfig[]>(DEFAULT_GIFT_TIERS);
  const [showWings, setShowWings] = useState(true);
  const [adapter, setAdapter] = useState<{ status?: string; forwarded?: number; lastError?: string } | null>(null);
  const [clients, setClients] = useState(0);
  const [log, setLog] = useState<LogLine[]>([]);
  const [clearedAt, setClearedAt] = useState(0);

  useEffect(() => {
    api
      .getConfig()
      .then((c) => {
        setDjThreshold(c.djThreshold);
        setGunThreshold(c.moneyGun.giftThreshold);
        setGiftTiers(c.giftTiers?.length ? c.giftTiers : DEFAULT_GIFT_TIERS);
        setShowWings(c.showWings !== false);
      })
      .catch(() => undefined);
  }, []);

  const saveDjThreshold = async (value: number) => {
    try {
      const next = await api.putConfig({ djThreshold: value });
      setDjThreshold(next.djThreshold);
      message.success(`Lên DJ khi đủ ${next.djThreshold} 💎`);
    } catch (e) {
      message.error(String(e));
    }
  };

  const saveGunThreshold = async (value: number) => {
    try {
      const next = await api.patchMoneyGun({ giftThreshold: Math.max(1, value) });
      setGunThreshold(next.giftThreshold);
      message.success(`Money Gun khi đủ ${next.giftThreshold} 💎`);
    } catch (e) {
      message.error(String(e));
    }
  };

  const saveGiftTiers = async (tiers: GiftTierConfig[]) => {
    try {
      const next = await api.putConfig({ giftTiers: tiers });
      setGiftTiers(next.giftTiers);
      message.success('Đã lưu mức kim cương cho từng cánh');
    } catch (e) {
      message.error(String(e));
    }
  };

  const saveShowWings = async (visible: boolean) => {
    setShowWings(visible);
    try {
      const next = await api.putConfig({ showWings: visible });
      setShowWings(next.showWings);
      message.success(next.showWings ? 'Hiện cánh' : 'Ẩn cánh');
    } catch (e) {
      setShowWings(!visible);
      message.error(String(e));
    }
  };

  useEffect(() => {
    const tick = async () => {
      setAdapter(await api.adapterStatus());
      try {
        setClients((await api.getStatus()).clients);
        const entries = await api.getLogs(40);
        setLog(
          entries
            .filter((e) => e.at > clearedAt)
            .sort((a, b) => b.at - a.at)
            .map(describe),
        );
      } catch {
        setClients(0);
      }
    };
    void tick();
    const id = setInterval(tick, 3000);
    return () => clearInterval(id);
  }, [clearedAt]);

  const push = (entry: EventLogEntry) =>
    setLog((prev) => [describe(entry), ...prev.filter((l) => l.id !== entry.id)].slice(0, 40));

  /** A stable userId per name, so a viewer's gifts add up and they keep one character. */
  const asViewer = (name = viewer) => ({
    nickname: name,
    userId: `test-${name}`,
    uniqueId: `test_${name}`,
    eventId: `ctl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  });

  const sendChat = async (comment: string, name = viewer) => {
    try {
      push((await api.mock({ type: 'chat', comment, ...asViewer(name) })).result);
    } catch (e) {
      message.error(String(e));
    }
  };

  const sendGift = async (giftName: string, diamondCount: number) => {
    try {
      push((await api.mock({ type: 'gift', giftName, diamondCount, ...asViewer() })).result);
    } catch (e) {
      message.error(String(e));
    }
  };

  const fill = async (comment: string, count: number) => {
    for (let i = 0; i < count; i++) {
      await sendChat(comment, `Bot${String(Math.floor(Math.random() * 900) + 100)}`);
    }
  };

  const connected = adapter?.status === 'connected';

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <div>
        <Typography.Title level={3} style={{ marginBottom: 4 }}>
          Điều khiển
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
          Mở overlay cho OBS, theo dõi kết nối TikFinity, và thử mọi hành động như người xem thật.
        </Typography.Paragraph>
      </div>

      <Card size="small">
        <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space wrap>
            <Typography.Text type="secondary">Overlay 9:16</Typography.Text>
            <Typography.Text code copyable>
              {GAME_URL}
            </Typography.Text>
          </Space>
          <Button type="primary" onClick={() => window.open(GAME_URL, '_blank')}>
            Mở overlay
          </Button>
        </Space>
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={8}>
          <Card title="1 · TikTok LIVE" style={{ height: '100%' }}>
            <Space direction="vertical" style={{ width: '100%' }}>
              <Space>
                <Badge status={connected ? 'success' : 'warning'} />
                <Typography.Text strong>TikFinity {connected ? 'đã kết nối' : 'chưa kết nối'}</Typography.Text>
              </Space>
              <Space wrap>
                <Tag>đã chuyển {adapter?.forwarded ?? 0} sự kiện</Tag>
                <Tag color={clients > 0 ? 'cyan' : 'default'}>{clients} màn hình game</Tag>
              </Space>
              {!connected && (
                <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
                  Mở TikFinity, bật WebSocket ở cổng 21213 rồi lên LIVE. Server tự thử kết nối lại mỗi 3 giây.
                </Typography.Paragraph>
              )}
              {adapter?.lastError && !connected && (
                <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                  {adapter.lastError}
                </Typography.Text>
              )}
              <Space wrap style={{ marginTop: 8 }}>
                <Typography.Text type="secondary">Được gõ dj khi tổng quà phiên đạt</Typography.Text>
                <InputNumber
                  min={0}
                  value={djThreshold ?? undefined}
                  addonAfter="💎"
                  style={{ width: 130 }}
                  onChange={(v) => setDjThreshold(Number(v) || 0)}
                  onBlur={() => djThreshold != null && void saveDjThreshold(djThreshold)}
                  onPressEnter={() => djThreshold != null && void saveDjThreshold(djThreshold)}
                />
              </Space>
              <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                Đặt 0 để tắt. Người đủ mức gõ dj sẽ thay DJ đang đứng; gõ nghỉ dj thì DJ cũ quay lại.
              </Typography.Text>
            </Space>
          </Card>
        </Col>

        <Col xs={24} lg={16}>
          <Card title="2 · Test Lab">
            <Space direction="vertical" size="middle" style={{ width: '100%' }}>
              <Space wrap>
                <Typography.Text type="secondary">Người xem</Typography.Text>
                <Input value={viewer} onChange={(e) => setViewer(e.target.value || 'Khach01')} style={{ width: 160 }} />
              </Space>

              <div>
                <Typography.Text type="secondary">Khu vực</Typography.Text>
                <Space wrap style={{ display: 'flex', marginTop: 6 }}>
                  <Button onClick={() => void sendChat('hey')}>Gõ hey → lên sàn bar</Button>
                  <Button onClick={() => void sendChat('bơi')}>Gõ bơi → xuống hồ</Button>
                  <Button onClick={() => void sendChat('nằm nghỉ')}>Gõ nằm nghỉ → ghế nằm</Button>
                  <Button onClick={() => void sendChat('slide')}>Trượt nước</Button>
                  <Button onClick={() => void sendChat('dive')}>Nhảy cầu</Button>
                  <Button onClick={() => void sendChat('dj')}>Gõ dj → lên DJ</Button>
                  <Button onClick={() => void sendChat('nghỉ dj')}>Gõ nghỉ dj</Button>
                  <Button onClick={() => void sendChat('đổi nv')}>Gõ đổi nv → đổi nhân vật</Button>
                </Space>
              </div>

              <div>
                <Typography.Text type="secondary">
                  Quà: cộng dồn tới Money Gun {gunThreshold ?? '…'} 💎 · cánh{' '}
                  {giftTiers.map((t) => t.min).join('/')} 💎 · đủ {djThreshold ?? '…'} 💎 được gõ dj
                </Typography.Text>
                <Space wrap style={{ display: 'flex', marginTop: 6 }}>
                  {GIFTS.map((g) => (
                    <Button key={g.name} onClick={() => void sendGift(g.name, g.diamonds)}>
                      {g.label}
                    </Button>
                  ))}
                </Space>
              </div>

              <div>
                <Typography.Text type="secondary">Chat tự do</Typography.Text>
                <Space wrap style={{ display: 'flex', marginTop: 6 }}>
                  <Input
                    placeholder="Nội dung chat…"
                    value={chat}
                    onChange={(e) => setChat(e.target.value)}
                    onPressEnter={() => chat && void sendChat(chat)}
                    style={{ width: 220 }}
                  />
                  <Button type="primary" disabled={!chat} onClick={() => void sendChat(chat)}>
                    Gửi chat
                  </Button>
                </Space>
              </div>

              <div>
                <Typography.Text type="secondary">Lấp đầy</Typography.Text>
                <Space wrap style={{ display: 'flex', marginTop: 6 }}>
                  <Button onClick={() => void fill('hey', 4)}>+4 khách sàn bar</Button>
                  <Button onClick={() => void fill('bơi', 3)}>+3 khách dưới hồ</Button>
                </Space>
              </div>
            </Space>
          </Card>
        </Col>
      </Row>

      <Card title="3 · Cánh &amp; Money Gun">
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Space wrap align="center">
            <Typography.Text strong>Hiện cánh trên overlay</Typography.Text>
            <Switch checked={showWings} onChange={(v) => void saveShowWings(v)} />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Tắt thì ẩn cánh, vẫn giữ cấp và danh hiệu.
            </Typography.Text>
          </Space>

          <Space wrap align="center">
            <Typography.Text>Bắn súng phun tiền khi đủ</Typography.Text>
            <InputNumber
              min={1}
              value={gunThreshold ?? undefined}
              addonAfter="💎"
              style={{ width: 140 }}
              onChange={(v) => setGunThreshold(Number(v) || 1)}
              onBlur={() => gunThreshold != null && void saveGunThreshold(gunThreshold)}
              onPressEnter={() => gunThreshold != null && void saveGunThreshold(gunThreshold)}
            />
          </Space>

          <div>
            <Typography.Text type="secondary">Kim cương phiên để mở từng cánh</Typography.Text>
            <Space direction="vertical" size={8} style={{ display: 'flex', marginTop: 8 }}>
              {giftTiers.map((tier, i) => (
                <Space key={tier.wings} wrap align="center">
                  <Typography.Text style={{ minWidth: 140 }}>{tier.title}</Typography.Text>
                  <InputNumber
                    min={1}
                    value={tier.min}
                    addonAfter="💎"
                    style={{ width: 140 }}
                    onChange={(v) => {
                      setGiftTiers((prev) =>
                        prev.map((t, j) => (j === i ? { ...t, min: Math.max(1, Number(v) || 1) } : t)),
                      );
                    }}
                  />
                </Space>
              ))}
              <Button type="primary" onClick={() => void saveGiftTiers(giftTiers)}>
                Lưu mức cánh
              </Button>
            </Space>
          </div>
        </Space>
      </Card>

      <Card
        title="Nhật ký (TikTok + thử nghiệm)"
        size="small"
        extra={
          <Button
            size="small"
            onClick={() => {
              setClearedAt(Date.now());
              setLog([]);
            }}
          >
            Xoá
          </Button>
        }
      >
        {log.length === 0 ? (
          <Typography.Text type="secondary">Chưa có sự kiện.</Typography.Text>
        ) : (
          <Space direction="vertical" size={2} style={{ width: '100%', fontFamily: 'ui-monospace, monospace', fontSize: 12 }}>
            {log.map((line) => (
              <Typography.Text key={line.id} type={line.ok ? undefined : 'warning'}>
                {new Date(line.at).toLocaleTimeString()} · {line.text}
              </Typography.Text>
            ))}
          </Space>
        )}
      </Card>
    </Space>
  );
}

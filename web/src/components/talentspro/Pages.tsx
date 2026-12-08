import { useEffect, useRef, useState, type FC } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi, telegramApi, tokenStorage, type TelegramStatus } from '@/api';
import { useUserProfile } from '@/context/ProfileContext';
import { cardStyle, EmptyState, ghostBtn, primaryBtn } from './parts';
import { useTp } from './Shell';

const SOON: Record<string, { icon: string; title: string }> = {
  messages: { icon: 'mail', title: 'Messages' },
  business: { icon: 'business', title: 'Business mode' },
};

export const ComingSoon: FC<{ page: keyof typeof SOON }> = ({ page }) => {
  const s = SOON[page];
  return (
    <main style={{ margin: '44px auto 0', width: '100%', maxWidth: 720 }}>
      <h1 className="tp-on-bg" style={{ margin: '0 0 24px', fontSize: 30, fontWeight: 500, letterSpacing: '-.025em' }}>{s.title}</h1>
      <div className="tp-card" style={{ ...cardStyle, maxWidth: 'none' }}>
        <EmptyState icon={s.icon} title="Nothing here yet" body={page === 'business' ? 'Business mode will find companies and send them outreach so they come to need you. It is being set up next.' : `${s.title} is not available in your workspace yet.`} cta={{ to: '/dash', label: 'Back to dashboard' }} />
      </div>
    </main>
  );
};

/** Connect, test or disconnect the Telegram chat J.A.V.I sends alerts and questions to. */
export const TelegramCard: FC = () => {
  const [st, setSt] = useState<TelegramStatus | null>(null);
  const [code, setCode] = useState<{ code: string; bot: string; url: string } | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const watch = useRef<ReturnType<typeof setInterval>>();
  useEffect(() => {
    telegramApi.status().then(setSt, () => setSt(null));
    return () => clearInterval(watch.current);
  }, []);
  const connect = async () => {
    setBusy('connect');
    setMsg(null);
    try {
      const r = await telegramApi.link();
      setCode(r);
      window.open(r.url, '_blank', 'noopener');
      clearInterval(watch.current);
      let n = 0;
      watch.current = setInterval(async () => {
        const s2 = await telegramApi.status().catch(() => null);
        if (s2) setSt(s2);
        if (s2?.linked || ++n > 100) {
          clearInterval(watch.current);
          if (s2?.linked) {
            setCode(null);
            setMsg({ ok: true, text: 'Connected. J.A.V.I will message you there.' });
          }
        }
      }, 3000);
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message || 'Could not start connecting.' });
    } finally {
      setBusy('');
    }
  };
  const run = async (kind: 'test' | 'unlink') => {
    setBusy(kind);
    setMsg(null);
    try {
      if (kind === 'test') {
        await telegramApi.test();
        setMsg({ ok: true, text: 'Test message sent. Check Telegram.' });
      } else setSt(await telegramApi.unlink());
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message || 'That did not work.' });
    } finally {
      setBusy('');
    }
  };
  return (
    <div className="tp-card" style={{ ...cardStyle, maxWidth: 'none', gap: 10, marginTop: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 500 }}>Telegram</h2>
        <span style={{ fontSize: 12, fontWeight: 500, padding: '4px 10px', borderRadius: 999, background: st?.linked ? '#E6F9F0' : '#FFF5DF', color: st?.linked ? '#0B7A4B' : '#8A5A00' }}>
          {st?.linked ? `Connected${st.username ? ` as @${st.username}` : ''}` : st && !st.configured ? 'Bot not set up' : 'Not connected'}
        </span>
      </div>
      <p style={{ margin: 0, fontSize: 13, color: '#606979', lineHeight: 1.5 }}>Alerts and questions from J.A.V.I arrive here. Tap a button or reply to the message to answer.</p>
      {code && !st?.linked && (
        <div style={{ background: '#F5F8FC', borderRadius: 14, padding: 14, fontSize: 13, lineHeight: 1.6 }}>
          Telegram should open <b>@{code.bot}</b>; tap <b>Start</b>. If it doesn't connect, send the bot this code:
          <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: '.08em', marginTop: 6, fontVariantNumeric: 'tabular-nums' }}>{code.code}</div>
          <span style={{ fontSize: 12, color: '#606979' }}>Works for 15 minutes. This page updates once it's connected.</span>
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {st?.linked ? (
          <>
            <button type="button" className="tp-btn-primary" disabled={!!busy} onClick={() => run('test')} style={{ ...primaryBtn, color: '#fff' }}>{busy === 'test' ? 'Sending…' : 'Send test message'}</button>
            <button type="button" className="tp-btn-ghost" disabled={!!busy} onClick={() => run('unlink')} style={ghostBtn}>Disconnect</button>
          </>
        ) : (
          <button type="button" className="tp-btn-primary" disabled={!!busy || st?.configured === false} onClick={connect} style={{ ...primaryBtn, color: '#fff' }}>{busy === 'connect' ? 'Opening…' : code ? 'New code' : 'Connect Telegram'}</button>
        )}
      </div>
      {msg && <div role={msg.ok ? 'status' : 'alert'} style={{ fontSize: 13, color: msg.ok ? '#0B7A4B' : '#B4232F' }}>{msg.text}</div>}
    </div>
  );
};

export const ProfilePage: FC = () => {
  const { me } = useTp();
  const { profile } = useUserProfile();
  const nav = useNavigate();
  const out = async (all: boolean) => {
    try {
      await (all ? authApi.logoutAll() : authApi.logout());
    } finally {
      tokenStorage.clear();
      nav('/signin', { replace: true });
    }
  };
  const rows: [string, string][] = [
    ['Name', profile.fullName || me?.name || ''],
    ['Email', me?.email || profile.email || ''],
    ['Headline', profile.headline || ''],
    ['Location', profile.location || ''],
    ['Primary skills', (profile.primarySkills || []).join(', ')],
  ];
  return (
    <main style={{ margin: '44px auto 0', width: '100%', maxWidth: 720 }}>
      <h1 className="tp-on-bg" style={{ margin: '0 0 24px', fontSize: 30, fontWeight: 500, letterSpacing: '-.025em' }}>Profile</h1>
      <div className="tp-card" style={{ ...cardStyle, maxWidth: 'none', gap: 14 }}>
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: 'flex', gap: 16, fontSize: 14, padding: '10px 0', borderBottom: '1px solid #EEF2F7' }}>
            <span style={{ flex: '0 0 130px', color: '#606979' }}>{k}</span>
            <span style={{ flex: 1 }}>{v || '—'}</span>
          </div>
        ))}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
          <Link to="/setup?edit=1" className="tp-btn-primary" style={{ ...primaryBtn, color: '#fff' }}>Edit profile</Link>
          <button type="button" className="tp-btn-ghost" onClick={() => out(false)} style={ghostBtn}>Sign out</button>
          <button type="button" className="tp-btn-ghost" onClick={() => out(true)} style={ghostBtn}>Sign out everywhere</button>
        </div>
      </div>
      <TelegramCard />
    </main>
  );
};

export const NotFound: FC<{ home?: string }> = ({ home = '/' }) => (
  <main style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: "'Plus Jakarta Sans',system-ui,sans-serif", color: '#17191F' }}>
    <div style={{ textAlign: 'center', maxWidth: 380 }}>
      <div style={{ fontSize: 64, fontWeight: 500, letterSpacing: '-.04em', color: '#2457E8', lineHeight: 1 }}>404</div>
      <h1 style={{ margin: '12px 0 6px', fontSize: 24, fontWeight: 500 }}>This page doesn't exist</h1>
      <p className="tp-on-bg-muted" style={{ margin: '0 0 20px', fontSize: 14, color: '#606979', lineHeight: 1.5 }}>The link may be wrong or the page may have moved.</p>
      <Link to={home} style={{ ...primaryBtn, color: '#fff', textDecoration: 'none' }}>{home === '/' ? 'Go home' : 'Back to dashboard'}</Link>
    </div>
  </main>
);

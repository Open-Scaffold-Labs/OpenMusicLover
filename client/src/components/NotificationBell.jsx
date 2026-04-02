import React, { useState, useEffect, useRef } from 'react';
import { get, put } from '../utils/api';

export default function NotificationBell({ onNavigate }) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  // Fetch notifications on mount + poll
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const notifs = await get('/notifications');
        const countRes = await get('/notifications/unread-count');
        if (mounted) {
          // API wraps arrays as { data: [...] }
          const list = Array.isArray(notifs) ? notifs : (notifs?.data || []);
          setNotifications(list);
          setUnreadCount(typeof countRes?.count === 'number' ? countRes.count : 0);
        }
      } catch (e) {
        // silent
      }
    };
    load();
    const interval = setInterval(load, 30000);
    return () => { mounted = false; clearInterval(interval); };
  }, []);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const timer = setTimeout(() => document.addEventListener('mousedown', handler), 10);
    return () => { clearTimeout(timer); document.removeEventListener('mousedown', handler); };
  }, [open]);

  const markAllRead = async (e) => {
    e.stopPropagation();
    try {
      await put('/notifications/read-all');
      setUnreadCount(0);
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    } catch (e) { /* silent */ }
  };

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          position: 'relative', padding: 6, borderRadius: 8,
          background: 'transparent', border: 'none', cursor: 'pointer',
          color: '#9ca3af', display: 'flex', alignItems: 'center',
        }}
        title="Notifications"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
        {unreadCount > 0 && (
          <span style={{
            position: 'absolute', top: -4, right: -4,
            background: '#ef4444', color: 'white', fontSize: 10,
            fontWeight: 700, borderRadius: '50%', width: 16, height: 16,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div style={{
          position: 'fixed', right: 24, top: 56, width: 320,
          background: '#1a2332', border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: 12, boxShadow: '0 25px 50px rgba(0,0,0,0.5)',
          zIndex: 9999, maxHeight: 400, overflow: 'hidden',
        }}>
          {/* Header */}
          <div style={{
            padding: '12px 16px', borderBottom: '1px solid rgba(255,255,255,0.1)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <span style={{ color: 'white', fontWeight: 600, fontSize: 14 }}>Notifications</span>
            {unreadCount > 0 && (
              <button onClick={markAllRead} style={{
                fontSize: 12, color: '#3B82F6', background: 'none',
                border: 'none', cursor: 'pointer',
              }}>
                ✓ Mark all read
              </button>
            )}
          </div>

          {/* List */}
          <div style={{ overflowY: 'auto', maxHeight: 320 }}>
            {notifications.length === 0 ? (
              <div style={{ padding: '32px 16px', textAlign: 'center', color: '#6b7280', fontSize: 13 }}>
                No notifications yet. List or request tickets to get matched.
              </div>
            ) : (
              notifications.map(function(n) {
                return (
                  <div
                    key={n.id}
                    onClick={function() { if (onNavigate) onNavigate('tickets'); setOpen(false); }}
                    style={{
                      padding: '12px 16px',
                      borderBottom: '1px solid rgba(255,255,255,0.05)',
                      cursor: 'pointer',
                      background: n.is_read ? 'transparent' : 'rgba(59,130,246,0.05)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'start', gap: 8 }}>
                      {!n.is_read && (
                        <span style={{
                          width: 8, height: 8, borderRadius: '50%',
                          background: '#3B82F6', marginTop: 5, flexShrink: 0,
                        }} />
                      )}
                      <div>
                        <p style={{ color: 'white', fontSize: 13, fontWeight: 600, margin: 0 }}>
                          {n.title}
                        </p>
                        <p style={{ color: '#9ca3af', fontSize: 12, margin: '2px 0 0' }}>
                          {n.message}
                        </p>
                        <p style={{ color: '#4b5563', fontSize: 10, margin: '4px 0 0' }}>
                          {new Date(n.created_at).toLocaleString('en-US', {
                            month: 'short', day: 'numeric',
                            hour: 'numeric', minute: '2-digit',
                          })}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

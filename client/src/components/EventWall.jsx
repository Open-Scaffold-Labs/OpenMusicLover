import React, { useState, useEffect, useCallback } from 'react';
import {
  X, Heart, MessageCircle, Send, Loader, Users, Star,
  Ticket, Sparkles, Trash2, ChevronDown, ChevronUp, Flag, Share2,
} from 'lucide-react';
import { get, post, del } from '../utils/api';
import { timeAgo } from '../utils/formatters';

const typeLabel = {
  going: { label: 'is going', cls: 'bg-accent/20 text-accent' },
  was_there: { label: 'was there', cls: 'bg-green-500/20 text-green-400' },
  review: { label: 'review', cls: 'bg-amber-500/20 text-amber-400' },
  collected: { label: 'collected', cls: 'bg-purple-500/20 text-purple-400' },
  now_spinning: { label: 'now spinning', cls: 'bg-pink-500/20 text-pink-400' },
  text: null,
};

function Avatar({ user, size = 8 }) {
  // Static classes so Tailwind JIT can see them
  const sizeCls = size === 6 ? 'w-6 h-6 text-xs' : 'w-8 h-8 text-sm';
  const initial = (user?.display_name || user?.username || '?')[0]?.toUpperCase();
  return user?.avatar_url ? (
    <img src={user.avatar_url} alt="" className={`${sizeCls} rounded-full object-cover flex-shrink-0`} />
  ) : (
    <div className={`${sizeCls} rounded-full bg-accent/20 text-accent flex items-center justify-center font-bold flex-shrink-0`}>
      {initial}
    </div>
  );
}

function Post({ p, currentUserId, onReact, onDelete, onReply }) {
  const [showReplies, setShowReplies] = useState(false);
  const [replies, setReplies] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const badge = typeLabel[p.type];

  const loadReplies = async () => {
    if (showReplies) { setShowReplies(false); return; }
    setShowReplies(true);
    if (replies === null) {
      try {
        const res = await get(`/posts/${p.id}/replies`);
        setReplies(res?.data || res || []);
      } catch { setReplies([]); }
    }
  };

  const sendReply = async () => {
    if (!replyText.trim() || sending) return;
    setSending(true);
    try {
      await post('/posts', { parent_id: p.id, body: replyText.trim() });
      setReplyText('');
      const res = await get(`/posts/${p.id}/replies`);
      setReplies(res?.data || res || []);
      onReply && onReply(p.id);
    } catch { /* keep text so user can retry */ }
    setSending(false);
  };

  return (
    <div className="bg-white/5 border border-white/10 rounded-lg p-4">
      <div className="flex items-start gap-3">
        <Avatar user={p} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-white text-sm">{p.display_name || p.username}</span>
            {badge && (
              <span className={`px-2 py-0.5 rounded text-xs font-medium ${badge.cls}`}>{badge.label}</span>
            )}
            {p.type === 'review' && p.rating && (
              <span className="flex items-center gap-0.5 text-amber-400 text-xs">
                {[...Array(p.rating)].map((_, i) => <Star key={i} size={11} fill="currentColor" />)}
              </span>
            )}
            <span className="text-gray-500 text-xs">{timeAgo(p.created_at)}</span>
          </div>
          {p.body && <p className="text-gray-300 text-sm mt-1 whitespace-pre-wrap">{p.body}</p>}
          <div className="flex items-center gap-4 mt-2">
            <button
              onClick={() => onReact(p.id)}
              className={`flex items-center gap-1 text-xs transition ${p.my_reaction ? 'text-pink-400' : 'text-gray-500 hover:text-pink-400'}`}
            >
              <Heart size={14} fill={p.my_reaction ? 'currentColor' : 'none'} />
              {p.reaction_count > 0 && p.reaction_count}
            </button>
            <button
              onClick={loadReplies}
              className="flex items-center gap-1 text-xs text-gray-500 hover:text-accent transition"
            >
              <MessageCircle size={14} />
              {p.reply_count > 0 && p.reply_count}
              {showReplies ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </button>
            <button
              onClick={async () => {
                try {
                  const res = await get(`/posts/${p.id}/share`);
                  const d = res?.data || res;
                  await navigator.clipboard.writeText(`${d.text} ${d.url}`);
                } catch { /* ignore */ }
              }}
              className="text-xs text-gray-600 hover:text-accent transition"
              title="Copy share text"
            >
              <Share2 size={13} />
            </button>
            {p.user_id === currentUserId ? (
              <button
                onClick={() => onDelete(p.id)}
                className="text-xs text-gray-600 hover:text-red-400 transition"
                title="Delete post"
              >
                <Trash2 size={13} />
              </button>
            ) : (
              <button
                onClick={() => post(`/posts/${p.id}/report`, { reason: 'other' }).catch(() => {})}
                className="text-xs text-gray-600 hover:text-red-400 transition"
                title="Report post"
              >
                <Flag size={13} />
              </button>
            )}
          </div>

          {showReplies && (
            <div className="mt-3 pl-3 border-l border-white/10 space-y-2">
              {replies === null && <Loader size={14} className="animate-spin text-gray-500" />}
              {(replies || []).map((r) => (
                <div key={r.id} className="flex items-start gap-2">
                  <Avatar user={r} size={6} />
                  <div>
                    <span className="text-white text-xs font-semibold mr-2">{r.display_name || r.username}</span>
                    <span className="text-gray-500 text-xs">{timeAgo(r.created_at)}</span>
                    <p className="text-gray-300 text-xs mt-0.5">{r.body}</p>
                  </div>
                </div>
              ))}
              <div className="flex items-center gap-2">
                <input
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && sendReply()}
                  placeholder="Reply…"
                  className="flex-1 px-2 py-1.5 bg-white/5 border border-white/10 rounded-lg text-white text-xs focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <button
                  onClick={sendReply}
                  disabled={sending || !replyText.trim()}
                  className="p-1.5 bg-accent/20 hover:bg-accent/30 text-accent rounded-lg disabled:opacity-40 transition"
                >
                  <Send size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function EventWall({ event, user, onClose, onGetTickets }) {
  const [posts, setPosts] = useState([]);
  const [going, setGoing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [composer, setComposer] = useState('');
  const [posting, setPosting] = useState(false);
  const eventPast = new Date(event.event_date) < new Date();

  const loadWall = useCallback(async () => {
    try {
      const res = await get(`/posts/wall/event/${event.id}`);
      const data = res?.data || res;
      setPosts(data.posts || []);
      setGoing(data.going);
    } catch { /* wall stays empty */ }
    setLoading(false);
  }, [event.id]);

  useEffect(() => { loadWall(); }, [loadWall]);

  const submitPost = async () => {
    if (!composer.trim() || posting) return;
    setPosting(true);
    try {
      await post('/posts', {
        type: eventPast && going?.viewer_going ? 'was_there' : 'text',
        body: composer.trim(),
        entity_type: 'event',
        entity_id: event.id,
      });
      setComposer('');
      await loadWall();
    } catch { /* keep text */ }
    setPosting(false);
  };

  const react = async (postId) => {
    try {
      await post(`/posts/${postId}/react`, {});
      setPosts((prev) => prev.map((p) => p.id === postId
        ? { ...p, my_reaction: !p.my_reaction, reaction_count: p.reaction_count + (p.my_reaction ? -1 : 1) }
        : p));
    } catch { /* ignore */ }
  };

  const removePost = async (postId) => {
    try {
      await del(`/posts/${postId}`);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch { /* ignore */ }
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div
        className="bg-primary-light border border-white/10 rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-white/10 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white">{event.artist_name}</h2>
            <p className="text-gray-400 text-sm">
              {event.venue_name} · {event.venue_city}, {event.venue_state}
            </p>
            {going && (
              <div className="flex items-center gap-2 mt-2 text-sm">
                <Users size={15} className="text-accent" />
                <span className="text-gray-300">
                  <span className="text-white font-semibold">{going.count}</span>
                  {going.count === 1 ? ' fan is' : ' fans are'} {eventPast ? 'verified attendees' : 'going'}
                </span>
                {going.viewer_going && (
                  <span className="px-2 py-0.5 bg-green-500/20 text-green-400 rounded text-xs font-medium">
                    {eventPast ? 'You were there' : "You're going"}
                  </span>
                )}
              </div>
            )}
          </div>
          <button onClick={onClose} className="p-2 bg-white/5 hover:bg-white/10 rounded-lg transition">
            <X size={18} className="text-gray-400" />
          </button>
        </div>

        {/* Going roster */}
        {going && going.users.length > 0 && (
          <div className="px-5 py-3 border-b border-white/10 flex items-center gap-2 overflow-x-auto">
            {going.users.slice(0, 12).map((u) => (
              <div key={u.id} title={u.display_name || u.username}>
                <Avatar user={u} />
              </div>
            ))}
            {going.count > 12 && (
              <span className="text-gray-500 text-xs whitespace-nowrap">+{going.count - 12} more</span>
            )}
          </div>
        )}

        {/* Composer */}
        <div className="p-4 border-b border-white/10 flex items-center gap-3">
          <Avatar user={{ username: user?.username, display_name: user?.name, avatar_url: user?.avatar_url }} />
          <input
            value={composer}
            onChange={(e) => setComposer(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submitPost()}
            placeholder={eventPast ? 'How was the show?' : "Who else is going? Say hi…"}
            className="flex-1 px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          />
          <button
            onClick={submitPost}
            disabled={posting || !composer.trim()}
            className="px-4 py-2 bg-accent hover:bg-accent-dark disabled:opacity-40 rounded-lg text-white text-sm font-medium flex items-center gap-1.5 transition"
          >
            {posting ? <Loader size={15} className="animate-spin" /> : <Sparkles size={15} />}
            Post
          </button>
        </div>

        {/* Posts */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {loading && (
            <div className="text-center py-8">
              <Loader size={24} className="text-accent mx-auto animate-spin" />
            </div>
          )}
          {!loading && posts.length === 0 && (
            <div className="text-center py-10">
              <MessageCircle size={32} className="text-gray-600 mx-auto mb-3" />
              <p className="text-gray-400 text-sm mb-1">Nothing on the wall yet.</p>
              <p className="text-gray-500 text-xs">
                {eventPast ? 'Be the first to post about the show.' : 'Be the first — say hi to the room.'}
              </p>
            </div>
          )}
          {posts.map((p) => (
            <Post
              key={p.id}
              p={p}
              currentUserId={user?.id}
              onReact={react}
              onDelete={removePost}
              onReply={loadWall}
            />
          ))}
        </div>

        {/* Footer CTA */}
        {!eventPast && !going?.viewer_going && (
          <div className="p-4 border-t border-white/10">
            {!parseInt(event.total_available) && event.ticket_url ? (
              <a
                href={event.ticket_url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 bg-accent hover:bg-accent-dark rounded-lg text-white font-semibold flex items-center justify-center gap-2 transition"
              >
                <Ticket size={16} /> Get tickets ↗
              </a>
            ) : onGetTickets && (
              <button
                onClick={() => onGetTickets(event.id)}
                className="w-full py-2.5 bg-accent hover:bg-accent-dark rounded-lg text-white font-semibold flex items-center justify-center gap-2 transition"
              >
                <Ticket size={16} /> Get tickets & join the room
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

import React, { useState, useEffect, useCallback } from 'react';
import {
  Heart, MessageCircle, Share2, Flag, Star, Loader, Sparkles,
  Award, Users, Music, MapPin, Ticket, Send, X,
} from 'lucide-react';
import { get, post } from '../utils/api';
import { timeAgo } from '../utils/formatters';
import FollowButton from './FollowButton';

const typeBadge = {
  going: { label: 'going', cls: 'bg-accent/20 text-accent' },
  was_there: { label: 'was there', cls: 'bg-green-500/20 text-green-400' },
  review: { label: 'review', cls: 'bg-amber-500/20 text-amber-400' },
  collected: { label: 'collected', cls: 'bg-purple-500/20 text-purple-400' },
  now_spinning: { label: 'now spinning', cls: 'bg-pink-500/20 text-pink-400' },
};
const entityIcon = { event: Ticket, artist: Music, venue: MapPin, album: Music, trip: MapPin };

function ReviewPrompt({ show, onDone }) {
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async () => {
    if (sending) return;
    setSending(true);
    try {
      await post('/posts', {
        type: 'review', body: body.trim() || null, rating: rating || null,
        entity_type: 'event', entity_id: show.id,
      });
      onDone(show.id);
    } catch { /* retryable */ }
    setSending(false);
  };

  return (
    <div className="bg-amber-500/5 border border-amber-500/20 rounded-lg p-4 mb-3">
      <div className="flex items-center justify-between gap-2 mb-2">
        <p className="text-sm text-white">
          <span className="font-semibold">How was {show.artist_name}</span>
          <span className="text-gray-400"> at {show.venue_name}?</span>
        </p>
        <button onClick={() => onDone(show.id)} className="text-gray-500 hover:text-gray-300"><X size={15} /></button>
      </div>
      <div className="flex items-center gap-1 mb-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onClick={() => setRating(n)}>
            <Star size={18} className={n <= rating ? 'text-amber-400' : 'text-gray-600'} fill={n <= rating ? 'currentColor' : 'none'} />
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          placeholder="One line about the night… (verified attendee review)"
          className="flex-1 px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:ring-1 focus:ring-amber-400"
        />
        <button
          onClick={submit}
          disabled={sending || (!rating && !body.trim())}
          className="px-3 py-2 bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 rounded-lg text-sm font-medium disabled:opacity-40 transition"
        >
          {sending ? <Loader size={14} className="animate-spin" /> : 'Post review'}
        </button>
      </div>
    </div>
  );
}

export default function GraphFeed({ user }) {
  const [posts, setPosts] = useState([]);
  const [prompts, setPrompts] = useState([]);
  const [twins, setTwins] = useState([]);
  const [badges, setBadges] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reportedIds, setReportedIds] = useState(new Set());

  const load = useCallback(async () => {
    const [feedRes, promptRes, twinRes, badgeRes] = await Promise.allSettled([
      get('/posts/feed'),
      get('/pages/me/review-prompts'),
      get('/follows/suggestions'),
      get('/pages/me/badges'),
    ]);
    if (feedRes.status === 'fulfilled') {
      const d = feedRes.value?.data || feedRes.value;
      setPosts(d.posts || []);
    }
    if (promptRes.status === 'fulfilled') setPrompts(promptRes.value?.data || promptRes.value || []);
    if (twinRes.status === 'fulfilled') setTwins((twinRes.value?.data || twinRes.value || []).slice(0, 6));
    if (badgeRes.status === 'fulfilled') setBadges(badgeRes.value?.data || badgeRes.value);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const react = async (postId) => {
    try {
      await post(`/posts/${postId}/react`, {});
      setPosts((prev) => prev.map((p) => p.id === postId
        ? { ...p, my_reaction: !p.my_reaction, reaction_count: p.reaction_count + (p.my_reaction ? -1 : 1) }
        : p));
    } catch { /* ignore */ }
  };

  const share = async (postId) => {
    try {
      const res = await get(`/posts/${postId}/share`);
      const d = res?.data || res;
      await navigator.clipboard.writeText(`${d.text} ${d.url}`);
      alert('Share text copied to clipboard');
    } catch { /* ignore */ }
  };

  const report = async (postId) => {
    try {
      await post(`/posts/${postId}/report`, { reason: 'other' });
      setReportedIds((prev) => new Set([...prev, postId]));
    } catch { /* ignore */ }
  };

  if (loading) {
    return <div className="text-center py-12"><Loader size={28} className="text-accent mx-auto animate-spin" /></div>;
  }

  return (
    <div>
      {/* Verified badges */}
      {badges && badges.badges.length > 0 && (
        <div className="flex items-center gap-2 mb-4 overflow-x-auto pb-1">
          <Award size={16} className="text-amber-400 flex-shrink-0" />
          {badges.badges.map((b) => (
            <span key={b.id} className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap ${
              b.tier === 'gold' ? 'bg-amber-500/20 text-amber-400'
              : b.tier === 'silver' ? 'bg-gray-400/20 text-gray-300'
              : 'bg-orange-800/30 text-orange-300'}`}>
              {b.label}
            </span>
          ))}
          <span className="text-gray-500 text-xs whitespace-nowrap">
            {badges.verified.shows_attended} shows verified
          </span>
        </div>
      )}

      {/* Post-show review prompts */}
      {prompts.map((show) => (
        <ReviewPrompt
          key={show.id}
          show={show}
          onDone={(id) => { setPrompts((prev) => prev.filter((s) => s.id !== id)); load(); }}
        />
      ))}

      {/* Music twins */}
      {twins.length > 0 && (
        <div className="bg-white/5 border border-white/10 rounded-lg p-4 mb-4">
          <div className="flex items-center gap-2 mb-3">
            <Users size={15} className="text-accent" />
            <span className="text-sm font-semibold text-white">Music twins</span>
            <span className="text-xs text-gray-500">fans with your taste, verified by shows</span>
          </div>
          <div className="space-y-2">
            {twins.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-sm text-white font-medium">{t.display_name || t.username}</span>
                  <span className="text-xs text-gray-500 ml-2">
                    {t.shared_artists > 0 && `${t.shared_artists} shared artist${t.shared_artists > 1 ? 's' : ''}`}
                    {t.shared_artists > 0 && t.shared_shows > 0 && ' · '}
                    {t.shared_shows > 0 && `${t.shared_shows} show${t.shared_shows > 1 ? 's' : ''} together`}
                  </span>
                </div>
                <FollowButton followeeType="user" followeeId={t.id} small />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ranked posts */}
      {posts.length === 0 ? (
        <div className="text-center py-14 bg-white/5 border border-white/10 rounded-lg">
          <Sparkles size={32} className="text-gray-600 mx-auto mb-3" />
          <p className="text-gray-400 text-sm mb-1">Your Fan Graph is empty.</p>
          <p className="text-gray-500 text-xs">Follow fans, artists, and venues — or buy a ticket and join an event wall.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((p) => {
            const badge = typeBadge[p.type];
            const EIcon = entityIcon[p.entity_type] || Music;
            return (
              <div key={p.id} className="bg-white/5 border border-white/10 rounded-lg p-4">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className="font-semibold text-white text-sm">{p.display_name || p.username}</span>
                  {badge && <span className={`px-2 py-0.5 rounded text-xs font-medium ${badge.cls}`}>{badge.label}</span>}
                  {p.type === 'review' && p.rating && (
                    <span className="flex items-center gap-0.5 text-amber-400 text-xs">
                      {[...Array(p.rating)].map((_, i) => <Star key={i} size={11} fill="currentColor" />)}
                    </span>
                  )}
                  <span className="text-gray-500 text-xs">{timeAgo(p.created_at)}</span>
                </div>
                {p.entity_label && (
                  <div className="flex items-center gap-1.5 text-xs text-accent mb-1">
                    <EIcon size={12} /> {p.entity_label}
                  </div>
                )}
                {p.body && <p className="text-gray-300 text-sm whitespace-pre-wrap">{p.body}</p>}
                <div className="flex items-center gap-4 mt-2">
                  <button
                    onClick={() => react(p.id)}
                    className={`flex items-center gap-1 text-xs transition ${p.my_reaction ? 'text-pink-400' : 'text-gray-500 hover:text-pink-400'}`}
                  >
                    <Heart size={14} fill={p.my_reaction ? 'currentColor' : 'none'} />
                    {p.reaction_count > 0 && p.reaction_count}
                  </button>
                  <span className="flex items-center gap-1 text-xs text-gray-500">
                    <MessageCircle size={14} /> {p.reply_count > 0 && p.reply_count}
                  </span>
                  <button onClick={() => share(p.id)} className="text-gray-500 hover:text-accent transition" title="Share">
                    <Share2 size={13} />
                  </button>
                  {p.user_id !== user?.id && (
                    <button
                      onClick={() => report(p.id)}
                      className={`transition ${reportedIds.has(p.id) ? 'text-red-400' : 'text-gray-600 hover:text-red-400'}`}
                      title={reportedIds.has(p.id) ? 'Reported' : 'Report'}
                    >
                      <Flag size={13} fill={reportedIds.has(p.id) ? 'currentColor' : 'none'} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

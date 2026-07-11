import React, { useState, useEffect, useCallback } from 'react';
import { get, post } from '../utils/api';
import {
  Loader2, Music, BookOpen, MapPin, Disc3, Users, Heart, MessageCircle,
  Share2, Ticket, Calendar, Star, Clock, Send, ChevronDown, ChevronUp,
  ExternalLink, Sparkles, TrendingUp, Radio,
} from 'lucide-react';
import GraphFeed from '../components/GraphFeed';

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const now = new Date();
  const date = new Date(dateStr);
  const seconds = Math.floor((now - date) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 4) return `${weeks}w ago`;
  return date.toLocaleDateString();
}

function getActivityIcon(type) {
  switch (type) {
    case 'concert': return <MapPin className="w-4 h-4" />;
    case 'story': return <BookOpen className="w-4 h-4" />;
    case 'album': return <Disc3 className="w-4 h-4" />;
    case 'artist': return <Music className="w-4 h-4" />;
    case 'connection': return <Users className="w-4 h-4" />;
    case 'ticket': return <Ticket className="w-4 h-4" />;
    case 'spotify': return <Music className="w-4 h-4" />;
    default: return <Star className="w-4 h-4" />;
  }
}

function getActivityColor(type) {
  switch (type) {
    case 'concert': return 'text-purple-400 bg-purple-400/10';
    case 'story': return 'text-amber-400 bg-amber-400/10';
    case 'album': return 'text-blue-400 bg-blue-400/10';
    case 'artist': return 'text-green-400 bg-green-400/10';
    case 'connection': return 'text-pink-400 bg-pink-400/10';
    case 'ticket': return 'text-cyan-400 bg-cyan-400/10';
    case 'spotify': return 'text-emerald-400 bg-emerald-400/10';
    default: return 'text-gray-400 bg-gray-400/10';
  }
}

function formatAction(item) {
  const type = item.entity_type || '';
  const action = item.action || '';
  if (action === 'create' && type === 'story') return 'wrote a new story';
  if (action === 'create' && type === 'concert') return 'logged a concert';
  if (action === 'create' && type === 'album') return 'added an album';
  if (action === 'create' && type === 'artist') return 'added a new artist';
  if (action === 'connect' && type === 'spotify') return 'connected Spotify';
  if (action === 'import' && type === 'spotify') return 'imported from Spotify';
  if (action === 'create' && type === 'connection') return 'made a new connection';
  if (action === 'update') return `updated a ${type}`;
  if (type === 'story') return 'shared a story';
  if (type === 'concert') return 'went to a show';
  if (type === 'album') return 'discovered new music';
  return action || 'was active';
}

function CommentSection({ activityId }) {
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadComments();
  }, [activityId]);

  const loadComments = async () => {
    try {
      const res = await get(`/feed/${activityId}/comments`);
      setComments(Array.isArray(res) ? res : res.data || []);
    } catch (e) {
      console.error('Failed to load comments:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!newComment.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await post(`/feed/${activityId}/comments`, { content: newComment });
      const comment = res.data || res;
      setComments(prev => [...prev, comment]);
      setNewComment('');
    } catch (e) {
      console.error('Failed to post comment:', e);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mt-3 pt-3 border-t border-white/5 space-y-3">
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin text-gray-500 mx-auto" />
      ) : (
        <>
          {comments.map(c => (
            <div key={c.id} className="flex gap-2">
              <div className="w-6 h-6 rounded-full bg-accent/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                <span className="text-xs text-accent font-bold">{(c.user_name || c.username || '?')[0].toUpperCase()}</span>
              </div>
              <div className="flex-1">
                <p className="text-sm">
                  <span className="font-medium text-accent">{c.user_name || c.username}</span>{' '}
                  <span className="text-gray-300">{c.content}</span>
                </p>
                <span className="text-xs text-gray-600">{timeAgo(c.created_at)}</span>
              </div>
            </div>
          ))}
        </>
      )}
      <div className="flex gap-2">
        <input
          type="text"
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
          placeholder="Write a comment..."
          className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-accent/50"
        />
        <button
          onClick={handleSubmit}
          disabled={!newComment.trim() || submitting}
          className="px-3 py-2 bg-accent/20 hover:bg-accent/30 disabled:opacity-30 text-accent rounded-lg transition-colors"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}

function FeedItem({ item, onReact }) {
  const [showComments, setShowComments] = useState(false);
  const [reacted, setReacted] = useState(item.user_reacted);
  const [reactionCount, setReactionCount] = useState(parseInt(item.reaction_count) || 0);
  const isSelf = item.username === 'You';

  const handleReact = async () => {
    try {
      const res = await post(`/feed/${item.id}/react`, { type: 'like' });
      const result = res.data || res;
      setReacted(result.reacted);
      setReactionCount(prev => result.reacted ? prev + 1 : Math.max(0, prev - 1));
    } catch (e) {
      console.error('React error:', e);
    }
  };

  return (
    <div className="bg-white/5 border border-white/10 rounded-xl p-5 hover:border-white/15 transition-colors">
      <div className="flex items-start gap-4">
        {/* Avatar */}
        <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${getActivityColor(item.entity_type)}`}>
          {getActivityIcon(item.entity_type)}
        </div>

        <div className="flex-1 min-w-0">
          {/* Who did what */}
          <p className="text-white">
            <span className="font-semibold text-accent">{item.user_name || item.username}</span>
            {' '}
            <span className="text-gray-300">{formatAction(item)}</span>
          </p>

          {/* Detail */}
          {item.details && (
            <p className="text-gray-400 text-sm mt-1 line-clamp-3">{item.details}</p>
          )}

          {/* Timestamp */}
          <p className="text-gray-600 text-xs mt-2">{timeAgo(item.created_at)}</p>

          {/* Action bar */}
          <div className="flex items-center gap-4 mt-3">
            <button
              onClick={handleReact}
              className={`flex items-center gap-1.5 text-sm transition-colors ${
                reacted ? 'text-red-400' : 'text-gray-500 hover:text-red-400'
              }`}
            >
              <Heart className={`w-4 h-4 ${reacted ? 'fill-current' : ''}`} />
              {reactionCount > 0 && <span>{reactionCount}</span>}
            </button>

            <button
              onClick={() => setShowComments(!showComments)}
              className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-accent transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              {parseInt(item.comment_count) > 0 && <span>{item.comment_count}</span>}
            </button>
          </div>

          {/* Comments */}
          {showComments && <CommentSection activityId={item.id} />}
        </div>
      </div>
    </div>
  );
}

export default function Feed({ user }) {
  const [feedItems, setFeedItems] = useState([]);
  const [nearbyEvents, setNearbyEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('feed');

  useEffect(() => {
    loadFeed();
  }, []);

  const loadFeed = async () => {
    try {
      const res = await get('/feed');
      setFeedItems(Array.isArray(res) ? res : res.data || []);
    } catch (e) {
      console.error('Failed to load feed:', e);
      // Fallback to old widgets-based feed
      try {
        const widgetsRes = await get('/widgets');
        const widgets = widgetsRes.data || widgetsRes;
        setFeedItems((widgets.friend_activity || []).map((item, i) => ({
          id: item.id || i,
          entity_type: item.entity_type || item.type || 'activity',
          user_name: item.user_name || item.name || 'A friend',
          username: item.username || '',
          action: item.action || 'create',
          details: item.title || item.details || item.content || '',
          created_at: item.created_at,
          reaction_count: 0,
          comment_count: 0,
          user_reacted: false,
        })));
      } catch (e2) {}
    } finally {
      setLoading(false);
    }
  };

  const loadNearbyEvents = async () => {
    setEventsLoading(true);
    try {
      const res = await get('/feed/concerts/nearby');
      const data = res.data || res;
      setNearbyEvents(data.events || []);
    } catch (e) {
      console.error('Failed to load nearby concerts:', e);
    } finally {
      setEventsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'concerts' && nearbyEvents.length === 0) {
      loadNearbyEvents();
    }
  }, [activeTab]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-accent animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-white flex items-center gap-3">
          <Heart className="w-8 h-8 text-accent" />
          Feed
        </h1>
        <p className="text-gray-400 mt-1">Your music community, live</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-white/5 rounded-lg p-1">
        {[
          { id: 'graph', label: 'Fan Graph', icon: Sparkles },
          { id: 'feed', label: 'Activity', icon: TrendingUp },
          { id: 'concerts', label: 'Upcoming Shows', icon: Radio },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              activeTab === tab.id ? 'bg-accent text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Fan Graph: ranked posts from your follow graph */}
      {activeTab === 'graph' && <GraphFeed user={user} />}

      {/* Activity Feed */}
      {activeTab === 'feed' && (
        <div className="space-y-4">
          {feedItems.length === 0 ? (
            <div className="text-center py-16">
              <Users className="w-16 h-16 text-gray-600 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-white mb-2">Your feed is quiet</h2>
              <p className="text-gray-400 max-w-md mx-auto">
                Start adding artists, logging concerts, and connecting with other music lovers. Your activity and your friends' activity will show up here.
              </p>
            </div>
          ) : (
            feedItems.map(item => (
              <FeedItem key={item.id} item={item} />
            ))
          )}
        </div>
      )}

      {/* Upcoming Concerts (Bandsintown) */}
      {activeTab === 'concerts' && (
        <div className="space-y-4">
          {eventsLoading ? (
            <div className="text-center py-16">
              <Loader2 className="w-8 h-8 text-accent animate-spin mx-auto mb-4" />
              <p className="text-gray-400">Checking tour dates for your artists...</p>
            </div>
          ) : nearbyEvents.length === 0 ? (
            <div className="text-center py-16">
              <MapPin className="w-16 h-16 text-gray-600 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-white mb-2">No upcoming shows found</h2>
              <p className="text-gray-400 max-w-md mx-auto">
                We check Bandsintown for tour dates from your top-rated artists. Add more artists to your collection to discover shows.
              </p>
              <button
                onClick={loadNearbyEvents}
                className="mt-4 px-4 py-2 bg-accent/20 text-accent rounded-lg text-sm hover:bg-accent/30 transition-colors"
              >
                Refresh
              </button>
            </div>
          ) : (
            <>
              <div className="bg-accent/10 border border-accent/30 rounded-lg p-4">
                <p className="text-accent text-sm">
                  Showing upcoming tour dates for artists in your collection, powered by Bandsintown.
                </p>
              </div>
              {nearbyEvents.map((event, i) => (
                <div key={i} className="bg-white/5 border border-white/10 rounded-xl p-5 hover:border-accent/20 transition-colors">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 bg-purple-500/10 rounded-lg flex items-center justify-center flex-shrink-0">
                      <MapPin className="w-5 h-5 text-purple-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-white">{event.artist}</h3>
                      <p className="text-gray-400 text-sm">{event.venue}</p>
                      <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-gray-500">
                        {event.city && <span>{event.city}{event.region ? `, ${event.region}` : ''}</span>}
                        {event.date && (
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {new Date(event.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                          </span>
                        )}
                      </div>
                      {event.lineup && event.lineup.length > 1 && (
                        <p className="text-gray-500 text-xs mt-1">
                          with {event.lineup.filter(a => a !== event.artist).join(', ')}
                        </p>
                      )}
                    </div>
                    {event.url && (
                      <a
                        href={event.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-shrink-0 px-3 py-2 bg-accent/20 hover:bg-accent/30 text-accent rounded-lg text-sm transition-colors flex items-center gap-1"
                      >
                        <Ticket className="w-4 h-4" />
                        Tickets
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { get } from '../utils/api';
import { Loader2, Music, BookOpen, MapPin, Disc3, Users, Heart, MessageCircle, Share2, Ticket, Calendar, Star, Clock } from 'lucide-react';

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
    default: return 'text-gray-400 bg-gray-400/10';
  }
}

export default function Feed() {
  const [feedItems, setFeedItems] = useState([]);
  const [myActivity, setMyActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('friends');

  useEffect(() => {
    loadFeed();
  }, []);

  const loadFeed = async () => {
    try {
      const [widgetsRes, activityRes] = await Promise.all([
        get('/widgets'),
        get('/activity'),
      ]);

      const widgets = widgetsRes.data || widgetsRes;
      const activity = activityRes.data || activityRes;

      // Build friend feed from widgets data
      const friendActivity = widgets.friend_activity || [];
      const items = friendActivity.map(item => ({
        id: item.id,
        type: item.entity_type || item.type || 'activity',
        userName: item.user_name || item.name || 'A friend',
        action: formatAction(item),
        detail: item.title || item.details || item.content || '',
        timestamp: item.created_at,
        meta: item,
      }));

      setFeedItems(items);

      // My recent activity
      const myItems = (Array.isArray(activity) ? activity : []).slice(0, 20).map(item => ({
        id: item.id,
        type: item.entity_type || 'activity',
        action: item.action || '',
        detail: item.details || '',
        timestamp: item.created_at,
      }));
      setMyActivity(myItems);
    } catch (e) {
      console.error('Failed to load feed:', e);
    } finally {
      setLoading(false);
    }
  };

  function formatAction(item) {
    const type = item.entity_type || item.type || '';
    const action = item.action || '';
    if (action === 'create' && type === 'story') return 'wrote a new story';
    if (action === 'create' && type === 'concert') return 'logged a concert';
    if (action === 'create' && type === 'album') return 'added an album';
    if (action === 'create' && type === 'artist') return 'added a new artist';
    if (type === 'story') return 'shared a story';
    if (type === 'concert') return 'went to a show';
    if (type === 'album') return 'discovered new music';
    return action || 'was active';
  }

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
        <p className="text-gray-400 mt-1">See what your music community is up to</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-white/5 rounded-lg p-1">
        {[
          { id: 'friends', label: 'Friends', icon: Users },
          { id: 'mine', label: 'My Activity', icon: Clock },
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

      {/* Friends Feed */}
      {activeTab === 'friends' && (
        <div className="space-y-4">
          {feedItems.length === 0 ? (
            <div className="text-center py-16">
              <Users className="w-16 h-16 text-gray-600 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-white mb-2">Your feed is quiet</h2>
              <p className="text-gray-400 max-w-md mx-auto">
                Connect with other music lovers to see their concerts, stories, and discoveries here. Head to Connections to find your people.
              </p>
            </div>
          ) : (
            feedItems.map(item => (
              <div key={item.id} className="bg-white/5 border border-white/10 rounded-xl p-5 hover:border-white/20 transition-colors">
                <div className="flex items-start gap-4">
                  {/* Activity icon */}
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${getActivityColor(item.type)}`}>
                    {getActivityIcon(item.type)}
                  </div>

                  <div className="flex-1 min-w-0">
                    {/* Who did what */}
                    <p className="text-white">
                      <span className="font-semibold text-accent">{item.userName}</span>
                      {' '}
                      <span className="text-gray-300">{item.action}</span>
                    </p>

                    {/* Detail */}
                    {item.detail && (
                      <p className="text-gray-400 text-sm mt-1 line-clamp-2">{item.detail}</p>
                    )}

                    {/* Timestamp */}
                    <p className="text-gray-600 text-xs mt-2">{timeAgo(item.timestamp)}</p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* My Activity */}
      {activeTab === 'mine' && (
        <div className="space-y-3">
          {myActivity.length === 0 ? (
            <div className="text-center py-16">
              <Clock className="w-16 h-16 text-gray-600 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-white mb-2">No activity yet</h2>
              <p className="text-gray-400">Start adding artists, concerts, and stories to see your activity here.</p>
            </div>
          ) : (
            myActivity.map(item => (
              <div key={item.id} className="flex items-center gap-3 bg-white/5 border border-white/10 rounded-lg px-4 py-3">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${getActivityColor(item.type)}`}>
                  {getActivityIcon(item.type)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-gray-300 text-sm">
                    <span className="capitalize font-medium text-white">{item.action}</span>
                    {item.detail && <span className="text-gray-400"> — {item.detail}</span>}
                  </p>
                </div>
                <span className="text-gray-600 text-xs flex-shrink-0">{timeAgo(item.timestamp)}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

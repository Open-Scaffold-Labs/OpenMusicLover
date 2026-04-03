import React, { useState, useEffect } from 'react';
import { Plus, Users, Music, BookOpen, Ticket, Clock, Compass, Headphones, ArrowRight } from 'lucide-react';
import GuitarIcon from '../components/GuitarIcon';
import { get } from '../utils/api';
import { formatDate, getCategoryColor, getRatingStars } from '../utils/formatters';

function Dashboard({ user, onNavigate }) {
  const [stats, setStats] = useState({
    totalArtists: 0,
    totalAlbums: 0,
    totalStories: 0,
    totalConcerts: 0,
  });
  const [recentStories, setRecentStories] = useState([]);
  const [upcomingConcerts, setUpcomingConcerts] = useState([]);
  const [liveEvents, setLiveEvents] = useState([]);
  const [recentArtists, setRecentArtists] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [artistsRes, albumsRes, storiesRes, concertsRes] = await Promise.all([
          get('/artists'),
          get('/albums'),
          get('/stories?limit=5'),
          get('/concerts'),
        ]);

        const artists = artistsRes.data || [];
        const concerts = concertsRes.data || [];

        setStats({
          totalArtists: artists.length,
          totalAlbums: albumsRes.data?.length || 0,
          totalStories: storiesRes.data?.length || 0,
          totalConcerts: concerts.length,
        });

        setRecentStories((storiesRes.data || []).slice(0, 4));
        setRecentArtists(artists.slice(0, 5));

        // Find upcoming concerts (future dates)
        const now = new Date();
        const upcoming = concerts
          .filter(c => {
            const d = c.concertDate || c.concert_date;
            return d && new Date(d) >= now;
          })
          .sort((a, b) => new Date(a.concertDate || a.concert_date) - new Date(b.concertDate || b.concert_date))
          .slice(0, 3);
        setUpcomingConcerts(upcoming);

        // Fetch venue-based events for collection artists
        try {
          const eventsRes = await get('/events/for-you');
          setLiveEvents(Array.isArray(eventsRes) ? eventsRes : eventsRes.data || []);
        } catch (e) {
          // Non-critical — silently skip
        }
      } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const StatCard = ({ icon: Icon, label, value, onClick, color }) => (
    <button
      onClick={onClick}
      className="bg-white/5 border border-white/10 rounded-lg p-5 hover:bg-white/10 transition-all hover:scale-105 text-left w-full"
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-gray-400 text-sm mb-1">{label}</p>
          <p className="text-3xl font-bold text-white">{value}</p>
        </div>
        <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${color || 'bg-accent/20'}`}>
          <Icon className="w-6 h-6 text-accent" />
        </div>
      </div>
    </button>
  );

  const SectionHeader = ({ title, actionLabel, onAction }) => (
    <div className="flex items-center justify-between mb-4">
      <h2 className="text-lg font-bold text-white">{title}</h2>
      {actionLabel && (
        <button
          onClick={onAction}
          className="text-accent hover:text-accent-dark text-sm font-medium transition-colors flex items-center gap-1"
        >
          {actionLabel}
          <ArrowRight className="w-4 h-4" />
        </button>
      )}
    </div>
  );

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Welcome + Tagline */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white mb-1">
            Welcome back, {user?.name || user?.username}
          </h1>
          <p className="text-gray-400">Your music life at a glance</p>
        </div>
        <div className="hidden md:flex items-center gap-2 bg-white/5 border border-white/10 rounded-lg px-4 py-2">
          <GuitarIcon size={18} className="text-accent" />
          <span className="text-xs text-gray-400 italic">Your music collection is a memoir</span>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Music} label="Artists" value={stats.totalArtists} onClick={() => onNavigate('collection')} color="bg-accent/20" />
        <StatCard icon={Music} label="Albums" value={stats.totalAlbums} onClick={() => onNavigate('collection')} color="bg-blue-500/20" />
        <StatCard icon={BookOpen} label="Stories" value={stats.totalStories} onClick={() => onNavigate('stories')} color="bg-purple-500/20" />
        <StatCard icon={Ticket} label="Concerts" value={stats.totalConcerts} onClick={() => onNavigate('concerts')} color="bg-rose-500/20" />
      </div>

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Recent Stories (2 cols) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Recent Stories */}
          <div>
            <SectionHeader title="Recent Stories" actionLabel="View All" onAction={() => onNavigate('stories')} />
            {loading ? (
              <div className="text-center py-8 text-gray-400">Loading...</div>
            ) : recentStories.length === 0 ? (
              <div className="bg-white/5 border border-white/10 rounded-lg p-8 text-center text-gray-400">
                <BookOpen className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p className="mb-3">No stories yet. Every album has a story.</p>
                <button
                  onClick={() => onNavigate('stories')}
                  className="bg-accent text-white px-4 py-2 rounded-lg text-sm hover:bg-accent-dark transition-colors"
                >
                  Write Your First Story
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {recentStories.map((story) => (
                  <div
                    key={story.id}
                    className="bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 transition-colors cursor-pointer"
                    onClick={() => onNavigate('stories')}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${getCategoryColor(story.category)}`}>
                        {story.category}
                      </span>
                      <span className="text-xs text-gray-500">{formatDate(story.createdAt || story.created_at)}</span>
                    </div>
                    <h3 className="font-semibold text-white text-sm mb-1">{story.title}</h3>
                    <p className="text-gray-400 text-xs line-clamp-2">
                      {story.content?.substring(0, 120)}...
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Actions */}
          <div>
            <SectionHeader title="Quick Actions" />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <button
                onClick={() => onNavigate('collection')}
                className="bg-accent/10 border border-accent/30 hover:bg-accent/20 text-accent font-medium py-3 px-4 rounded-lg transition-colors flex flex-col items-center gap-2 text-sm"
              >
                <Plus className="w-5 h-5" />
                Add Artist
              </button>
              <button
                onClick={() => onNavigate('stories')}
                className="bg-purple-500/10 border border-purple-400/30 hover:bg-purple-500/20 text-purple-300 font-medium py-3 px-4 rounded-lg transition-colors flex flex-col items-center gap-2 text-sm"
              >
                <BookOpen className="w-5 h-5" />
                Write Story
              </button>
              <button
                onClick={() => onNavigate('concerts')}
                className="bg-rose-500/10 border border-rose-400/30 hover:bg-rose-500/20 text-rose-300 font-medium py-3 px-4 rounded-lg transition-colors flex flex-col items-center gap-2 text-sm"
              >
                <Ticket className="w-5 h-5" />
                Log Concert
              </button>
              <button
                onClick={() => onNavigate('eras')}
                className="bg-amber-500/10 border border-amber-400/30 hover:bg-amber-500/20 text-amber-300 font-medium py-3 px-4 rounded-lg transition-colors flex flex-col items-center gap-2 text-sm"
              >
                <Clock className="w-5 h-5" />
                View Timeline
              </button>
            </div>
          </div>
        </div>

        {/* Right Sidebar */}
        <div className="space-y-6">
          {/* Upcoming Concerts */}
          <div>
            <SectionHeader title="Upcoming Shows" actionLabel="Find Tickets" onAction={() => onNavigate('tickets')} />
            {upcomingConcerts.length === 0 && liveEvents.length === 0 ? (
              <div className="bg-white/5 border border-white/10 rounded-lg p-4 text-center text-gray-400 text-sm">
                <Ticket className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p>No upcoming shows</p>
              </div>
            ) : (
              <div className="space-y-2">
                {/* Personal concert entries */}
                {upcomingConcerts.map((concert) => (
                  <div key={concert.id} className="bg-white/5 border border-white/10 rounded-lg p-3 hover:bg-white/10 transition-colors">
                    <p className="text-white text-sm font-medium">{concert.venue}</p>
                    <p className="text-gray-400 text-xs">{concert.city}{concert.state ? `, ${concert.state}` : ''}</p>
                    <p className="text-accent text-xs mt-1">{formatDate(concert.concertDate || concert.concert_date)}</p>
                  </div>
                ))}
                {/* Venue-based events for your artists */}
                {liveEvents.slice(0, 3).map((evt) => (
                  <button
                    key={evt.id}
                    onClick={() => onNavigate('tickets')}
                    className="w-full bg-white/5 border border-white/10 rounded-lg p-3 hover:bg-white/10 transition-colors text-left"
                  >
                    <div className="flex items-center gap-2">
                      {evt.image_url && <img src={evt.image_url} alt="" className="w-8 h-8 rounded object-cover flex-shrink-0" />}
                      <div className="min-w-0 flex-1">
                        <p className="text-white text-sm font-medium truncate">{evt.artist_name || evt.title}</p>
                        <p className="text-gray-400 text-xs truncate">{evt.venue_name}{evt.venue_city ? `, ${evt.venue_city}` : ''}</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between mt-1">
                      <p className="text-accent text-xs">{evt.event_date ? (() => { try { const d = new Date(evt.event_date); return isNaN(d.getTime()) ? 'TBA' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); } catch { return 'TBA'; } })() : 'TBA'}</p>
                      {evt.min_price != null && <p className="text-gray-500 text-xs">from ${Math.round(parseFloat(evt.min_price))}</p>}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Recent Artists */}
          <div>
            <SectionHeader title="Your Artists" actionLabel="Collection" onAction={() => onNavigate('collection')} />
            {recentArtists.length === 0 ? (
              <div className="bg-white/5 border border-white/10 rounded-lg p-4 text-center text-gray-400 text-sm">
                <Music className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p>No artists yet</p>
              </div>
            ) : (
              <div className="space-y-1">
                {recentArtists.map((artist) => (
                  <button
                    key={artist.id}
                    onClick={() => onNavigate('artistDetail', artist.id)}
                    className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-white/10 transition-colors text-left"
                  >
                    <div className="w-8 h-8 bg-accent/20 rounded-full flex items-center justify-center flex-shrink-0">
                      <Music className="w-4 h-4 text-accent" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-white text-sm font-medium truncate">{artist.name}</p>
                      {(artist.personalRating || artist.personal_rating) && (
                        <p className="text-amber-400 text-xs">{getRatingStars(artist.personalRating || artist.personal_rating)}</p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Explore Links */}
          <div>
            <SectionHeader title="Explore" />
            <div className="space-y-2">
              <button
                onClick={() => onNavigate('discover')}
                className="w-full flex items-center gap-3 p-3 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 transition-colors text-left"
              >
                <Compass className="w-5 h-5 text-emerald-400" />
                <div>
                  <p className="text-white text-sm font-medium">Discover Blogs</p>
                  <p className="text-gray-400 text-xs">Curated editorial sources</p>
                </div>
              </button>
              <button
                onClick={() => onNavigate('gear')}
                className="w-full flex items-center gap-3 p-3 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 transition-colors text-left"
              >
                <Headphones className="w-5 h-5 text-blue-400" />
                <div>
                  <p className="text-white text-sm font-medium">Gear & Rituals</p>
                  <p className="text-gray-400 text-xs">Your listening setup</p>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;

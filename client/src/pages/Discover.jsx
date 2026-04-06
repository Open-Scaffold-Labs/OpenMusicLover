import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { get, post } from '../utils/api';
import { Compass, ExternalLink, Search, Newspaper, Mic, Radio, Globe, BookOpen, Plug, Database, Activity, CheckCircle, Circle, Zap, Loader2, Plus, Check, Music, X, MapPin, Calendar, Ticket, TrendingUp, Star, ChevronRight, Filter } from 'lucide-react';
import CoverImage from '../components/CoverImage';

// MCP Connector definitions
const MCP_CONNECTORS = [
  {
    id: 'discogs',
    name: 'Discogs',
    description: 'World\'s largest music database. Import your collection, get release details, market values.',
    status: 'available',
    capabilities: ['Collection Import', 'Release Data', 'Market Values', 'Label Info'],
    icon: '\u{1F4C0}',
    color: '#333',
  },
  {
    id: 'musicbrainz',
    name: 'MusicBrainz',
    description: 'Open music encyclopedia. Accurate metadata, recording relationships, and credits.',
    status: 'available',
    capabilities: ['Artist Metadata', 'Recording Credits', 'Release Groups', 'Genre Tags'],
    icon: '\u{1F3B5}',
    color: '#BA478F',
  },
  {
    id: 'lastfm',
    name: 'Last.fm',
    description: 'Scrobbling and listening history. Import your play counts and discover patterns.',
    status: 'available',
    capabilities: ['Listening History', 'Play Counts', 'Similar Artists', 'Weekly Charts'],
    icon: '\u{1F4CA}',
    color: '#D51007',
  },
  {
    id: 'spotify',
    name: 'Spotify',
    description: 'Connect your Spotify account to import top artists, saved albums, and listening history.',
    status: 'available',
    capabilities: ['Top Artists Import', 'Saved Albums', 'Recently Played', 'Playlist Sync'],
    icon: '\u{1F7E2}',
    color: '#1DB954',
  },
  {
    id: 'songkick',
    name: 'Songkick',
    description: 'Concert tracking and live event discovery. Import past concerts.',
    status: 'coming_soon',
    capabilities: ['Concert History', 'Tour Alerts', 'Venue Info', 'Setlists'],
    icon: '\u{1F3A4}',
    color: '#F80046',
  },
  {
    id: 'bandsintown',
    name: 'Bandsintown',
    description: 'Live concert alerts based on artists in your collection. Check your Feed for upcoming shows.',
    status: 'connected',
    capabilities: ['Tour Tracking', 'Upcoming Shows', 'Local Concerts', 'Artist Alerts'],
    icon: '\u{1F3AA}',
    color: '#00CEC8',
  },
  {
    id: 'apple_music',
    name: 'Apple Music / iTunes',
    description: 'Search and import album data, track listings, and cover art from iTunes.',
    status: 'connected',
    capabilities: ['Album Search', 'Track Import', 'Cover Art', 'Preview URLs'],
    icon: '\u{1F34E}',
    color: '#FC3C44',
  },
];

const EDITORIAL_SOURCES = [
  { id: 1, name: 'Obscure Sound', url: 'https://obscuresound.com', description: 'Underground and alternative music discovery', category: 'Discovery' },
  { id: 2, name: 'Indie Shuffle', url: 'https://www.indieshuffleblog.com', description: 'Curated indie and electronic tracks daily', category: 'Discovery' },
  { id: 3, name: 'The Line of Best Fit', url: 'https://www.thelineofbestfit.com', description: 'Independent music journalism and reviews', category: 'Discovery' },
  { id: 4, name: 'EARMILK', url: 'https://www.earmilk.com', description: 'Emerging artists and experimental sounds', category: 'Discovery' },
  { id: 5, name: 'Atwood Magazine', url: 'https://www.atwoodmagazine.com', description: 'Artist spotlights and music discovery magazine', category: 'Discovery' },
  { id: 6, name: 'Two Story Melody', url: 'https://www.twostorymelody.com', description: 'Music narratives and behind-the-songs stories', category: 'Storytelling' },
  { id: 7, name: 'Song Exploder', url: 'https://www.songexploder.net', description: 'Artists breaking down their creative process', category: 'Storytelling' },
  { id: 8, name: 'Hype Machine', url: 'https://hypemachine.com', description: 'Music bloggers and editorial curation platform', category: 'Storytelling' },
  { id: 9, name: 'BrooklynVegan', url: 'https://www.brooklynvegan.com', description: 'Concert listings and live music coverage', category: 'Live' },
  { id: 10, name: 'Oh My Rockness', url: 'https://ohmyrockness.com', description: 'NYC concert guide and music discovery', category: 'Live' },
  { id: 11, name: 'Ones To Watch', url: 'https://www.onestowatch.com', description: 'Emerging artists and live performance coverage', category: 'Live' },
  { id: 12, name: 'Songkick Blog', url: 'https://www.songkick.com/articles', description: 'Concert announcements and tour insights', category: 'Live' },
  { id: 13, name: 'Indie on the Move', url: 'https://www.indieonthemove.com', description: 'Independent artist resources and opportunities', category: 'Industry' },
  { id: 14, name: 'A&R Factory', url: 'https://www.arfactory.com', description: 'Music industry insight and talent development', category: 'Industry' },
  { id: 15, name: 'Kings of A&R', url: 'https://kingsofar.com', description: 'Artist development and music business strategy', category: 'Industry' },
  { id: 16, name: 'Indie Music Academy', url: 'https://www.indiemusicacademy.com', description: 'Education for independent artists and musicians', category: 'Industry' },
  { id: 17, name: 'Aquarium Drunkard', url: 'https://www.aquariumdrunkard.com', description: 'Psych, folk, and experimental music editorial', category: 'Genre' },
  { id: 18, name: 'No Depression', url: 'https://www.nodepression.com', description: 'Americana, country, and roots music coverage', category: 'Genre' },
  { id: 19, name: '2DopeBoyz', url: 'https://2dopeboyz.com', description: 'Hip-hop news, reviews, and mixtape releases', category: 'Genre' },
  { id: 20, name: 'Japanese Breakfast Blog', url: 'https://www.japanesebreakfast.com/journal', description: 'Asian indie, experimental, and alternative music', category: 'Genre' },
];

const CATEGORIES = [
  { value: 'All', label: 'All Sources', icon: Globe },
  { value: 'Discovery', label: 'Discovery Blogs', icon: Compass },
  { value: 'Storytelling', label: 'Storytelling', icon: BookOpen },
  { value: 'Live', label: 'Live & Concert', icon: Radio },
  { value: 'Industry', label: 'Artist Development', icon: Mic },
  { value: 'Genre', label: 'Genre Niches', icon: Newspaper },
];

function Discover({ onNavigate }) {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('shows');

  // Shows / For-You state
  const [forYouEvents, setForYouEvents] = useState([]);
  const [trendingEvents, setTrendingEvents] = useState([]);
  const [showsLoading, setShowsLoading] = useState(false);
  const [userProfile, setUserProfile] = useState(null);
  const [showsStateFilter, setShowsStateFilter] = useState('');
  const [showsSubTab, setShowsSubTab] = useState('for-you');

  // MusicBrainz search state
  const [mbQuery, setMbQuery] = useState('');
  const [mbResults, setMbResults] = useState([]);
  const [mbSearching, setMbSearching] = useState(false);
  const [mbError, setMbError] = useState('');
  const [addedArtists, setAddedArtists] = useState(new Set());
  const [addingId, setAddingId] = useState(null);

  // iTunes album search state
  const [itunesQuery, setItunesQuery] = useState('');
  const [itunesResults, setItunesResults] = useState([]);
  const [itunesSearching, setItunesSearching] = useState(false);

  // Spotify state
  const [spotifyStatus, setSpotifyStatus] = useState({ connected: false, configured: false });
  const [spotifyTopArtists, setSpotifyTopArtists] = useState([]);
  const [spotifyLoading, setSpotifyLoading] = useState(false);
  const [spotifyImporting, setSpotifyImporting] = useState(false);
  const [spotifyImportResult, setSpotifyImportResult] = useState(null);
  const [tasteProfile, setTasteProfile] = useState(null);
  const [tasteBuildLoading, setTasteBuildLoading] = useState(false);

  const searchMusicBrainz = useCallback(async () => {
    if (!mbQuery.trim()) return;
    setMbSearching(true);
    setMbError('');
    try {
      const res = await fetch(
        `https://musicbrainz.org/ws/2/artist/?query=${encodeURIComponent(mbQuery)}&fmt=json&limit=15`,
        { headers: { 'User-Agent': 'OpenMusicLover/1.0 (https://open-music-lover.vercel.app)' } }
      );
      if (!res.ok) throw new Error('MusicBrainz API error');
      const data = await res.json();
      setMbResults(data.artists || []);
    } catch (e) {
      setMbError('Search failed. MusicBrainz may be rate-limiting. Try again in a moment.');
      console.error('MusicBrainz search error:', e);
    } finally {
      setMbSearching(false);
    }
  }, [mbQuery]);

  const addArtistToCollection = async (mbArtist) => {
    setAddingId(mbArtist.id);
    try {
      const genres = (mbArtist.tags || [])
        .sort((a, b) => (b.count || 0) - (a.count || 0))
        .slice(0, 5)
        .map(t => t.name);

      const beginYear = mbArtist['life-span']?.begin
        ? parseInt(mbArtist['life-span'].begin.split('-')[0])
        : null;

      await post('/artists', {
        name: mbArtist.name,
        genres: genres,
        musicbrainz_id: mbArtist.id,
        discovery_year: beginYear || new Date().getFullYear(),
        notes: [
          mbArtist.disambiguation ? mbArtist.disambiguation : '',
          mbArtist.country ? `Country: ${mbArtist.country}` : '',
          mbArtist.type ? `Type: ${mbArtist.type}` : '',
        ].filter(Boolean).join(' | ') || null,
      });

      setAddedArtists(prev => new Set([...prev, mbArtist.id]));
    } catch (e) {
      console.error('Failed to add artist:', e);
    } finally {
      setAddingId(null);
    }
  };

  const searchItunes = useCallback(async () => {
    if (!itunesQuery.trim()) return;
    setItunesSearching(true);
    try {
      const res = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(itunesQuery)}&entity=album&limit=20`
      );
      const data = await res.json();
      setItunesResults(data.results || []);
    } catch (e) {
      console.error('iTunes search error:', e);
    } finally {
      setItunesSearching(false);
    }
  }, [itunesQuery]);

  // Spotify handlers
  const checkSpotifyStatus = useCallback(async () => {
    try {
      const res = await get('/spotify/status');
      setSpotifyStatus(res.data || res);
    } catch (e) {
      setSpotifyStatus({ connected: false, configured: false });
    }
  }, []);

  const connectSpotify = async () => {
    try {
      const res = await get('/spotify/auth-url');
      const data = res.data || res;
      if (data.url) {
        window.open(data.url, '_blank');
      }
    } catch (e) {
      console.error('Failed to get Spotify auth URL:', e);
    }
  };

  const loadSpotifyTopArtists = async () => {
    setSpotifyLoading(true);
    try {
      const res = await get('/spotify/top-artists?time_range=long_term&limit=30');
      setSpotifyTopArtists(Array.isArray(res) ? res : (res?.data || []));
    } catch (e) {
      console.error('Failed to load Spotify top artists:', e);
    } finally {
      setSpotifyLoading(false);
    }
  };

  const importSpotifyArtists = async () => {
    setSpotifyImporting(true);
    try {
      const res = await post('/spotify/import-top-artists', { time_range: 'long_term' });
      setSpotifyImportResult(res.data || res);
    } catch (e) {
      console.error('Failed to import Spotify artists:', e);
    } finally {
      setSpotifyImporting(false);
    }
  };

  const fetchTasteProfile = useCallback(async () => {
    try {
      const res = await get('/spotify/taste-profile');
      const data = res.data || res;
      if (data.profile) setTasteProfile(data.profile);
    } catch { /* no profile yet */ }
  }, []);

  const buildTasteProfile = async () => {
    setTasteBuildLoading(true);
    try {
      const res = await post('/spotify/build-taste-profile', {});
      const data = res.data || res;
      setTasteProfile(data);
    } catch (e) {
      console.error('Failed to build taste profile:', e);
    } finally {
      setTasteBuildLoading(false);
    }
  };

  // Check Spotify status on mount
  useState(() => { checkSpotifyStatus(); fetchTasteProfile(); });

  // Shows: fetch personalized + trending events
  const fetchForYou = useCallback(async () => {
    setShowsLoading(true);
    try {
      const params = new URLSearchParams({ limit: 40 });
      if (showsStateFilter) params.append('state', showsStateFilter);
      const res = await get(`/events/for-you?${params}`);
      const data = res.data || res;
      setForYouEvents(data.events || []);
      setUserProfile(data.profile || null);
    } catch (e) {
      console.warn('For-you fetch failed:', e);
      setForYouEvents([]);
    } finally {
      setShowsLoading(false);
    }
  }, [showsStateFilter]);

  const fetchTrending = useCallback(async () => {
    try {
      const params = new URLSearchParams({ limit: 20 });
      if (showsStateFilter) params.append('state', showsStateFilter);
      const res = await get(`/events/trending?${params}`);
      setTrendingEvents(Array.isArray(res) ? res : (res?.data || []));
    } catch (e) {
      console.warn('Trending fetch failed:', e);
      setTrendingEvents([]);
    }
  }, [showsStateFilter]);

  useEffect(() => {
    if (activeTab === 'shows') {
      fetchForYou();
      fetchTrending();
    }
  }, [activeTab, showsStateFilter]);

  const filteredSources = useMemo(() => {
    return EDITORIAL_SOURCES.filter((source) => {
      const matchesCategory = selectedCategory === 'All' || source.category === selectedCategory;
      const matchesSearch = source.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                           source.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [selectedCategory, searchQuery]);

  const getCategoryIcon = (category) => {
    const config = CATEGORIES.find((c) => c.value === category);
    return config?.icon || Globe;
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div>
        <div className="flex items-center gap-3 mb-2">
          <Compass className="w-8 h-8 text-accent" />
          <h1 className="text-4xl font-bold text-white">Discover</h1>
        </div>
        <p className="text-gray-400">Search, import, and discover music from real databases</p>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-1 bg-white/5 rounded-lg p-1">
        {[
          { id: 'shows', label: 'Shows For You', icon: Ticket },
          { id: 'search', label: 'Artist Search', icon: Search },
          { id: 'albums', label: 'Album Search', icon: Music },
          { id: 'editorial', label: 'Editorial', icon: Newspaper },
          { id: 'connectors', label: 'Connectors', icon: Plug },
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

      {/* ============ SHOWS FOR YOU TAB ============ */}
      {activeTab === 'shows' && (
        <div className="space-y-6">
          {/* Profile summary + filters */}
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            {userProfile && (
              <div className="flex items-center gap-4 text-sm">
                <span className="text-gray-400">
                  Based on <span className="text-white font-medium">{userProfile.collection_size}</span> artists in your collection
                </span>
                {userProfile.top_genres.length > 0 && (
                  <div className="flex gap-1 flex-wrap">
                    {userProfile.top_genres.slice(0, 5).map(g => (
                      <span key={g} className="px-2 py-0.5 bg-accent/10 text-accent rounded text-xs">{g}</span>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="flex gap-2 items-center">
              <Filter className="w-4 h-4 text-gray-500" />
              <select
                value={showsStateFilter}
                onChange={(e) => setShowsStateFilter(e.target.value)}
                className="bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-accent/50"
              >
                <option value="">All States</option>
                {['CA','NY','TX','FL','IL','PA','OH','GA','NC','MI','WA','CO','TN','OR','MA','AZ','MN','WI','MO','IN','LA','VA','NJ','MD','SC'].map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Sub-tabs */}
          <div className="flex gap-2">
            {[
              { id: 'for-you', label: 'For You', icon: Star, count: forYouEvents.length },
              { id: 'trending', label: 'Trending', icon: TrendingUp, count: trendingEvents.length },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setShowsSubTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  showsSubTab === tab.id ? 'bg-accent/20 text-accent border border-accent/30' : 'bg-white/5 text-gray-400 border border-white/10 hover:text-white'
                }`}
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
                {tab.count > 0 && <span className="bg-white/10 px-1.5 py-0.5 rounded text-xs">{tab.count}</span>}
              </button>
            ))}
          </div>

          {/* Taste DNA Card */}
          {tasteProfile && tasteProfile.genre_dna && (
            <div className="bg-gradient-to-r from-accent/10 to-emerald-500/10 border border-accent/20 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-accent" />
                  Your Taste DNA
                  {tasteProfile.stats?.mainstream_score != null && (
                    <span className="text-xs text-gray-400 font-normal">
                      {tasteProfile.stats.mainstream_score < 40 ? 'Deep cuts lover' : tasteProfile.stats.mainstream_score < 60 ? 'Balanced explorer' : 'Mainstream leaning'}
                    </span>
                  )}
                </h3>
                <button
                  onClick={buildTasteProfile}
                  disabled={tasteBuildLoading}
                  className="text-xs text-accent hover:text-white transition-colors flex items-center gap-1"
                >
                  {tasteBuildLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
                  Refresh
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {tasteProfile.genre_dna.slice(0, 12).map((g, i) => (
                  <span
                    key={g.genre}
                    className="px-2.5 py-1 rounded-full text-xs font-medium"
                    style={{
                      backgroundColor: `rgba(59, 130, 246, ${Math.max(0.08, 0.3 - i * 0.02)})`,
                      color: i < 3 ? '#60a5fa' : i < 7 ? '#93c5fd' : '#9ca3af',
                      borderWidth: 1,
                      borderColor: i < 3 ? 'rgba(96, 165, 250, 0.3)' : 'rgba(255,255,255,0.05)',
                    }}
                  >
                    {g.genre}
                  </span>
                ))}
              </div>
            </div>
          )}

          {showsLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-8 h-8 text-accent animate-spin" />
            </div>
          ) : (
            <>
              {/* FOR YOU events */}
              {showsSubTab === 'for-you' && (
                <div className="space-y-3">
                  {forYouEvents.length === 0 ? (
                    <div className="text-center py-16">
                      <Ticket className="w-16 h-16 text-gray-700 mx-auto mb-4" />
                      <h2 className="text-xl font-bold text-white mb-2">No Matches Yet</h2>
                      <p className="text-gray-400 max-w-md mx-auto">
                        Add more artists to your collection so we can match you with upcoming shows. Try the Artist Search tab to get started.
                      </p>
                    </div>
                  ) : (
                    forYouEvents.map(event => (
                      <div
                        key={event.id}
                        className="bg-white/5 border border-white/10 rounded-xl p-4 hover:border-accent/20 transition-all cursor-pointer group"
                      >
                        <div className="flex gap-4">
                          {/* Date badge */}
                          <div className="flex-shrink-0 w-14 text-center">
                            <div className="text-xs text-accent font-semibold uppercase">
                              {new Date(event.event_date).toLocaleDateString('en-US', { month: 'short' })}
                            </div>
                            <div className="text-2xl font-bold text-white leading-tight">
                              {new Date(event.event_date).getDate()}
                            </div>
                            <div className="text-xs text-gray-500">
                              {new Date(event.event_date).toLocaleDateString('en-US', { weekday: 'short' })}
                            </div>
                          </div>

                          {/* Event info */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h3 className="font-semibold text-white group-hover:text-accent transition-colors truncate">
                                  {event.artist_name || event.title}
                                </h3>
                                {event.artist_name && event.title !== event.artist_name && (
                                  <p className="text-gray-500 text-sm truncate">{event.title}</p>
                                )}
                              </div>

                              {/* Match badge */}
                              <div className={`flex-shrink-0 px-2 py-1 rounded text-xs font-medium ${
                                event.match_type === 'collection'
                                  ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                                  : event.match_type === 'spotify'
                                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                  : event.match_type === 'genre'
                                  ? 'bg-accent/20 text-accent border border-accent/30'
                                  : 'bg-white/10 text-gray-400'
                              }`}>
                                {event.match_type === 'collection' ? 'Your Artist' : event.match_type === 'spotify' ? 'Spotify Match' : event.match_type === 'genre' ? 'Genre Match' : 'Discover'}
                              </div>
                            </div>

                            <div className="flex items-center gap-3 mt-1.5 text-sm text-gray-400">
                              <span className="flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5" />
                                {event.venue_name}, {event.venue_city}, {event.venue_state}
                              </span>
                              {event.start_time && (
                                <span className="flex items-center gap-1">
                                  <Calendar className="w-3.5 h-3.5" />
                                  {event.start_time}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-3 mt-2">
                              {event.match_reasons && event.match_reasons.length > 0 && (
                                <div className="flex gap-1">
                                  {event.match_reasons.map((r, i) => (
                                    <span key={i} className="text-xs text-gray-500 bg-white/5 px-2 py-0.5 rounded">{r}</span>
                                  ))}
                                </div>
                              )}
                              <div className="ml-auto flex items-center gap-2 text-sm">
                                {event.min_price && (
                                  <span className="text-accent font-medium">
                                    from ${parseFloat(event.min_price).toFixed(0)}
                                  </span>
                                )}
                                {event.total_available > 0 && (
                                  <span className="text-gray-500 text-xs">
                                    {event.total_available} left
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TRENDING events */}
              {showsSubTab === 'trending' && (
                <div className="space-y-3">
                  {trendingEvents.length === 0 ? (
                    <div className="text-center py-16">
                      <TrendingUp className="w-16 h-16 text-gray-700 mx-auto mb-4" />
                      <h2 className="text-xl font-bold text-white mb-2">No Trending Events</h2>
                      <p className="text-gray-400">Check back soon — events will appear as tickets sell.</p>
                    </div>
                  ) : (
                    trendingEvents.map((event, idx) => (
                      <div
                        key={event.id}
                        className="bg-white/5 border border-white/10 rounded-xl p-4 hover:border-accent/20 transition-all group"
                      >
                        <div className="flex gap-4 items-center">
                          <div className="flex-shrink-0 w-8 text-center">
                            <span className={`text-lg font-bold ${idx < 3 ? 'text-accent' : 'text-gray-600'}`}>
                              {idx + 1}
                            </span>
                          </div>
                          <div className="flex-shrink-0 w-14 text-center">
                            <div className="text-xs text-accent font-semibold uppercase">
                              {new Date(event.event_date).toLocaleDateString('en-US', { month: 'short' })}
                            </div>
                            <div className="text-xl font-bold text-white leading-tight">
                              {new Date(event.event_date).getDate()}
                            </div>
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3 className="font-semibold text-white group-hover:text-accent transition-colors truncate">
                              {event.artist_name || event.title}
                            </h3>
                            <div className="flex items-center gap-2 text-sm text-gray-400 mt-0.5">
                              <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                              <span className="truncate">{event.venue_name}, {event.venue_city} {event.venue_state}</span>
                            </div>
                          </div>
                          <div className="flex-shrink-0 text-right">
                            {event.min_price && (
                              <div className="text-accent font-medium text-sm">
                                ${parseFloat(event.min_price).toFixed(0)}+
                              </div>
                            )}
                            {event.tickets_sold > 0 && (
                              <div className="text-xs text-gray-500">{event.tickets_sold} sold</div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ============ ARTIST SEARCH TAB (MusicBrainz) ============ */}
      {activeTab === 'search' && (
        <div className="space-y-6">
          <div className="bg-accent/10 border border-accent/30 rounded-lg p-4">
            <p className="text-accent text-sm">
              Search MusicBrainz — the open music encyclopedia — and add artists directly to your collection with real metadata, genres, and credits.
            </p>
          </div>

          <div className="flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-500" />
              <input
                type="text"
                placeholder="Search for an artist (e.g., Radiohead, St. Vincent, Khruangbin)..."
                value={mbQuery}
                onChange={(e) => setMbQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && searchMusicBrainz()}
                className="w-full bg-white/5 border border-white/10 rounded-lg pl-12 pr-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-accent/50"
              />
            </div>
            <button
              onClick={searchMusicBrainz}
              disabled={mbSearching || !mbQuery.trim()}
              className="px-6 py-3 bg-accent hover:bg-accent/80 disabled:opacity-50 text-white rounded-lg font-medium transition-colors flex items-center gap-2"
            >
              {mbSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Search
            </button>
          </div>

          {mbError && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-400 text-sm">{mbError}</div>
          )}

          {/* Results */}
          <div className="space-y-3">
            {mbResults.map(artist => {
              const isAdded = addedArtists.has(artist.id);
              const isAdding = addingId === artist.id;
              const tags = (artist.tags || []).sort((a, b) => (b.count || 0) - (a.count || 0)).slice(0, 4);
              const lifespan = artist['life-span'];

              return (
                <div key={artist.id} className="bg-white/5 border border-white/10 rounded-xl p-5 hover:border-accent/20 transition-colors">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-1">
                        <h3 className="text-lg font-semibold text-white">{artist.name}</h3>
                        {artist.score && (
                          <span className="text-xs text-gray-500 bg-white/5 px-2 py-0.5 rounded">{artist.score}% match</span>
                        )}
                      </div>
                      {artist.disambiguation && (
                        <p className="text-gray-500 text-sm mb-1">{artist.disambiguation}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 text-xs text-gray-400 mb-2">
                        {artist.type && <span>{artist.type}</span>}
                        {artist.country && <span>{artist.country}</span>}
                        {lifespan?.begin && (
                          <span>{lifespan.begin.split('-')[0]}{lifespan.ended ? ` - ${(lifespan.end || '').split('-')[0]}` : ' - present'}</span>
                        )}
                      </div>
                      {tags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {tags.map(t => (
                            <span key={t.name} className="px-2 py-0.5 bg-accent/10 text-accent rounded text-xs">{t.name}</span>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => addArtistToCollection(artist)}
                      disabled={isAdded || isAdding}
                      className={`flex-shrink-0 px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
                        isAdded
                          ? 'bg-green-500/20 text-green-400 cursor-default'
                          : 'bg-accent hover:bg-accent/80 text-white'
                      }`}
                    >
                      {isAdding ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isAdded ? (
                        <>
                          <Check className="w-4 h-4" />
                          Added
                        </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4" />
                          Add to Collection
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}

            {mbResults.length === 0 && mbQuery && !mbSearching && (
              <div className="text-center py-12">
                <Search className="w-12 h-12 text-gray-600 mx-auto mb-3" />
                <p className="text-gray-400">Search for artists to see results here</p>
              </div>
            )}

            {!mbQuery && mbResults.length === 0 && (
              <div className="text-center py-12">
                <Music className="w-16 h-16 text-gray-700 mx-auto mb-4" />
                <h2 className="text-xl font-bold text-white mb-2">Find Your Artists</h2>
                <p className="text-gray-400 max-w-md mx-auto">
                  Search by name to discover artists and import them into your collection with genre tags, country, and metadata from MusicBrainz.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============ ALBUM SEARCH TAB (iTunes) ============ */}
      {activeTab === 'albums' && (
        <div className="space-y-6">
          <div className="bg-accent/10 border border-accent/30 rounded-lg p-4">
            <p className="text-accent text-sm">
              Search the iTunes catalog for albums, cover art, and track listings. Find album details to add to your collection.
            </p>
          </div>

          <div className="flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-500" />
              <input
                type="text"
                placeholder="Search for albums (e.g., OK Computer, Punisher, Black Star)..."
                value={itunesQuery}
                onChange={(e) => setItunesQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && searchItunes()}
                className="w-full bg-white/5 border border-white/10 rounded-lg pl-12 pr-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-accent/50"
              />
            </div>
            <button
              onClick={searchItunes}
              disabled={itunesSearching || !itunesQuery.trim()}
              className="px-6 py-3 bg-accent hover:bg-accent/80 disabled:opacity-50 text-white rounded-lg font-medium transition-colors flex items-center gap-2"
            >
              {itunesSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Search
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {itunesResults.map(album => (
              <div key={album.collectionId} className="bg-white/5 border border-white/10 rounded-xl p-4 flex gap-4 hover:border-accent/20 transition-colors">
                <img
                  src={album.artworkUrl100?.replace('100x100', '200x200')}
                  alt={album.collectionName}
                  className="w-20 h-20 rounded-lg object-cover flex-shrink-0"
                  onError={(e) => { e.target.style.display = 'none'; }}
                />
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-white text-sm truncate">{album.collectionName}</h3>
                  <p className="text-gray-400 text-xs truncate">{album.artistName}</p>
                  <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
                    {album.releaseDate && <span>{new Date(album.releaseDate).getFullYear()}</span>}
                    {album.primaryGenreName && <span>{album.primaryGenreName}</span>}
                    {album.trackCount && <span>{album.trackCount} tracks</span>}
                  </div>
                  <a
                    href={album.collectionViewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-accent text-xs mt-2 hover:underline"
                  >
                    View on Apple Music <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>

          {itunesResults.length === 0 && !itunesSearching && (
            <div className="text-center py-12">
              <Music className="w-16 h-16 text-gray-700 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-white mb-2">Search Albums</h2>
              <p className="text-gray-400 max-w-md mx-auto">
                Find albums with cover art and track details from the iTunes catalog.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ============ MCP CONNECTORS TAB ============ */}
      {activeTab === 'connectors' && (
        <div className="space-y-6">
          <div className="bg-accent/10 border border-accent/30 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-2">
              <Zap className="w-4 h-4 text-accent" />
              <span className="text-accent font-medium text-sm">Model Context Protocol</span>
            </div>
            <p className="text-gray-300 text-sm leading-relaxed">
              Rizzona connects to external music databases through MCP. Each connector enriches your collection with metadata, history, and recommendations.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MCP_CONNECTORS.map(connector => (
              <div
                key={connector.id}
                className={`bg-white/5 border rounded-xl p-5 transition-all ${
                  connector.status === 'connected'
                    ? 'border-green-500/30 bg-green-500/5'
                    : 'border-white/10 hover:border-accent/30'
                }`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">{connector.icon}</span>
                    <div>
                      <h3 className="font-semibold text-white">{connector.name}</h3>
                      <div className="flex items-center gap-1 mt-0.5">
                        {connector.status === 'connected' && (
                          <span className="flex items-center gap-1 text-xs text-green-400">
                            <CheckCircle className="w-3 h-3" /> Connected
                          </span>
                        )}
                        {connector.status === 'available' && (
                          <span className="flex items-center gap-1 text-xs text-accent">
                            <Circle className="w-3 h-3" /> Available
                          </span>
                        )}
                        {connector.status === 'coming_soon' && (
                          <span className="flex items-center gap-1 text-xs text-gray-500">
                            <Circle className="w-3 h-3" /> Coming Soon
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <p className="text-gray-400 text-sm mb-3">{connector.description}</p>

                <div className="flex flex-wrap gap-1 mb-4">
                  {connector.capabilities.map(cap => (
                    <span key={cap} className="px-2 py-0.5 bg-white/5 border border-white/10 rounded text-xs text-gray-400">
                      {cap}
                    </span>
                  ))}
                </div>

                {connector.id === 'musicbrainz' && (
                  <button
                    onClick={() => setActiveTab('search')}
                    className="w-full py-2 bg-accent hover:bg-accent/80 text-white text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
                  >
                    <Search className="w-4 h-4" /> Search & Import Artists
                  </button>
                )}

                {connector.id === 'apple_music' && (
                  <button
                    onClick={() => setActiveTab('albums')}
                    className="w-full py-2 bg-green-500/20 border border-green-500/30 hover:bg-green-500/30 text-green-400 text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
                  >
                    <Search className="w-4 h-4" /> Search Albums
                  </button>
                )}

                {connector.id === 'discogs' && (
                  <a
                    href="https://www.discogs.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2 bg-accent hover:bg-accent/80 text-white text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
                  >
                    <ExternalLink className="w-4 h-4" /> Browse Discogs
                  </a>
                )}

                {connector.id === 'lastfm' && (
                  <a
                    href="https://www.last.fm"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2 bg-accent hover:bg-accent/80 text-white text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
                  >
                    <ExternalLink className="w-4 h-4" /> Visit Last.fm
                  </a>
                )}

                {connector.id === 'spotify' && (
                  spotifyStatus.connected ? (
                    <button
                      onClick={importSpotifyArtists}
                      disabled={spotifyImporting}
                      className="w-full py-2 bg-green-500/20 border border-green-500/30 hover:bg-green-500/30 text-green-400 text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
                    >
                      {spotifyImporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                      {spotifyImporting ? 'Importing...' : spotifyImportResult ? `Imported ${spotifyImportResult.imported} artists` : 'Import Top Artists'}
                    </button>
                  ) : spotifyStatus.configured ? (
                    <button
                      onClick={connectSpotify}
                      className="w-full py-2 bg-accent hover:bg-accent/80 text-white text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
                    >
                      Connect Spotify
                    </button>
                  ) : (
                    <div className="w-full py-2 bg-white/5 text-gray-500 text-sm rounded-lg text-center">
                      Requires Spotify API credentials
                    </div>
                  )
                )}

                {['songkick', 'bandsintown'].includes(connector.id) && (
                  connector.id === 'bandsintown' ? (
                    <a
                      href="https://www.bandsintown.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2 bg-accent hover:bg-accent/80 text-white text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
                    >
                      <ExternalLink className="w-4 h-4" /> Browse Shows
                    </a>
                  ) : (
                    <div className="w-full py-2 bg-white/5 text-gray-500 text-sm rounded-lg text-center cursor-not-allowed">
                      Requires partnership license
                    </div>
                  )
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ============ EDITORIAL SOURCES TAB ============ */}
      {activeTab === 'editorial' && (
      <>
      <div className="bg-accent/10 border border-accent/30 rounded-lg p-4">
        <p className="text-accent text-sm leading-relaxed">
          Music discovery still flows through editorial niches, not just streaming algorithms. Build your taste graph from trusted voices.
        </p>
      </div>

      <div className="relative">
        <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-500" />
        <input
          type="text"
          placeholder="Search sources by name or description..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-white/5 border border-white/10 rounded-lg pl-12 pr-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-accent/50 transition-colors"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            onClick={() => setSelectedCategory(value)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all ${
              selectedCategory === value
                ? 'bg-accent text-white'
                : 'bg-white/5 text-gray-300 border border-white/10 hover:bg-white/10'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      <div>
        {filteredSources.length === 0 ? (
          <div className="bg-white/5 border border-white/10 rounded-lg p-12 text-center">
            <Globe className="w-12 h-12 mx-auto mb-3 text-gray-600" />
            <p className="text-gray-400">No sources found matching your search.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredSources.map((source) => {
              const CategoryIcon = getCategoryIcon(source.category);
              return (
                <div key={source.id} className="bg-white/5 border border-white/10 rounded-lg p-5 hover:bg-white/10 hover:border-accent/30 transition-all group">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <CategoryIcon className="w-5 h-5 text-accent flex-shrink-0" />
                      <span className="text-xs font-semibold text-accent bg-accent/10 px-2.5 py-1 rounded">{source.category}</span>
                    </div>
                  </div>
                  <h3 className="font-semibold text-white mb-2 group-hover:text-accent transition-colors">{source.name}</h3>
                  <p className="text-gray-400 text-sm mb-4 line-clamp-2">{source.description}</p>
                  <a href={source.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-accent hover:text-accent-dark text-sm font-medium transition-colors">
                    Open <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="text-center text-gray-400 text-sm">
        Showing {filteredSources.length} of {EDITORIAL_SOURCES.length} sources
      </div>
      </>
      )}
    </div>
  );
}

export default Discover;

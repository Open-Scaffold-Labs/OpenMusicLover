import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Users, Music, BookOpen, Ticket, Clock, Compass, Headphones, ArrowRight, Star, TrendingUp, Calendar, MapPin, Heart, Share2, Sparkles, BarChart3, Disc3 } from 'lucide-react';
import GuitarIcon from '../components/GuitarIcon';
import CoverImage from '../components/CoverImage';
import { get } from '../utils/api';
import { formatDate, getCategoryColor, getRatingStars } from '../utils/formatters';

function Dashboard({ user, onNavigate }) {
  const [stats, setStats] = useState({
    totalArtists: 0,
    totalAlbums: 0,
    totalStories: 0,
    totalConcerts: 0,
  });
  const [artists, setArtists] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [concerts, setConcerts] = useState([]);
  const [recentStories, setRecentStories] = useState([]);
  const [upcomingConcerts, setUpcomingConcerts] = useState([]);
  const [liveEvents, setLiveEvents] = useState([]);
  const [tonightDigest, setTonightDigest] = useState(null);
  const [collectionStats, setCollectionStats] = useState(null);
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

        const artistData = artistsRes.data || [];
        const albumData = albumsRes.data || [];
        const concertData = concertsRes.data || [];

        setArtists(artistData);
        setAlbums(albumData);
        setConcerts(concertData);

        setStats({
          totalArtists: artistData.length,
          totalAlbums: albumData.length,
          totalStories: storiesRes.data?.length || 0,
          totalConcerts: concertData.length,
        });

        setRecentStories((storiesRes.data || []).slice(0, 4));

        // Find upcoming concerts
        const now = new Date();
        const upcoming = concertData
          .filter(c => {
            const d = c.concertDate || c.concert_date;
            return d && new Date(d) >= now;
          })
          .sort((a, b) => new Date(a.concertDate || a.concert_date) - new Date(b.concertDate || b.concert_date))
          .slice(0, 3);
        setUpcomingConcerts(upcoming);

        // Fetch venue-based events + digests in parallel
        const [eventsResult, tonightResult, statsResult] = await Promise.allSettled([
          get('/events/for-you'),
          get('/digests/whats-on-tonight'),
          get('/digests/collection-stats'),
        ]);

        if (eventsResult.status === 'fulfilled') {
          const eventsPayload = eventsResult.value.data || eventsResult.value;
          const eventsList = Array.isArray(eventsPayload) ? eventsPayload : eventsPayload.events || [];
          setLiveEvents(eventsList);
        }

        if (tonightResult.status === 'fulfilled') {
          setTonightDigest(tonightResult.value);
        }

        if (statsResult.status === 'fulfilled') {
          setCollectionStats(statsResult.value);
        }
      } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  // === COMPUTED ANALYTICS ===
  const analytics = useMemo(() => {
    if (artists.length === 0 && concerts.length === 0) return null;

    // Top genres across collection
    const genreCount = {};
    artists.forEach(a => {
      const genres = Array.isArray(a.genres) ? a.genres : (a.genres ? [a.genres] : []);
      genres.forEach(g => {
        const genre = (typeof g === 'string' ? g : '').trim().toLowerCase();
        if (genre) genreCount[genre] = (genreCount[genre] || 0) + 1;
      });
    });
    const topGenres = Object.entries(genreCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ name, count }));

    // Decade distribution
    const decadeCount = {};
    artists.forEach(a => {
      const year = parseInt(a.discovery_year || a.discoveryYear);
      if (year) {
        const decade = `${Math.floor(year / 10) * 10}s`;
        decadeCount[decade] = (decadeCount[decade] || 0) + 1;
      }
    });
    const decades = Object.entries(decadeCount)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([decade, count]) => ({ decade, count }));

    // Top rated artists
    const topRated = [...artists]
      .filter(a => (a.personal_rating || a.personalRating) >= 4)
      .sort((a, b) => (b.personal_rating || b.personalRating || 0) - (a.personal_rating || a.personalRating || 0))
      .slice(0, 5);

    // Concert cities
    const cityCount = {};
    concerts.forEach(c => {
      const city = (c.city || '').trim();
      if (city) cityCount[city] = (cityCount[city] || 0) + 1;
    });
    const topCities = Object.entries(cityCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([city, count]) => ({ city, count }));

    // Concert venues
    const venueCount = {};
    concerts.forEach(c => {
      const venue = (c.venue || '').trim();
      if (venue) venueCount[venue] = (venueCount[venue] || 0) + 1;
    });
    const topVenues = Object.entries(venueCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([venue, count]) => ({ venue, count }));

    // Discovery timeline: artists per year
    const discoveryByYear = {};
    artists.forEach(a => {
      const year = parseInt(a.discovery_year || a.discoveryYear);
      if (year) discoveryByYear[year] = (discoveryByYear[year] || 0) + 1;
    });
    const years = Object.keys(discoveryByYear).sort();
    const firstYear = years[0];
    const peakYear = years.reduce((max, y) => discoveryByYear[y] > (discoveryByYear[max] || 0) ? y : max, years[0]);

    // Concerts per year
    const concertsByYear = {};
    concerts.forEach(c => {
      const d = c.concert_date || c.concertDate;
      if (d) {
        const year = new Date(d).getFullYear();
        if (!isNaN(year)) concertsByYear[year] = (concertsByYear[year] || 0) + 1;
      }
    });
    const peakConcertYear = Object.entries(concertsByYear)
      .sort((a, b) => b[1] - a[1])[0];

    // Average rating
    const rated = artists.filter(a => (a.personal_rating || a.personalRating) > 0);
    const avgRating = rated.length > 0
      ? (rated.reduce((sum, a) => sum + (a.personal_rating || a.personalRating || 0), 0) / rated.length).toFixed(1)
      : null;

    // Music journey span
    const allYears = artists.map(a => parseInt(a.discovery_year || a.discoveryYear)).filter(y => y > 0);
    const journeySpan = allYears.length >= 2 && allYears.length > 0 ? Math.max(...allYears) - Math.min(...allYears) : 0;

    return {
      topGenres,
      decades,
      topRated,
      topCities,
      topVenues,
      firstYear,
      peakYear,
      peakDiscoveryCount: discoveryByYear[peakYear] || 0,
      peakConcertYear: peakConcertYear ? { year: peakConcertYear[0], count: peakConcertYear[1] } : null,
      avgRating,
      journeySpan,
      totalYearsActive: allYears.length >= 2 ? journeySpan : 0,
    };
  }, [artists, concerts, albums]);

  const SectionHeader = ({ title, actionLabel, onAction, icon: Icon }) => (
    <div className="flex items-center justify-between mb-3">
      <h2 className="text-lg font-bold text-white flex items-center gap-2">
        {Icon && <Icon className="w-5 h-5 text-accent" />}
        {title}
      </h2>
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

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-accent"></div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Welcome */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white mb-1">
            Welcome back, {user?.name || user?.username}
          </h1>
          <p className="text-gray-400">Your music life at a glance</p>
        </div>
        <div className="hidden md:flex items-center gap-2 bg-white/5 border border-white/10 rounded-lg px-4 py-2">
          <span className="text-xs text-gray-400 italic font-display">Rizzona</span>
        </div>
      </div>

      {/* === MUSIC JOURNEY HERO === */}
      {analytics && analytics.topGenres.length > 0 && (
        <div className="bg-gradient-to-br from-accent/10 via-purple-500/5 to-rose-500/5 border border-accent/20 rounded-2xl p-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-48 h-48 bg-accent/5 rounded-full -translate-y-16 translate-x-16" />
          <div className="absolute bottom-0 left-0 w-32 h-32 bg-purple-500/5 rounded-full translate-y-12 -translate-x-8" />
          <div className="relative">
            <div className="flex items-center gap-2 mb-4">
              <Sparkles className="w-5 h-5 text-accent" />
              <h2 className="text-lg font-bold text-white">Your Music Journey</h2>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
              <div className="text-center">
                <p className="text-3xl font-bold text-white">{stats.totalArtists}</p>
                <p className="text-xs text-gray-400 mt-0.5">Artists</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-white">{stats.totalConcerts}</p>
                <p className="text-xs text-gray-400 mt-0.5">Concerts</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-white">{stats.totalStories}</p>
                <p className="text-xs text-gray-400 mt-0.5">Stories</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-white">{analytics.totalYearsActive || '—'}</p>
                <p className="text-xs text-gray-400 mt-0.5">Year Journey</p>
              </div>
            </div>

            {/* Journey highlights */}
            <div className="flex flex-wrap gap-3">
              {analytics.firstYear && (
                <span className="bg-white/10 border border-white/10 rounded-full px-3 py-1 text-xs text-gray-300">
                  Discovering since {analytics.firstYear}
                </span>
              )}
              {analytics.peakYear && (
                <span className="bg-accent/10 border border-accent/20 rounded-full px-3 py-1 text-xs text-accent">
                  Peak discovery: {analytics.peakYear} ({analytics.peakDiscoveryCount} artists)
                </span>
              )}
              {analytics.peakConcertYear && (
                <span className="bg-rose-500/10 border border-rose-500/20 rounded-full px-3 py-1 text-xs text-rose-300">
                  Best concert year: {analytics.peakConcertYear.year} ({analytics.peakConcertYear.count} shows)
                </span>
              )}
              {analytics.avgRating && (
                <span className="bg-amber-500/10 border border-amber-500/20 rounded-full px-3 py-1 text-xs text-amber-300">
                  Avg rating: {analytics.avgRating} ★
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* === MAIN GRID === */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2/3) */}
        <div className="lg:col-span-2 space-y-6">

          {/* Top Genres + Decades */}
          {analytics && (analytics.topGenres.length > 0 || analytics.decades.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Top Genres */}
              {analytics.topGenres.length > 0 && (
                <div className="bg-white/5 border border-white/10 rounded-xl p-5">
                  <SectionHeader title="Your Sound" icon={BarChart3} />
                  <div className="space-y-2.5">
                    {analytics.topGenres.map((g, i) => {
                      const maxCount = analytics.topGenres[0].count;
                      const pct = Math.round((g.count / maxCount) * 100);
                      return (
                        <div key={g.name}>
                          <div className="flex justify-between text-sm mb-1">
                            <span className="text-white capitalize">{g.name}</span>
                            <span className="text-gray-500">{g.count} artists</span>
                          </div>
                          <div className="w-full bg-white/5 rounded-full h-2">
                            <div
                              className={`h-2 rounded-full transition-all ${i === 0 ? 'bg-accent' : i === 1 ? 'bg-purple-500' : 'bg-white/30'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Decades */}
              {analytics.decades.length > 0 && (
                <div className="bg-white/5 border border-white/10 rounded-xl p-5">
                  <SectionHeader title="Discovery Timeline" icon={Clock} />
                  <div className="space-y-2.5">
                    {analytics.decades.map((d) => {
                      const maxCount = Math.max(...analytics.decades.map(x => x.count));
                      const pct = Math.round((d.count / maxCount) * 100);
                      return (
                        <div key={d.decade}>
                          <div className="flex justify-between text-sm mb-1">
                            <span className="text-white">{d.decade}</span>
                            <span className="text-gray-500">{d.count} artists</span>
                          </div>
                          <div className="w-full bg-white/5 rounded-full h-2">
                            <div className="h-2 rounded-full bg-rose-500/70 transition-all" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <button onClick={() => onNavigate('eras')} className="text-accent text-xs hover:underline mt-3 flex items-center gap-1">
                    View full timeline <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Top Rated Artists */}
          {analytics?.topRated?.length > 0 && (
            <div className="bg-white/5 border border-white/10 rounded-xl p-5">
              <SectionHeader title="Highest Rated" actionLabel="Collection" onAction={() => onNavigate('collection')} icon={Star} />
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                {analytics.topRated.map(artist => (
                  <button
                    key={artist.id}
                    onClick={() => onNavigate('artistDetail', artist.id)}
                    className="text-center p-3 bg-white/5 rounded-lg hover:bg-white/10 transition-colors"
                  >
                    <div className="w-12 h-12 bg-accent/20 rounded-full flex items-center justify-center mx-auto mb-2">
                      <Music className="w-6 h-6 text-accent" />
                    </div>
                    <p className="text-white text-sm font-medium truncate">{artist.name}</p>
                    <p className="text-amber-400 text-xs mt-0.5">{getRatingStars(artist.personal_rating || artist.personalRating)}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Recent Stories */}
          <div>
            <SectionHeader title="Recent Stories" actionLabel="View All" onAction={() => onNavigate('stories')} icon={BookOpen} />
            {recentStories.length === 0 ? (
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
              <button onClick={() => onNavigate('collection')} className="bg-accent/10 border border-accent/30 hover:bg-accent/20 text-accent font-medium py-3 px-4 rounded-lg transition-colors flex flex-col items-center gap-2 text-sm">
                <Plus className="w-5 h-5" /> Add Artist
              </button>
              <button onClick={() => onNavigate('stories')} className="bg-purple-500/10 border border-purple-400/30 hover:bg-purple-500/20 text-purple-300 font-medium py-3 px-4 rounded-lg transition-colors flex flex-col items-center gap-2 text-sm">
                <BookOpen className="w-5 h-5" /> Write Story
              </button>
              <button onClick={() => onNavigate('concerts')} className="bg-rose-500/10 border border-rose-400/30 hover:bg-rose-500/20 text-rose-300 font-medium py-3 px-4 rounded-lg transition-colors flex flex-col items-center gap-2 text-sm">
                <Ticket className="w-5 h-5" /> Log Concert
              </button>
              <button onClick={() => onNavigate('tickets')} className="bg-green-500/10 border border-green-400/30 hover:bg-green-500/20 text-green-300 font-medium py-3 px-4 rounded-lg transition-colors flex flex-col items-center gap-2 text-sm">
                <Ticket className="w-5 h-5" /> Find Shows
              </button>
            </div>
          </div>
        </div>

        {/* Right Sidebar (1/3) */}
        <div className="space-y-6">
          {/* Concert Stats */}
          {analytics?.topVenues?.length > 0 && (
            <div className="bg-white/5 border border-white/10 rounded-xl p-5">
              <SectionHeader title="Your Venues" icon={MapPin} />
              <div className="space-y-2">
                {analytics.topVenues.map(v => (
                  <div key={v.venue} className="flex items-center justify-between">
                    <span className="text-sm text-white truncate flex-1 mr-2">{v.venue}</span>
                    <span className="text-xs text-gray-500 flex-shrink-0">{v.count}×</span>
                  </div>
                ))}
              </div>
              {analytics?.topCities?.length > 0 && (
                <div className="mt-3 pt-3 border-t border-white/10">
                  <p className="text-xs text-gray-500 mb-2">Top cities</p>
                  <div className="flex flex-wrap gap-2">
                    {analytics.topCities.map(c => (
                      <span key={c.city} className="bg-white/10 rounded-full px-2.5 py-0.5 text-xs text-gray-300">
                        {c.city} ({c.count})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Upcoming Shows */}
          <div>
            <SectionHeader title="Upcoming Shows" actionLabel="Find Tickets" onAction={() => onNavigate('tickets')} icon={Calendar} />
            {upcomingConcerts.length === 0 && liveEvents.length === 0 ? (
              <div className="bg-white/5 border border-white/10 rounded-lg p-4 text-center text-gray-400 text-sm">
                <Ticket className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p>No upcoming shows</p>
                <button onClick={() => onNavigate('tickets')} className="text-accent text-xs mt-2 hover:underline">
                  Find shows for your artists
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {upcomingConcerts.map((concert) => (
                  <div key={concert.id} className="bg-white/5 border border-white/10 rounded-lg p-3 hover:bg-white/10 transition-colors">
                    <p className="text-white text-sm font-medium">{concert.venue}</p>
                    <p className="text-gray-400 text-xs">{concert.city}{concert.state ? `, ${concert.state}` : ''}</p>
                    <p className="text-accent text-xs mt-1">{formatDate(concert.concertDate || concert.concert_date)}</p>
                  </div>
                ))}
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

          {/* Explore Links */}
          <div>
            <SectionHeader title="Explore" />
            <div className="space-y-2">
              <button onClick={() => onNavigate('eras')} className="w-full flex items-center gap-3 p-3 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 transition-colors text-left">
                <Clock className="w-5 h-5 text-amber-400" />
                <div>
                  <p className="text-white text-sm font-medium">Your Timeline</p>
                  <p className="text-gray-400 text-xs">Eras of your music life</p>
                </div>
              </button>
              <button onClick={() => onNavigate('genre-timeline')} className="w-full flex items-center gap-3 p-3 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 transition-colors text-left">
                <TrendingUp className="w-5 h-5 text-emerald-400" />
                <div>
                  <p className="text-white text-sm font-medium">Genre Evolution</p>
                  <p className="text-gray-400 text-xs">How your taste changed</p>
                </div>
              </button>
              <button onClick={() => onNavigate('discover')} className="w-full flex items-center gap-3 p-3 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 transition-colors text-left">
                <Compass className="w-5 h-5 text-blue-400" />
                <div>
                  <p className="text-white text-sm font-medium">Discover</p>
                  <p className="text-gray-400 text-xs">Music blogs & sources</p>
                </div>
              </button>
              <button onClick={() => onNavigate('gear')} className="w-full flex items-center gap-3 p-3 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 transition-colors text-left">
                <Headphones className="w-5 h-5 text-purple-400" />
                <div>
                  <p className="text-white text-sm font-medium">Gear & Rituals</p>
                  <p className="text-gray-400 text-xs">Your listening setup</p>
                </div>
              </button>
            </div>
          </div>

          {/* What's On Tonight Digest */}
          {tonightDigest && tonightDigest.total > 0 && (
            <div>
              <SectionHeader title="What's On Tonight" actionLabel="See All Events" onAction={() => onNavigate('events')} icon={Music} />
              <div className="space-y-2">
                {(tonightDigest.your_artists || []).slice(0, 3).map((evt) => (
                  <button
                    key={evt.id}
                    onClick={() => onNavigate('events')}
                    className="w-full bg-accent/5 border border-accent/20 rounded-lg p-3 hover:bg-accent/10 transition-colors text-left"
                  >
                    <div className="flex items-center gap-2">
                      <Star className="w-4 h-4 text-accent flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-white text-sm font-medium truncate">{evt.artist_name}</p>
                        <p className="text-gray-400 text-xs truncate">{evt.venue_name}{evt.venue_city ? `, ${evt.venue_city}` : ''}</p>
                      </div>
                      {evt.min_price > 0 && <span className="text-accent text-xs font-medium">${Math.round(evt.min_price)}</span>}
                    </div>
                  </button>
                ))}
                {(tonightDigest.nearby || []).slice(0, 2).map((evt) => (
                  <button
                    key={evt.id}
                    onClick={() => onNavigate('events')}
                    className="w-full bg-white/5 border border-white/10 rounded-lg p-3 hover:bg-white/10 transition-colors text-left"
                  >
                    <div className="min-w-0">
                      <p className="text-white text-sm font-medium truncate">{evt.artist_name}</p>
                      <p className="text-gray-400 text-xs truncate">{evt.venue_name}{evt.venue_city ? `, ${evt.venue_city}` : ''}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Collection Stats Digest */}
          {collectionStats && collectionStats.collection.total_artists > 0 && (
            <div className="bg-gradient-to-r from-purple-500/5 to-accent/5 border border-purple-500/10 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <Disc3 className="w-4 h-4 text-purple-400" />
                <h3 className="text-sm font-bold text-white">Monthly Snapshot</h3>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <p className="text-xl font-bold text-white">{collectionStats.concerts.this_month}</p>
                  <p className="text-xs text-gray-400">Shows this month</p>
                </div>
                <div>
                  <p className="text-xl font-bold text-white">{collectionStats.orders.this_month}</p>
                  <p className="text-xs text-gray-400">Tickets bought</p>
                </div>
                <div>
                  <p className="text-xl font-bold text-accent">${Math.round(collectionStats.orders.total_spent)}</p>
                  <p className="text-xs text-gray-400">Total spent</p>
                </div>
              </div>
              {collectionStats.recent_additions.length > 0 && (
                <div className="mt-3 pt-3 border-t border-white/10">
                  <p className="text-xs text-gray-400 mb-1">Recently added</p>
                  <div className="flex flex-wrap gap-1">
                    {collectionStats.recent_additions.map((a, i) => (
                      <span key={i} className="bg-white/10 rounded-full px-2 py-0.5 text-xs text-gray-300">
                        {a.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;

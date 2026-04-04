import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Clock, Music, BookOpen, Ticket, Plus, ChevronDown, ChevronRight, Calendar, Disc3, MapPin, Star, Sparkles, X, TrendingUp, ArrowLeft } from 'lucide-react';
import { get } from '../utils/api';
import CoverImage from '../components/CoverImage';

// Decade color palettes — each decade gets its own vibe
const DECADE_THEMES = {
  1960: { gradient: 'from-orange-600/40 to-yellow-700/40', accent: '#F59E0B', label: '60s', tagline: 'The Revolution', bg: 'from-orange-950/60 to-yellow-950/40' },
  1970: { gradient: 'from-amber-700/40 to-orange-800/40', accent: '#D97706', label: '70s', tagline: 'Golden Age', bg: 'from-amber-950/60 to-orange-950/40' },
  1980: { gradient: 'from-pink-600/40 to-purple-700/40', accent: '#EC4899', label: '80s', tagline: 'Neon Dreams', bg: 'from-pink-950/60 to-purple-950/40' },
  1990: { gradient: 'from-teal-600/40 to-cyan-700/40', accent: '#14B8A6', label: '90s', tagline: 'Alternative Nation', bg: 'from-teal-950/60 to-cyan-950/40' },
  2000: { gradient: 'from-blue-600/40 to-indigo-700/40', accent: '#3B82F6', label: '00s', tagline: 'Digital Dawn', bg: 'from-blue-950/60 to-indigo-950/40' },
  2010: { gradient: 'from-violet-600/40 to-purple-700/40', accent: '#8B5CF6', label: '10s', tagline: 'Streaming Era', bg: 'from-violet-950/60 to-purple-950/40' },
  2020: { gradient: 'from-emerald-600/40 to-green-700/40', accent: '#10B981', label: '20s', tagline: 'New Horizons', bg: 'from-emerald-950/60 to-green-950/40' },
};

const getDecadeTheme = (year) => {
  const decade = Math.floor(year / 10) * 10;
  return DECADE_THEMES[decade] || DECADE_THEMES[2020];
};

function Eras() {
  const [artists, setArtists] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [stories, setStories] = useState([]);
  const [concerts, setConcerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedEra, setSelectedEra] = useState(null);
  const [selectedDecade, setSelectedDecade] = useState(null);
  const [showNewEra, setShowNewEra] = useState(false);
  const [customEras, setCustomEras] = useState([]);
  const [newEraForm, setNewEraForm] = useState({ name: '', startYear: '', endYear: '' });

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    try {
      const [artistsRes, albumsRes, storiesRes, concertsRes] = await Promise.all([
        get('/artists'), get('/albums'), get('/stories'), get('/concerts'),
      ]);
      setArtists(artistsRes.data || []);
      setAlbums(albumsRes.data || []);
      setStories(storiesRes.data || []);
      setConcerts(concertsRes.data || []);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getYear = (dateString) => dateString ? new Date(dateString).getFullYear() : null;

  const eras = useMemo(() => {
    const eraMap = new Map();
    const ensure = (year) => {
      if (year && !eraMap.has(year)) eraMap.set(year, { artists: [], albums: [], stories: [], concerts: [] });
      return year ? eraMap.get(year) : null;
    };

    artists.forEach(a => {
      const y = a.discoveryYear || a.discovery_year || getYear(a.createdAt || a.created_at);
      const e = ensure(y); if (e) e.artists.push(a);
    });
    albums.forEach(a => {
      const y = a.year || a.releaseYear || a.release_year || getYear(a.discoveryDate || a.discovery_date);
      const e = ensure(y); if (e) e.albums.push(a);
    });
    stories.forEach(s => {
      const y = getYear(s.createdAt || s.created_at);
      const e = ensure(y); if (e) e.stories.push(s);
    });
    concerts.forEach(c => {
      const y = getYear(c.concertDate || c.concert_date);
      const e = ensure(y); if (e) e.concerts.push(c);
    });

    return Array.from(eraMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([year, data]) => ({ year, ...data, total: data.artists.length + data.albums.length + data.stories.length + data.concerts.length }));
  }, [artists, albums, stories, concerts]);

  const decades = useMemo(() => {
    const dMap = new Map();
    eras.forEach(era => {
      const dec = Math.floor(era.year / 10) * 10;
      if (!dMap.has(dec)) dMap.set(dec, { years: [], totalItems: 0, artists: 0, albums: 0, concerts: 0, stories: 0 });
      const d = dMap.get(dec);
      d.years.push(era);
      d.totalItems += era.total;
      d.artists += era.artists.length;
      d.albums += era.albums.length;
      d.concerts += era.concerts.length;
      d.stories += era.stories.length;
    });
    return Array.from(dMap.entries()).sort((a, b) => a[0] - b[0]);
  }, [eras]);

  const maxTotal = useMemo(() => Math.max(...eras.map(e => e.total), 1), [eras]);
  const peakYear = useMemo(() => eras.reduce((peak, e) => e.total > (peak?.total || 0) ? e : peak, null), [eras]);

  // Auto-select first decade
  useEffect(() => {
    if (decades.length > 0 && !selectedDecade) {
      setSelectedDecade(decades[0][0]);
    }
  }, [decades]);

  const addCustomEra = () => {
    if (newEraForm.name && newEraForm.startYear && newEraForm.endYear) {
      setCustomEras([...customEras, { name: newEraForm.name, startYear: parseInt(newEraForm.startYear), endYear: parseInt(newEraForm.endYear) }]);
      setNewEraForm({ name: '', startYear: '', endYear: '' });
      setShowNewEra(false);
    }
  };

  const activeDecadeData = decades.find(([d]) => d === selectedDecade);
  const activeTheme = selectedDecade ? getDecadeTheme(selectedDecade) : getDecadeTheme(2020);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[80vh]">
        <div className="text-center">
          <Disc3 className="w-12 h-12 text-accent mx-auto mb-3 animate-spin" />
          <p className="text-gray-400">Loading your music timeline...</p>
        </div>
      </div>
    );
  }

  if (eras.length === 0) {
    return (
      <div className="flex items-center justify-center h-full min-h-[80vh]">
        <div className="text-center">
          <Clock className="w-16 h-16 mx-auto mb-4 text-gray-600" />
          <h2 className="text-2xl font-bold text-white mb-2">No Eras Yet</h2>
          <p className="text-gray-400 max-w-md">Start adding artists, albums, concerts, and stories to see your music journey unfold across time.</p>
        </div>
      </div>
    );
  }

  const firstYear = eras[0].year;
  const lastYear = eras[eras.length - 1].year;
  const totalItems = eras.reduce((s, e) => s + e.total, 0);

  // ─── Render selected era detail overlay ───
  if (selectedEra) {
    const theme = getDecadeTheme(selectedEra.year);
    const isPeak = peakYear && selectedEra.year === peakYear.year;
    return (
      <div className={`h-full min-h-[80vh] bg-gradient-to-br ${theme.bg} overflow-y-auto`}>
        <div className="max-w-6xl mx-auto p-6 space-y-6">
          {/* Back bar */}
          <button
            onClick={() => setSelectedEra(null)}
            className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="text-sm">Back to Eras</span>
          </button>

          {/* Year hero */}
          <div className="flex items-end gap-6 pb-4 border-b border-white/10">
            <span className="text-8xl font-black text-white leading-none">{selectedEra.year}</span>
            <div className="pb-2">
              {isPeak && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-warm/20 text-warm text-xs font-bold rounded-full mb-2">
                  <TrendingUp className="w-3 h-3" /> Your Peak Year
                </span>
              )}
              <p className="text-lg text-gray-400">{theme.tagline}</p>
              <p className="text-sm text-gray-500">{selectedEra.total} items across your collection</p>
            </div>
          </div>

          {/* Stats row */}
          <div className="grid grid-cols-4 gap-4">
            {[
              { n: selectedEra.artists.length, label: 'Artists', icon: Music, color: 'text-accent', bg: 'bg-accent/10' },
              { n: selectedEra.albums.length, label: 'Albums', icon: Disc3, color: 'text-blue-400', bg: 'bg-blue-500/10' },
              { n: selectedEra.concerts.length, label: 'Shows', icon: Ticket, color: 'text-rose-400', bg: 'bg-rose-500/10' },
              { n: selectedEra.stories.length, label: 'Stories', icon: BookOpen, color: 'text-purple-400', bg: 'bg-purple-500/10' },
            ].map(({ n, label, icon: Icon, color, bg }) => (
              <div key={label} className={`${bg} border border-white/5 rounded-xl p-4 text-center`}>
                <Icon className={`w-5 h-5 ${color} mx-auto mb-2`} />
                <div className="text-3xl font-bold text-white">{n}</div>
                <div className="text-xs text-gray-400 mt-1">{label}</div>
              </div>
            ))}
          </div>

          {/* Multi-column content grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Albums — full width if large */}
            {selectedEra.albums.length > 0 && (
              <div className={`${selectedEra.albums.length > 4 ? 'lg:col-span-2' : ''}`}>
                <h4 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                  <Disc3 className="w-4 h-4 text-blue-400" /> Albums
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {selectedEra.albums.map((album) => (
                    <div key={album.id} className="bg-white/5 border border-white/5 rounded-xl overflow-hidden hover:bg-white/10 hover:border-white/15 transition-all group">
                      <CoverImage
                        src={album.coverUrl || album.cover_url}
                        alt={album.title}
                        variant="album"
                        fallbackLabel={album.title}
                        iconSize="md"
                        className="w-full aspect-square"
                      />
                      <div className="p-3">
                        <div className="text-sm text-white font-medium truncate">{album.title}</div>
                        <div className="text-xs text-gray-400 truncate">{album.artistName || album.artist_name || 'Unknown'}</div>
                        {album.rating && (
                          <div className="flex items-center gap-0.5 mt-1">
                            <Star className="w-3 h-3 text-warm fill-warm" />
                            <span className="text-xs text-warm">{album.rating}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Artists */}
            {selectedEra.artists.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                  <Music className="w-4 h-4 text-accent" /> Artists Discovered
                </h4>
                <div className="space-y-2">
                  {selectedEra.artists.map((artist) => (
                    <div key={artist.id} className="flex items-center gap-3 bg-white/5 border border-white/5 rounded-xl px-4 py-3 hover:bg-white/10 transition-colors">
                      <CoverImage
                        src={artist.imageUrl || artist.image_url}
                        alt={artist.name}
                        variant="artist"
                        iconSize="sm"
                        showLabel={false}
                        className="w-10 h-10 rounded-full flex-shrink-0"
                      />
                      <span className="text-white font-medium">{artist.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Concerts */}
            {selectedEra.concerts.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-rose-400" /> Shows Attended
                </h4>
                <div className="space-y-2">
                  {selectedEra.concerts.map((concert) => (
                    <div key={concert.id} className="flex items-center gap-3 bg-white/5 border border-white/5 rounded-xl px-4 py-3 hover:bg-white/10 transition-colors">
                      <div className="w-10 h-10 bg-rose-500/10 rounded-lg flex items-center justify-center flex-shrink-0">
                        <Ticket className="w-5 h-5 text-rose-400" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="text-sm text-white font-medium">{concert.artistName || concert.artist_name || 'Unknown'}</span>
                        {(concert.venue || concert.venue_name) && (
                          <p className="text-xs text-gray-400 flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {concert.venue || concert.venue_name}
                          </p>
                        )}
                      </div>
                      {concert.rating && (
                        <div className="flex items-center gap-0.5">
                          <Star className="w-3 h-3 text-warm fill-warm" />
                          <span className="text-xs text-warm">{concert.rating}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Stories */}
            {selectedEra.stories.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-purple-400" /> Stories
                </h4>
                <div className="space-y-2">
                  {selectedEra.stories.map((story) => (
                    <div key={story.id} className="flex items-center gap-3 bg-white/5 border border-white/5 rounded-xl px-4 py-3 hover:bg-white/10 transition-colors">
                      <div className="w-10 h-10 bg-purple-500/10 rounded-lg flex items-center justify-center flex-shrink-0">
                        <BookOpen className="w-5 h-5 text-purple-400" />
                      </div>
                      <span className="text-sm text-white truncate">{story.title || 'Untitled Story'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Bottom back */}
          <button
            onClick={() => setSelectedEra(null)}
            className="w-full py-2.5 rounded-lg font-medium text-gray-300 text-sm bg-white/10 hover:bg-white/20 transition-all flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Eras
          </button>
        </div>
      </div>
    );
  }

  // ─── Main multi-column layout ───
  return (
    <div className="flex h-full min-h-[80vh]">
      {/* ─── Left sidebar: Decade navigation ─── */}
      <div className="w-20 lg:w-24 flex-shrink-0 border-r border-white/10 bg-black/20 flex flex-col">
        {/* Title */}
        <div className="px-2 pt-5 pb-3 text-center">
          <Clock className="w-5 h-5 text-accent mx-auto mb-1" />
          <p className="text-[10px] text-gray-500 uppercase tracking-widest">Eras</p>
        </div>

        {/* Decade buttons */}
        <div className="flex-1 overflow-y-auto space-y-1 px-2">
          {decades.map(([decade, data]) => {
            const theme = getDecadeTheme(decade);
            const isActive = selectedDecade === decade;
            return (
              <button
                key={decade}
                onClick={() => setSelectedDecade(decade)}
                className={`w-full rounded-xl py-3 px-1 text-center transition-all ${
                  isActive
                    ? 'bg-white/10 border border-white/20 scale-105'
                    : 'hover:bg-white/5 border border-transparent'
                }`}
              >
                <span className="text-xl lg:text-2xl font-black block" style={{ color: isActive ? theme.accent : `${theme.accent}80` }}>
                  {theme.label}
                </span>
                <span className={`text-[10px] ${isActive ? 'text-gray-300' : 'text-gray-600'}`}>
                  {data.totalItems}
                </span>
              </button>
            );
          })}
        </div>

        {/* Add era */}
        <div className="p-2 border-t border-white/10">
          <button
            onClick={() => setShowNewEra(true)}
            className="w-full py-2 text-gray-500 hover:text-accent hover:bg-white/5 rounded-lg transition-colors"
            title="Add era label"
          >
            <Plus className="w-4 h-4 mx-auto" />
          </button>
        </div>
      </div>

      {/* ─── Main content area ─── */}
      <div className="flex-1 overflow-y-auto">
        {activeDecadeData ? (() => {
          const [decade, data] = activeDecadeData;
          const theme = getDecadeTheme(decade);
          const allAlbums = data.years.flatMap(y => y.albums);
          const allArtists = data.years.flatMap(y => y.artists);
          const allConcerts = data.years.flatMap(y => y.concerts);
          const allStories = data.years.flatMap(y => y.stories);

          return (
            <div className={`min-h-full bg-gradient-to-br ${theme.bg}`}>
              {/* Decade hero banner */}
              <div className="px-6 lg:px-10 pt-6 pb-5 border-b border-white/10">
                <div className="flex items-end justify-between">
                  <div>
                    <div className="flex items-baseline gap-4">
                      <span className="text-6xl lg:text-7xl font-black text-white">{theme.label}</span>
                      <span className="text-xl text-gray-400 font-medium">{theme.tagline}</span>
                    </div>
                    <div className="flex gap-6 mt-3 text-sm">
                      <span className="text-gray-400">{data.years.length} active years</span>
                      {data.artists > 0 && <span className="text-accent font-medium">{data.artists} artists</span>}
                      {data.albums > 0 && <span className="text-blue-400 font-medium">{data.albums} albums</span>}
                      {data.concerts > 0 && <span className="text-rose-400 font-medium">{data.concerts} shows</span>}
                      {data.stories > 0 && <span className="text-purple-400 font-medium">{data.stories} stories</span>}
                    </div>
                  </div>

                  {/* Sparkline for this decade */}
                  <div className="flex items-end gap-1 h-12">
                    {data.years.map(era => {
                      const h = Math.max(4, (era.total / maxTotal) * 48);
                      const isPeak = peakYear && era.year === peakYear.year;
                      return (
                        <div
                          key={era.year}
                          className="flex flex-col items-center gap-0.5 cursor-pointer group"
                          onClick={() => setSelectedEra(era)}
                        >
                          {isPeak && <Sparkles className="w-2.5 h-2.5 text-warm" />}
                          <div
                            className="w-5 rounded-t transition-all group-hover:opacity-100 opacity-60"
                            style={{ height: `${h}px`, backgroundColor: theme.accent }}
                          />
                          <span className="text-[9px] text-gray-500 group-hover:text-white transition-colors">{String(era.year).slice(-2)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Custom era labels for this decade */}
                {customEras.filter(ce => ce.startYear >= decade && ce.startYear < decade + 10).length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {customEras.filter(ce => ce.startYear >= decade && ce.startYear < decade + 10).map((ce, i) => (
                      <div key={i} className="bg-warm/10 border border-warm/30 rounded-full px-3 py-1 text-xs">
                        <span className="text-warm font-semibold">{ce.name}</span>
                        <span className="text-gray-400 ml-1.5">{ce.startYear}–{ce.endYear}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Multi-column content */}
              <div className="px-6 lg:px-10 py-6 space-y-8">
                {/* Album art gallery — full-width grid */}
                {allAlbums.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                      <Disc3 className="w-4 h-4 text-blue-400" /> Albums
                    </h3>
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-3">
                      {allAlbums.map((album, i) => (
                        <div key={`${album.id}-${i}`} className="group cursor-pointer" onClick={() => {
                          const era = data.years.find(y => y.albums.some(a => a.id === album.id));
                          if (era) setSelectedEra(era);
                        }}>
                          <CoverImage
                            src={album.coverUrl || album.cover_url}
                            alt={album.title}
                            variant="album"
                            fallbackLabel={album.title}
                            iconSize="sm"
                            className="w-full aspect-square rounded-lg group-hover:ring-2 ring-white/30 transition-all"
                          />
                          <div className="mt-1.5 px-0.5">
                            <p className="text-xs text-white font-medium truncate">{album.title}</p>
                            <p className="text-[10px] text-gray-500 truncate">{album.artistName || album.artist_name || ''}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Two-column: Artists + Shows */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* Artists */}
                  {allArtists.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                        <Music className="w-4 h-4 text-accent" /> Artists Discovered
                      </h3>
                      <div className="grid grid-cols-2 gap-2">
                        {allArtists.map((artist, i) => (
                          <div
                            key={`${artist.id}-${i}`}
                            className="flex items-center gap-3 bg-white/5 border border-white/5 rounded-xl px-3 py-2.5 hover:bg-white/10 transition-colors cursor-pointer"
                            onClick={() => {
                              const era = data.years.find(y => y.artists.some(a => a.id === artist.id));
                              if (era) setSelectedEra(era);
                            }}
                          >
                            <CoverImage
                              src={artist.imageUrl || artist.image_url}
                              alt={artist.name}
                              variant="artist"
                              iconSize="sm"
                              showLabel={false}
                              className="w-9 h-9 rounded-full flex-shrink-0"
                            />
                            <div className="min-w-0">
                              <span className="text-sm text-white font-medium truncate block">{artist.name}</span>
                              <span className="text-[10px] text-gray-500">
                                {artist.discoveryYear || artist.discovery_year || ''}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Concerts */}
                  {allConcerts.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                        <Ticket className="w-4 h-4 text-rose-400" /> Shows
                      </h3>
                      <div className="space-y-2">
                        {allConcerts.map((concert, i) => (
                          <div
                            key={`${concert.id}-${i}`}
                            className="flex items-center gap-3 bg-white/5 border border-white/5 rounded-xl px-4 py-3 hover:bg-white/10 transition-colors cursor-pointer"
                            onClick={() => {
                              const era = data.years.find(y => y.concerts.some(c => c.id === concert.id));
                              if (era) setSelectedEra(era);
                            }}
                          >
                            <div className="w-10 h-10 bg-rose-500/10 rounded-lg flex items-center justify-center flex-shrink-0">
                              <Ticket className="w-5 h-5 text-rose-400" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <span className="text-sm text-white font-medium">{concert.artistName || concert.artist_name || 'Unknown'}</span>
                              {(concert.venue || concert.venue_name) && (
                                <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                                  <MapPin className="w-3 h-3" /> {concert.venue || concert.venue_name}
                                </p>
                              )}
                            </div>
                            {concert.rating && (
                              <div className="flex items-center gap-0.5">
                                <Star className="w-3 h-3 text-warm fill-warm" />
                                <span className="text-xs text-warm">{concert.rating}</span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Stories */}
                {allStories.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-purple-400" /> Stories
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                      {allStories.map((story, i) => (
                        <div key={`${story.id}-${i}`} className="flex items-center gap-3 bg-white/5 border border-white/5 rounded-xl px-4 py-3 hover:bg-white/10 transition-colors">
                          <BookOpen className="w-4 h-4 text-purple-400 flex-shrink-0" />
                          <span className="text-sm text-white truncate">{story.title || 'Untitled Story'}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Year-by-year breakdown */}
                <div>
                  <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-gray-400" /> Year by Year
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                    {data.years.map(era => {
                      const isPeak = peakYear && era.year === peakYear.year;
                      return (
                        <button
                          key={era.year}
                          onClick={() => setSelectedEra(era)}
                          className="relative bg-white/5 border border-white/10 rounded-xl p-4 hover:bg-white/10 hover:border-white/20 transition-all text-left group"
                        >
                          {isPeak && (
                            <Sparkles className="absolute -top-1.5 -right-1.5 w-4 h-4 text-warm" />
                          )}
                          <div className="text-2xl font-black text-white group-hover:scale-105 transition-transform">{era.year}</div>
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-2 text-xs">
                            {era.artists.length > 0 && <span className="text-accent">{era.artists.length} artist{era.artists.length !== 1 ? 's' : ''}</span>}
                            {era.albums.length > 0 && <span className="text-blue-400">{era.albums.length} album{era.albums.length !== 1 ? 's' : ''}</span>}
                            {era.concerts.length > 0 && <span className="text-rose-400">{era.concerts.length} show{era.concerts.length !== 1 ? 's' : ''}</span>}
                            {era.stories.length > 0 && <span className="text-purple-400">{era.stories.length}</span>}
                          </div>
                          {/* Mini bar */}
                          <div className="mt-3 h-1 rounded-full bg-white/10 overflow-hidden">
                            <div className="h-full rounded-full transition-all" style={{ width: `${(era.total / maxTotal) * 100}%`, backgroundColor: theme.accent }} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          );
        })() : (
          <div className="flex items-center justify-center h-full text-gray-500">
            <p>Select a decade to explore</p>
          </div>
        )}
      </div>

      {/* Add era modal */}
      {showNewEra && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50" onClick={() => setShowNewEra(false)}>
          <div className="bg-primary border border-white/10 rounded-2xl p-6 w-full max-w-md" onClick={e => e.stopPropagation()}>
            <h2 className="text-2xl font-bold text-white mb-4">Add Era Label</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Era Name</label>
                <input
                  type="text" value={newEraForm.name}
                  onChange={e => setNewEraForm({ ...newEraForm, name: e.target.value })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-accent"
                  placeholder="e.g., College Years"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Start Year</label>
                  <input type="number" value={newEraForm.startYear} onChange={e => setNewEraForm({ ...newEraForm, startYear: e.target.value })}
                    className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:border-accent" placeholder="2005" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">End Year</label>
                  <input type="number" value={newEraForm.endYear} onChange={e => setNewEraForm({ ...newEraForm, endYear: e.target.value })}
                    className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:border-accent" placeholder="2009" />
                </div>
              </div>
              <div className="flex gap-2 pt-4">
                <button onClick={() => setShowNewEra(false)} className="flex-1 px-4 py-2 border border-white/10 text-white rounded-lg hover:bg-white/5">Cancel</button>
                <button onClick={addCustomEra} className="flex-1 px-4 py-2 bg-accent hover:bg-blue-600 text-white rounded-lg">Add Era</button>
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .scrollbar-hide::-webkit-scrollbar { display: none; }
        .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
}

export default Eras;

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Clock, Music, BookOpen, Ticket, Plus, ChevronDown, ChevronRight, Calendar, Disc3, MapPin, Star, Sparkles, X, TrendingUp } from 'lucide-react';
import { get } from '../utils/api';

// Decade color palettes — each decade gets its own vibe
const DECADE_THEMES = {
  1960: { gradient: 'from-orange-600/40 to-yellow-700/40', accent: '#F59E0B', label: '60s', tagline: 'The Revolution' },
  1970: { gradient: 'from-amber-700/40 to-orange-800/40', accent: '#D97706', label: '70s', tagline: 'Golden Age' },
  1980: { gradient: 'from-pink-600/40 to-purple-700/40', accent: '#EC4899', label: '80s', tagline: 'Neon Dreams' },
  1990: { gradient: 'from-teal-600/40 to-cyan-700/40', accent: '#14B8A6', label: '90s', tagline: 'Alternative Nation' },
  2000: { gradient: 'from-blue-600/40 to-indigo-700/40', accent: '#3B82F6', label: '00s', tagline: 'Digital Dawn' },
  2010: { gradient: 'from-violet-600/40 to-purple-700/40', accent: '#8B5CF6', label: '10s', tagline: 'Streaming Era' },
  2020: { gradient: 'from-emerald-600/40 to-green-700/40', accent: '#10B981', label: '20s', tagline: 'New Horizons' },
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
  const [viewMode, setViewMode] = useState('timeline'); // timeline | grid | decades
  const [showNewEra, setShowNewEra] = useState(false);
  const [customEras, setCustomEras] = useState([]);
  const [newEraForm, setNewEraForm] = useState({ name: '', startYear: '', endYear: '' });
  const timelineRef = useRef(null);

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

  const addCustomEra = () => {
    if (newEraForm.name && newEraForm.startYear && newEraForm.endYear) {
      setCustomEras([...customEras, { name: newEraForm.name, startYear: parseInt(newEraForm.startYear), endYear: parseInt(newEraForm.endYear) }]);
      setNewEraForm({ name: '', startYear: '', endYear: '' });
      setShowNewEra(false);
    }
  };

  // ─── Album Art Mosaic ───
  const ArtMosaic = ({ albumsList, size = 'md' }) => {
    const covers = albumsList.filter(a => a.coverUrl).slice(0, size === 'lg' ? 9 : 4);
    if (covers.length === 0) return (
      <div className={`${size === 'lg' ? 'w-32 h-32' : 'w-16 h-16'} rounded-lg bg-gradient-to-br from-accent/20 to-white/5 flex items-center justify-center`}>
        <Disc3 className={`${size === 'lg' ? 'w-10 h-10' : 'w-6 h-6'} text-accent/50`} />
      </div>
    );
    const gridClass = covers.length === 1 ? 'grid-cols-1' : 'grid-cols-2';
    const dim = size === 'lg' ? 'w-32 h-32' : 'w-16 h-16';
    return (
      <div className={`${dim} rounded-lg overflow-hidden grid ${gridClass} gap-px bg-white/10`}>
        {covers.map((a, i) => (
          <img key={i} src={a.coverUrl} alt="" className="w-full h-full object-cover" loading="lazy" />
        ))}
      </div>
    );
  };

  // ─── Activity Bar ───
  const ActivityBar = ({ era, maxH = 80 }) => {
    const h = Math.max(8, (era.total / maxTotal) * maxH);
    const theme = getDecadeTheme(era.year);
    const isPeak = peakYear && era.year === peakYear.year;
    return (
      <div className="flex flex-col items-center gap-1 group cursor-pointer" onClick={() => setSelectedEra(selectedEra?.year === era.year ? null : era)}>
        {isPeak && <Sparkles className="w-3 h-3 text-warm animate-pulse" />}
        <div
          className={`w-8 rounded-t-md transition-all duration-300 group-hover:opacity-100 ${selectedEra?.year === era.year ? 'opacity-100 ring-2 ring-white/30' : 'opacity-70'}`}
          style={{ height: `${h}px`, backgroundColor: theme.accent }}
          title={`${era.year}: ${era.total} items`}
        />
        <span className={`text-xs ${selectedEra?.year === era.year ? 'text-white font-bold' : 'text-gray-500'}`}>
          {String(era.year).slice(-2)}
        </span>
      </div>
    );
  };

  // ─── Era Detail Card ───
  const EraDetailCard = ({ era }) => {
    const theme = getDecadeTheme(era.year);
    const isPeak = peakYear && era.year === peakYear.year;
    return (
      <div className={`bg-gradient-to-br ${theme.gradient} border border-white/10 rounded-2xl p-6 transition-all duration-500 animate-fadeIn`}>
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="flex items-center gap-3">
              <span className="text-5xl font-black text-white">{era.year}</span>
              {isPeak && (
                <span className="px-2 py-0.5 bg-warm/20 text-warm text-xs font-bold rounded-full flex items-center gap-1">
                  <TrendingUp className="w-3 h-3" /> Peak Year
                </span>
              )}
            </div>
            <p className="text-gray-400 text-sm mt-1">{theme.tagline}</p>
          </div>
          <button onClick={() => setSelectedEra(null)} className="text-gray-400 hover:text-white p-1"><X className="w-5 h-5" /></button>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-4 gap-3 mb-6">
          {[
            { n: era.artists.length, label: 'Artists', icon: Music, color: 'text-accent' },
            { n: era.albums.length, label: 'Albums', icon: Disc3, color: 'text-blue-400' },
            { n: era.concerts.length, label: 'Shows', icon: Ticket, color: 'text-rose-400' },
            { n: era.stories.length, label: 'Stories', icon: BookOpen, color: 'text-purple-400' },
          ].map(({ n, label, icon: Icon, color }) => (
            <div key={label} className="bg-white/5 rounded-xl p-3 text-center">
              <Icon className={`w-4 h-4 ${color} mx-auto mb-1`} />
              <div className="text-2xl font-bold text-white">{n}</div>
              <div className="text-xs text-gray-400">{label}</div>
            </div>
          ))}
        </div>

        {/* Albums showcase */}
        {era.albums.length > 0 && (
          <div className="mb-5">
            <h4 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-3">Albums</h4>
            <div className="flex flex-wrap gap-3">
              {era.albums.map((album) => (
                <div key={album.id} className="flex items-center gap-2 bg-white/5 rounded-lg px-3 py-2 hover:bg-white/10 transition-colors">
                  {album.coverUrl ? (
                    <img src={album.coverUrl} alt="" className="w-10 h-10 rounded object-cover" loading="lazy" />
                  ) : (
                    <div className="w-10 h-10 rounded bg-accent/30 flex items-center justify-center"><Disc3 className="w-5 h-5 text-accent/50" /></div>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm text-white font-medium truncate max-w-[180px]">{album.title}</div>
                    <div className="text-xs text-gray-400 truncate max-w-[180px]">{album.artistName || 'Unknown'}</div>
                  </div>
                  {album.rating && (
                    <div className="flex items-center gap-0.5 ml-1">
                      <Star className="w-3 h-3 text-warm fill-warm" />
                      <span className="text-xs text-warm">{album.rating}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Artists discovered */}
        {era.artists.length > 0 && (
          <div className="mb-5">
            <h4 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-3">Artists Discovered</h4>
            <div className="flex flex-wrap gap-2">
              {era.artists.map((artist) => (
                <span key={artist.id} className="px-3 py-1.5 bg-white/10 rounded-full text-sm text-white hover:bg-white/15 transition-colors cursor-default">
                  {artist.imageUrl ? (
                    <img src={artist.imageUrl} alt="" className="w-4 h-4 rounded-full inline mr-1.5 -mt-0.5 object-cover" />
                  ) : null}
                  {artist.name}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Concerts */}
        {era.concerts.length > 0 && (
          <div className="mb-5">
            <h4 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-3">Shows Attended</h4>
            <div className="space-y-2">
              {era.concerts.map((concert) => (
                <div key={concert.id} className="flex items-center gap-3 bg-white/5 rounded-lg px-3 py-2">
                  <Ticket className="w-4 h-4 text-rose-400 flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <span className="text-sm text-white">{concert.artistName || concert.artist_name || 'Unknown'}</span>
                    {concert.venue && <span className="text-xs text-gray-400 ml-2">@ {concert.venue}</span>}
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
        {era.stories.length > 0 && (
          <div>
            <h4 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-3">Stories</h4>
            <div className="space-y-1">
              {era.stories.map((story) => (
                <div key={story.id} className="text-sm text-gray-300 flex items-center gap-2">
                  <BookOpen className="w-3 h-3 text-purple-400 flex-shrink-0" />
                  <span className="truncate">{story.title || 'Untitled Story'}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  // ─── Decade Swim Lane ───
  const DecadeLane = ({ decade, data }) => {
    const theme = getDecadeTheme(decade);
    const allAlbums = data.years.flatMap(y => y.albums);
    const allConcerts = data.years.flatMap(y => y.concerts);
    const allArtists = data.years.flatMap(y => y.artists);

    return (
      <div className={`bg-gradient-to-r ${theme.gradient} border border-white/10 rounded-2xl overflow-hidden`}>
        {/* Decade header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-4">
            <span className="text-4xl font-black" style={{ color: theme.accent }}>{theme.label}</span>
            <div>
              <p className="text-white font-semibold">{theme.tagline}</p>
              <p className="text-gray-400 text-sm">{data.years.length} active years &middot; {data.totalItems} items</p>
            </div>
          </div>
          <div className="flex gap-4 text-sm">
            {data.artists > 0 && <span className="text-accent">{data.artists} artists</span>}
            {data.albums > 0 && <span className="text-blue-400">{data.albums} albums</span>}
            {data.concerts > 0 && <span className="text-rose-400">{data.concerts} shows</span>}
          </div>
        </div>

        {/* Album art river */}
        {allAlbums.length > 0 && (
          <div className="px-6 py-4">
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
              {allAlbums.slice(0, 20).map((album, i) => (
                <div key={`${album.id}-${i}`} className="flex-shrink-0 group relative">
                  {album.coverUrl ? (
                    <img src={album.coverUrl} alt="" className="w-16 h-16 rounded-lg object-cover hover:scale-110 transition-transform duration-200 cursor-pointer" loading="lazy" />
                  ) : (
                    <div className="w-16 h-16 rounded-lg bg-white/10 flex items-center justify-center">
                      <Disc3 className="w-6 h-6 text-white/30" />
                    </div>
                  )}
                  <div className="absolute -bottom-1 -right-1 opacity-0 group-hover:opacity-100 transition-opacity bg-black/80 rounded px-1.5 py-0.5 text-[10px] text-white whitespace-nowrap z-10 pointer-events-none">
                    {album.title}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Year chips */}
        <div className="px-6 pb-4 flex flex-wrap gap-2">
          {data.years.map(era => {
            const isSelected = selectedEra?.year === era.year;
            return (
              <button
                key={era.year}
                onClick={() => setSelectedEra(isSelected ? null : era)}
                className={`px-3 py-1.5 rounded-full text-sm font-medium transition-all ${isSelected ? 'bg-white/20 text-white ring-1 ring-white/30' : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white'}`}
              >
                {era.year}
                <span className="ml-1.5 text-xs opacity-60">{era.total}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center h-96">
        <div className="text-center">
          <Disc3 className="w-12 h-12 text-accent mx-auto mb-3 animate-spin" />
          <p className="text-gray-400">Loading your music timeline...</p>
        </div>
      </div>
    );
  }

  if (eras.length === 0) {
    return (
      <div className="p-6 flex items-center justify-center h-96">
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

  return (
    <div className="p-6 space-y-6">
      {/* Hero header */}
      <div className="bg-gradient-to-r from-accent/10 via-purple-500/10 to-warm/10 border border-white/10 rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-4xl font-black text-white">Your Music Eras</h1>
            <p className="text-gray-400 mt-1">{lastYear - firstYear + 1} years of music &middot; {totalItems} moments captured</p>
          </div>
          <button
            onClick={() => setShowNewEra(true)}
            className="bg-accent hover:bg-blue-600 text-white font-medium py-2 px-4 rounded-lg transition-colors flex items-center gap-2"
          >
            <Plus className="w-5 h-5" />
            Add Era Label
          </button>
        </div>

        {/* Activity sparkline — the visual heartbeat */}
        <div ref={timelineRef} className="flex items-end gap-1 h-24 overflow-x-auto pb-1 scrollbar-hide">
          {eras.map(era => <ActivityBar key={era.year} era={era} maxH={80} />)}
        </div>
      </div>

      {/* View mode toggles */}
      <div className="flex gap-2">
        {[
          { mode: 'decades', label: 'Decades' },
          { mode: 'timeline', label: 'Timeline' },
          { mode: 'grid', label: 'Grid' },
        ].map(({ mode, label }) => (
          <button
            key={mode}
            onClick={() => setViewMode(mode)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${viewMode === mode ? 'bg-accent text-white' : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Custom era labels */}
      {customEras.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {customEras.map((ce, i) => (
            <div key={i} className="bg-warm/10 border border-warm/30 rounded-full px-4 py-1.5 text-sm">
              <span className="text-warm font-semibold">{ce.name}</span>
              <span className="text-gray-400 ml-2">{ce.startYear}–{ce.endYear}</span>
            </div>
          ))}
        </div>
      )}

      {/* Selected era detail */}
      {selectedEra && <EraDetailCard era={selectedEra} />}

      {/* ─── DECADES VIEW ─── */}
      {viewMode === 'decades' && (
        <div className="space-y-4">
          {decades.map(([decade, data]) => (
            <DecadeLane key={decade} decade={decade} data={data} />
          ))}
        </div>
      )}

      {/* ─── TIMELINE VIEW ─── */}
      {viewMode === 'timeline' && (
        <div className="relative">
          {/* Vertical spine */}
          <div className="absolute left-8 top-0 bottom-0 w-0.5 bg-gradient-to-b from-accent via-purple-500 to-warm" />

          <div className="space-y-4">
            {eras.map((era, idx) => {
              const theme = getDecadeTheme(era.year);
              const isPeak = peakYear && era.year === peakYear.year;
              const isSelected = selectedEra?.year === era.year;
              const prevDecade = idx > 0 ? Math.floor(eras[idx - 1].year / 10) * 10 : null;
              const thisDecade = Math.floor(era.year / 10) * 10;
              const showDecadeHeader = thisDecade !== prevDecade;

              return (
                <React.Fragment key={era.year}>
                  {showDecadeHeader && (
                    <div className="flex items-center gap-4 pl-20 py-2">
                      <span className="text-2xl font-black" style={{ color: theme.accent }}>{theme.label}</span>
                      <div className="h-px flex-1 bg-gradient-to-r from-white/20 to-transparent" />
                    </div>
                  )}
                  <div className="flex items-start gap-4">
                    {/* Timeline node */}
                    <div
                      className={`relative z-10 w-16 h-16 rounded-xl flex flex-col items-center justify-center flex-shrink-0 cursor-pointer transition-all border-2 ${isSelected ? 'border-white/50 scale-110' : 'border-white/10 hover:border-white/30'}`}
                      style={{ backgroundColor: `${theme.accent}20` }}
                      onClick={() => setSelectedEra(isSelected ? null : era)}
                    >
                      <span className="text-lg font-black text-white">{String(era.year).slice(-2)}</span>
                      <span className="text-[10px] text-gray-400">{era.total}</span>
                      {isPeak && <Sparkles className="absolute -top-1 -right-1 w-4 h-4 text-warm" />}
                    </div>

                    {/* Content card */}
                    <div
                      className={`flex-1 bg-white/5 border border-white/10 rounded-xl p-4 hover:bg-white/8 transition-all cursor-pointer ${isSelected ? 'ring-1 ring-white/20' : ''}`}
                      onClick={() => setSelectedEra(isSelected ? null : era)}
                    >
                      <div className="flex items-center gap-4">
                        <ArtMosaic albumsList={era.albums} />
                        <div className="flex-1 min-w-0">
                          <h3 className="text-xl font-bold text-white">{era.year}</h3>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1">
                            {era.artists.length > 0 && <span className="text-xs text-accent">{era.artists.length} artist{era.artists.length !== 1 ? 's' : ''}</span>}
                            {era.albums.length > 0 && <span className="text-xs text-blue-400">{era.albums.length} album{era.albums.length !== 1 ? 's' : ''}</span>}
                            {era.concerts.length > 0 && <span className="text-xs text-rose-400">{era.concerts.length} show{era.concerts.length !== 1 ? 's' : ''}</span>}
                            {era.stories.length > 0 && <span className="text-xs text-purple-400">{era.stories.length} stor{era.stories.length !== 1 ? 'ies' : 'y'}</span>}
                          </div>
                          {/* Quick preview: first artist or album */}
                          {era.albums.length > 0 && (
                            <p className="text-sm text-gray-400 mt-1 truncate">
                              {era.albums.map(a => a.title).slice(0, 3).join(', ')}
                              {era.albums.length > 3 && ` +${era.albums.length - 3} more`}
                            </p>
                          )}
                        </div>
                        <ChevronRight className={`w-5 h-5 text-gray-500 flex-shrink-0 transition-transform ${isSelected ? 'rotate-90' : ''}`} />
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── GRID VIEW ─── */}
      {viewMode === 'grid' && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
          {eras.map(era => {
            const theme = getDecadeTheme(era.year);
            const isPeak = peakYear && era.year === peakYear.year;
            const isSelected = selectedEra?.year === era.year;
            return (
              <div
                key={era.year}
                onClick={() => setSelectedEra(isSelected ? null : era)}
                className={`relative bg-gradient-to-br ${theme.gradient} border border-white/10 rounded-2xl p-4 cursor-pointer hover:border-white/20 transition-all ${isSelected ? 'ring-2 ring-white/30 scale-105' : ''}`}
              >
                {isPeak && (
                  <div className="absolute -top-2 -right-2 bg-warm text-black text-[10px] font-bold px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
                    <Sparkles className="w-2.5 h-2.5" /> PEAK
                  </div>
                )}
                <div className="text-center mb-3">
                  <ArtMosaic albumsList={era.albums} size="lg" />
                </div>
                <h3 className="text-2xl font-black text-white text-center">{era.year}</h3>
                <div className="flex justify-center gap-3 mt-2 text-xs">
                  {era.artists.length > 0 && <span className="text-accent">{era.artists.length}<Music className="w-3 h-3 inline ml-0.5" /></span>}
                  {era.albums.length > 0 && <span className="text-blue-400">{era.albums.length}<Disc3 className="w-3 h-3 inline ml-0.5" /></span>}
                  {era.concerts.length > 0 && <span className="text-rose-400">{era.concerts.length}<Ticket className="w-3 h-3 inline ml-0.5" /></span>}
                </div>
                {/* Mini bar */}
                <div className="mt-3 h-1 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full rounded-full transition-all" style={{ width: `${(era.total / maxTotal) * 100}%`, backgroundColor: theme.accent }} />
                </div>
              </div>
            );
          })}
        </div>
      )}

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
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        .animate-fadeIn { animation: fadeIn 0.3s ease-out; }
      `}</style>
    </div>
  );
}

export default Eras;

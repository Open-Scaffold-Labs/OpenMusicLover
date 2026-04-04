import React, { useState, useEffect, useMemo } from 'react';
import { Clock, Music, BookOpen, Ticket, Disc3, MapPin, Star, Sparkles, X, TrendingUp, ArrowLeft } from 'lucide-react';
import { get } from '../utils/api';
import CoverImage from '../components/CoverImage';

// Every era is a decade — 7 decades from the 60s to the 20s
const DECADE_THEMES = {
  1960: { gradient: 'from-orange-600 to-yellow-700', accent: '#F59E0B', label: '60s', tagline: 'The Revolution', bg: 'from-orange-950/80 to-yellow-950/60' },
  1970: { gradient: 'from-amber-700 to-orange-800', accent: '#D97706', label: '70s', tagline: 'Golden Age', bg: 'from-amber-950/80 to-orange-950/60' },
  1980: { gradient: 'from-pink-600 to-purple-700', accent: '#EC4899', label: '80s', tagline: 'Neon Dreams', bg: 'from-pink-950/80 to-purple-950/60' },
  1990: { gradient: 'from-teal-600 to-cyan-700', accent: '#14B8A6', label: '90s', tagline: 'Alternative Nation', bg: 'from-teal-950/80 to-cyan-950/60' },
  2000: { gradient: 'from-blue-600 to-indigo-700', accent: '#3B82F6', label: '00s', tagline: 'Digital Dawn', bg: 'from-blue-950/80 to-indigo-950/60' },
  2010: { gradient: 'from-violet-600 to-purple-700', accent: '#8B5CF6', label: '10s', tagline: 'Streaming Era', bg: 'from-violet-950/80 to-purple-950/60' },
  2020: { gradient: 'from-emerald-600 to-green-700', accent: '#10B981', label: '20s', tagline: 'New Horizons', bg: 'from-emerald-950/80 to-green-950/60' },
};

const ALL_DECADES = [1960, 1970, 1980, 1990, 2000, 2010, 2020];

const getDecadeTheme = (decade) => DECADE_THEMES[decade] || DECADE_THEMES[2020];

function Eras() {
  const [artists, setArtists] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [stories, setStories] = useState([]);
  const [concerts, setConcerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedDecade, setSelectedDecade] = useState(null);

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
  const getDecade = (year) => year ? Math.floor(year / 10) * 10 : null;

  // Group everything by decade
  const decadeData = useMemo(() => {
    const data = {};
    ALL_DECADES.forEach(d => { data[d] = { albums: [], artists: [], concerts: [], stories: [] }; });

    artists.forEach(a => {
      const y = a.discoveryYear || a.discovery_year || getYear(a.createdAt || a.created_at);
      const d = getDecade(y);
      if (d && data[d]) data[d].artists.push(a);
    });
    albums.forEach(a => {
      const y = a.year || a.releaseYear || a.release_year || getYear(a.discoveryDate || a.discovery_date);
      const d = getDecade(y);
      if (d && data[d]) data[d].albums.push(a);
    });
    stories.forEach(s => {
      const y = getYear(s.createdAt || s.created_at);
      const d = getDecade(y);
      if (d && data[d]) data[d].stories.push(s);
    });
    concerts.forEach(c => {
      const y = getYear(c.concertDate || c.concert_date);
      const d = getDecade(y);
      if (d && data[d]) data[d].concerts.push(c);
    });

    return data;
  }, [artists, albums, stories, concerts]);

  const peakDecade = useMemo(() => {
    let peak = null, peakCount = 0;
    ALL_DECADES.forEach(d => {
      const dd = decadeData[d];
      const total = dd.albums.length + dd.artists.length + dd.concerts.length + dd.stories.length;
      if (total > peakCount) { peak = d; peakCount = total; }
    });
    return peak;
  }, [decadeData]);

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

  // ─── Decade detail view ───
  if (selectedDecade) {
    const theme = getDecadeTheme(selectedDecade);
    const dd = decadeData[selectedDecade];
    const totalItems = dd.albums.length + dd.artists.length + dd.concerts.length + dd.stories.length;
    const isPeak = selectedDecade === peakDecade;

    return (
      <div className={`min-h-[80vh] bg-gradient-to-br ${theme.bg}`}>
        <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
          {/* Back */}
          <button
            onClick={() => setSelectedDecade(null)}
            className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="text-sm">Back to Eras</span>
          </button>

          {/* Hero */}
          <div className="flex items-end justify-between border-b border-white/10 pb-6">
            <div>
              <div className="flex items-baseline gap-4">
                <span className="text-8xl font-black text-white leading-none">{theme.label}</span>
                <div>
                  {isPeak && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-warm/20 text-warm text-xs font-bold rounded-full mb-1">
                      <TrendingUp className="w-3 h-3" /> Your Peak Era
                    </span>
                  )}
                  <p className="text-xl text-gray-400">{theme.tagline}</p>
                </div>
              </div>
            </div>
            <div className="flex gap-6 text-sm pb-2">
              {dd.artists.length > 0 && <span className="text-accent font-medium">{dd.artists.length} artists</span>}
              {dd.albums.length > 0 && <span className="text-blue-400 font-medium">{dd.albums.length} albums</span>}
              {dd.concerts.length > 0 && <span className="text-rose-400 font-medium">{dd.concerts.length} shows</span>}
              {dd.stories.length > 0 && <span className="text-purple-400 font-medium">{dd.stories.length} stories</span>}
            </div>
          </div>

          {/* Stats row */}
          <div className="grid grid-cols-4 gap-4">
            {[
              { n: dd.artists.length, label: 'Artists', icon: Music, color: 'text-accent', bg: 'bg-accent/10' },
              { n: dd.albums.length, label: 'Albums', icon: Disc3, color: 'text-blue-400', bg: 'bg-blue-500/10' },
              { n: dd.concerts.length, label: 'Shows', icon: Ticket, color: 'text-rose-400', bg: 'bg-rose-500/10' },
              { n: dd.stories.length, label: 'Stories', icon: BookOpen, color: 'text-purple-400', bg: 'bg-purple-500/10' },
            ].map(({ n, label, icon: Icon, color, bg }) => (
              <div key={label} className={`${bg} border border-white/5 rounded-xl p-4 text-center`}>
                <Icon className={`w-5 h-5 ${color} mx-auto mb-2`} />
                <div className="text-3xl font-bold text-white">{n}</div>
                <div className="text-xs text-gray-400 mt-1">{label}</div>
              </div>
            ))}
          </div>

          {/* Albums grid — full width */}
          {dd.albums.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                <Disc3 className="w-4 h-4 text-blue-400" /> Albums
              </h3>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-3">
                {dd.albums.map((album, i) => (
                  <div key={`${album.id}-${i}`} className="group">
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
            {dd.artists.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                  <Music className="w-4 h-4 text-accent" /> Artists
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {dd.artists.map((artist, i) => (
                    <div key={`${artist.id}-${i}`} className="flex items-center gap-3 bg-white/5 border border-white/5 rounded-xl px-3 py-2.5 hover:bg-white/10 transition-colors">
                      <CoverImage
                        src={artist.imageUrl || artist.image_url}
                        alt={artist.name}
                        variant="artist"
                        iconSize="sm"
                        showLabel={false}
                        className="w-9 h-9 rounded-full flex-shrink-0"
                      />
                      <span className="text-sm text-white font-medium truncate">{artist.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {dd.concerts.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-rose-400" /> Shows
                </h3>
                <div className="space-y-2">
                  {dd.concerts.map((concert, i) => (
                    <div key={`${concert.id}-${i}`} className="flex items-center gap-3 bg-white/5 border border-white/5 rounded-xl px-4 py-3 hover:bg-white/10 transition-colors">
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
          {dd.stories.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-purple-400" /> Stories
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                {dd.stories.map((story, i) => (
                  <div key={`${story.id}-${i}`} className="flex items-center gap-3 bg-white/5 border border-white/5 rounded-xl px-4 py-3 hover:bg-white/10 transition-colors">
                    <BookOpen className="w-4 h-4 text-purple-400 flex-shrink-0" />
                    <span className="text-sm text-white truncate">{story.title || 'Untitled Story'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {totalItems === 0 && (
            <div className="text-center py-16">
              <Disc3 className="w-12 h-12 text-gray-600 mx-auto mb-3" />
              <p className="text-gray-400">Nothing in your collection from the {theme.label} yet.</p>
              <p className="text-sm text-gray-500 mt-1">Add artists, albums, shows, or stories from this era to fill it in.</p>
            </div>
          )}

          {/* Bottom back */}
          <button
            onClick={() => setSelectedDecade(null)}
            className="w-full py-2.5 rounded-lg font-medium text-gray-300 text-sm bg-white/10 hover:bg-white/20 transition-all flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Eras
          </button>
        </div>
      </div>
    );
  }

  // ─── Main view: 5-per-row decade grid filling the screen ───
  return (
    <div className="h-full min-h-[80vh] flex flex-col">
      {/* Grid of decades — 5 per row on first line, rest on second */}
      <div className="flex-1 grid grid-cols-5 auto-rows-fr gap-0">
        {ALL_DECADES.map((decade) => {
          const theme = getDecadeTheme(decade);
          const dd = decadeData[decade];
          const total = dd.albums.length + dd.artists.length + dd.concerts.length + dd.stories.length;
          const isPeak = decade === peakDecade && total > 0;
          const topAlbums = dd.albums.filter(a => a.coverUrl || a.cover_url).slice(0, 4);

          return (
            <button
              key={decade}
              onClick={() => setSelectedDecade(decade)}
              className={`relative bg-gradient-to-br ${theme.gradient} overflow-hidden flex flex-col items-center justify-center p-4 transition-all duration-300 hover:brightness-125 hover:z-10 hover:scale-[1.02] border border-white/5 group`}
            >
              {/* Background album art mosaic */}
              {topAlbums.length > 0 && (
                <div className="absolute inset-0 grid grid-cols-2 gap-px opacity-15 group-hover:opacity-25 transition-opacity">
                  {topAlbums.map((a, i) => (
                    <img
                      key={i}
                      src={a.coverUrl || a.cover_url}
                      alt=""
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ))}
                </div>
              )}

              {/* Dark overlay for legibility */}
              <div className="absolute inset-0 bg-black/40 group-hover:bg-black/30 transition-colors" />

              {/* Content */}
              <div className="relative z-10 text-center">
                {isPeak && (
                  <Sparkles className="w-5 h-5 text-warm mx-auto mb-2 animate-pulse" />
                )}
                <span className="text-6xl lg:text-7xl xl:text-8xl font-black text-white drop-shadow-lg block">
                  {theme.label}
                </span>
                <p className="text-sm text-white/60 mt-2 font-medium">{theme.tagline}</p>

                {/* Item counts */}
                {total > 0 ? (
                  <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 mt-4 text-xs">
                    {dd.artists.length > 0 && <span className="text-white/70">{dd.artists.length} <span className="text-white/40">artists</span></span>}
                    {dd.albums.length > 0 && <span className="text-white/70">{dd.albums.length} <span className="text-white/40">albums</span></span>}
                    {dd.concerts.length > 0 && <span className="text-white/70">{dd.concerts.length} <span className="text-white/40">shows</span></span>}
                    {dd.stories.length > 0 && <span className="text-white/70">{dd.stories.length} <span className="text-white/40">stories</span></span>}
                  </div>
                ) : (
                  <p className="text-xs text-white/30 mt-4">No items yet</p>
                )}

                {isPeak && (
                  <span className="inline-flex items-center gap-1 mt-3 px-2 py-0.5 bg-warm/20 text-warm text-[10px] font-bold rounded-full">
                    <TrendingUp className="w-3 h-3" /> PEAK ERA
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default Eras;

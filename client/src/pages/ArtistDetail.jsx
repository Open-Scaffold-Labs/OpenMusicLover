import React, { useState, useEffect } from 'react';
import {
  ArrowLeft, Plus, Star, Music, RotateCcw, ExternalLink, Globe, Heart,
  MapPin, Calendar, Users, BookOpen, Disc3, Ticket, ChevronRight, Loader2,
  Play, Link2, Sparkles, Share2
} from 'lucide-react';
import { get, post } from '../utils/api';
import { formatDate, getCategoryColor } from '../utils/formatters';
import Modal from '../components/Modal';
import CoverImage from '../components/CoverImage';
import FollowButton from '../components/FollowButton';

// ─── Genre color mapping for visual badges ───
const GENRE_COLORS = {
  rock: 'from-red-500 to-orange-600',
  alternative: 'from-purple-500 to-pink-600',
  indie: 'from-teal-500 to-emerald-600',
  pop: 'from-pink-500 to-rose-600',
  'hip-hop': 'from-yellow-500 to-amber-600',
  'r&b': 'from-violet-500 to-purple-600',
  electronic: 'from-cyan-500 to-blue-600',
  jazz: 'from-amber-500 to-yellow-600',
  country: 'from-orange-500 to-amber-600',
  metal: 'from-gray-600 to-red-700',
  punk: 'from-green-500 to-lime-600',
  folk: 'from-emerald-500 to-teal-600',
  classical: 'from-indigo-500 to-violet-600',
  blues: 'from-blue-600 to-indigo-700',
};

function getGenreGradient(genre) {
  if (!genre) return 'from-accent to-purple-600';
  const lower = genre.toLowerCase();
  for (const [key, val] of Object.entries(GENRE_COLORS)) {
    if (lower.includes(key)) return val;
  }
  return 'from-accent to-purple-600';
}

function ArtistDetail({ artistId, catalogArtistId, onNavigate }) {
  const [artist, setArtist] = useState(null);
  const [catalogArtist, setCatalogArtist] = useState(null);
  const [albums, setAlbums] = useState([]);
  const [stories, setStories] = useState([]);
  const [concerts, setConcerts] = useState([]);
  const [tab, setTab] = useState('about');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState('album');
  const [formData, setFormData] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [flippedAlbums, setFlippedAlbums] = useState({});
  const [albumTracks, setAlbumTracks] = useState({});
  const [inCollection, setInCollection] = useState(false);

  const isCatalogArtist = !!catalogArtistId && !artistId;

  useEffect(() => {
    fetchData();
  }, [artistId, catalogArtistId]);

  const fetchData = async () => {
    try {
      setLoading(true);
      if (catalogArtistId && !artistId) {
        const catalogRes = await get(`/artist-catalog/${catalogArtistId}`);
        setCatalogArtist(catalogRes?.data || catalogRes || null);
        setTab('about');

        // Check if already in user's collection
        try {
          const collRes = await get('/artists');
          const myArtists = collRes.data || [];
          const match = myArtists.find(a => a.catalogArtistId == catalogArtistId);
          if (match) {
            setInCollection(true);
          }
        } catch (e) { /* ok */ }
      } else if (artistId) {
        const [artistRes, albumsRes, storiesRes, concertsRes] = await Promise.all([
          get(`/artists/${artistId}`),
          get(`/albums?artistId=${artistId}`),
          get(`/stories?artistId=${artistId}`),
          get(`/concerts?artistId=${artistId}`),
        ]);

        setArtist(artistRes?.data || artistRes || null);
        setAlbums(albumsRes?.data || []);
        setStories(storiesRes?.data || []);
        setConcerts(concertsRes?.data || []);
        setTab('about');

        if (artistRes?.data?.catalogArtistId) {
          try {
            const catRes = await get(`/artist-catalog/${artistRes.data.catalogArtistId}`);
            setCatalogArtist(catRes?.data || catRes);
          } catch (err) { /* ok */ }
        }
      }
    } catch (error) {
      console.error('Failed to fetch artist details:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleFlipAlbum = async (albumId) => {
    const isCurrentlyFlipped = flippedAlbums[albumId];
    setFlippedAlbums((prev) => ({ ...prev, [albumId]: !prev[albumId] }));
    if (!isCurrentlyFlipped && !albumTracks[albumId]) {
      try {
        const res = await get(`/tracks?album_id=${albumId}`);
        setAlbumTracks((prev) => ({ ...prev, [albumId]: res.data || [] }));
      } catch (err) {
        setAlbumTracks((prev) => ({ ...prev, [albumId]: [] }));
      }
    }
  };

  const formatDuration = (ms) => {
    if (!ms) return '';
    const mins = Math.floor(ms / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-32 text-gray-400">
        <Loader2 className="w-8 h-8 animate-spin mb-3 text-accent" />
        <p className="text-sm">Loading artist...</p>
      </div>
    );
  }

  if (!artist && !catalogArtist) {
    return <div className="p-6 text-center text-gray-400">Artist not found</div>;
  }

  const displayArtist = catalogArtist || artist;
  const discography = catalogArtist?.discography || [];
  const genreGradient = getGenreGradient(displayArtist.primary_genre);
  const hasRichData = displayArtist.bio || displayArtist.image_url;

  // Build tab list
  const tabs = [];
  tabs.push({ key: 'about', label: 'About' });
  if (discography.length > 0 || albums.length > 0) {
    tabs.push({ key: 'discography', label: `Discography (${discography.length || albums.length})` });
  }
  if (catalogArtist?.upcoming_events?.length > 0) {
    tabs.push({ key: 'events', label: `Shows (${catalogArtist.upcoming_events.length})` });
  }
  if (catalogArtist?.similar_artists?.length > 0) {
    tabs.push({ key: 'similar', label: `Similar (${catalogArtist.similar_artists.length})` });
  }
  if (!isCatalogArtist && stories.length > 0) {
    tabs.push({ key: 'stories', label: `Stories (${stories.length})` });
  }
  if (!isCatalogArtist && concerts.length > 0) {
    tabs.push({ key: 'concerts', label: `Concerts (${concerts.length})` });
  }

  return (
    <div className="space-y-0 -mx-6 -mt-6">
      {/* ═══════════════ HERO SECTION ═══════════════ */}
      <div className="relative overflow-hidden">
        {/* Full-bleed background image with gradient overlay */}
        <div className="absolute inset-0">
          {displayArtist.image_url ? (
            <img
              src={displayArtist.image_url}
              alt=""
              className="w-full h-full object-cover scale-110 blur-sm"
              draggable={false}
            />
          ) : (
            <div className={`w-full h-full bg-gradient-to-br ${genreGradient}`} />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-primary via-primary/80 to-primary/30" />
          <div className="absolute inset-0 bg-gradient-to-r from-primary/60 to-transparent" />
        </div>

        {/* Content */}
        <div className="relative px-6 pt-6 pb-8">
          {/* Back button */}
          <button
            onClick={() => onNavigate(isCatalogArtist ? 'artists' : 'collection')}
            className="mb-6 p-2 bg-black/30 hover:bg-black/50 rounded-lg transition-colors backdrop-blur-sm inline-flex items-center gap-2 text-white/80 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="text-sm">Back</span>
          </button>

          <div className="flex flex-col md:flex-row gap-6 items-start">
            {/* Artist image — large and prominent */}
            <div className="w-48 h-48 md:w-56 md:h-56 rounded-2xl overflow-hidden flex-shrink-0 shadow-2xl shadow-black/50 border-2 border-white/10">
              <CoverImage
                src={displayArtist.image_url}
                alt={displayArtist.name}
                variant="artist"
                fallbackLabel={displayArtist.name}
                iconSize="lg"
                className="w-full h-full"
              />
            </div>

            {/* Artist info */}
            <div className="flex-1 min-w-0">
              {/* Genre pill */}
              {displayArtist.primary_genre && (
                <span className={`inline-block text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-gradient-to-r ${genreGradient} text-white mb-3 shadow-lg`}>
                  {displayArtist.primary_genre}
                </span>
              )}

              <div className="flex items-center gap-4 flex-wrap mb-3">
                <h1 className="text-4xl md:text-5xl font-black text-white leading-tight drop-shadow-lg">
                  {displayArtist.name}
                </h1>
                {catalogArtist?.id && (
                  <FollowButton followeeType="artist" followeeId={catalogArtist.id} />
                )}
              </div>

              {/* Meta row: origin, years active */}
              <div className="flex flex-wrap items-center gap-4 text-sm text-gray-300 mb-4">
                {displayArtist.origin_city && (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-accent" />
                    {displayArtist.origin_city}
                    {displayArtist.origin_country && `, ${displayArtist.origin_country}`}
                  </span>
                )}
                {displayArtist.years_active && (
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-accent" />
                    {displayArtist.years_active}
                  </span>
                )}
                {displayArtist.collector_count > 0 && (
                  <span className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-accent" />
                    {displayArtist.collector_count} collectors
                  </span>
                )}
              </div>

              {/* Genre tags */}
              {displayArtist.genre_tags && displayArtist.genre_tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {displayArtist.genre_tags.slice(0, 8).map((tag, i) => (
                    <span key={i} className="text-xs bg-white/10 text-white/80 px-2.5 py-1 rounded-full backdrop-blur-sm border border-white/5">
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Action buttons */}
              <div className="flex flex-wrap gap-2">
                {displayArtist.website_url && (
                  <a
                    href={displayArtist.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors backdrop-blur-sm flex items-center gap-2 text-sm font-medium border border-white/10"
                  >
                    <Globe className="w-4 h-4" />
                    Website
                  </a>
                )}
                {displayArtist.wikipedia_url && (
                  <a
                    href={displayArtist.wikipedia_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors backdrop-blur-sm flex items-center gap-2 text-sm font-medium border border-white/10"
                  >
                    <BookOpen className="w-4 h-4" />
                    Wikipedia
                  </a>
                )}
                {isCatalogArtist && (
                  <button
                    onClick={async () => {
                      if (inCollection) return;
                      try {
                        await post('/artists', { name: catalogArtist.name });
                        setInCollection(true);
                      } catch (e) {
                        console.error('Failed to add to collection:', e);
                      }
                    }}
                    disabled={inCollection}
                    className={`px-4 py-2 rounded-lg transition-all flex items-center gap-2 text-sm font-medium border ${
                      inCollection
                        ? 'bg-warm text-white border-warm shadow-lg shadow-warm/20'
                        : 'bg-white/10 text-white border-white/10 hover:bg-accent/20 hover:border-accent/50'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${inCollection ? 'fill-current' : ''}`} />
                    {inCollection ? 'In Collection ✓' : 'Add to Collection'}
                  </button>
                )}
                {!isCatalogArtist && artist?.personal_rating > 0 && (
                  <div className="flex items-center gap-0.5 px-3 py-2 bg-white/10 rounded-lg border border-white/10">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className={`w-4 h-4 ${i < artist.personal_rating ? 'fill-warm text-warm' : 'text-gray-600'}`} />
                    ))}
                  </div>
                )}
                <button
                  onClick={async () => {
                    try {
                      const payload = isCatalogArtist
                        ? { catalog_artist_id: catalogArtist?.id }
                        : { artist_id: artist?.id };
                      const shareData = await post('/sharing/artist', payload);
                      if (navigator.share) {
                        await navigator.share({ title: shareData.short_text, text: shareData.text, url: shareData.share_url });
                      } else if (navigator.clipboard) {
                        await navigator.clipboard.writeText(shareData.text);
                        alert('Link copied to clipboard!');
                      }
                    } catch (e) {
                      if (e.name !== 'AbortError') console.error('Share failed:', e);
                    }
                  }}
                  className="px-4 py-2 bg-pink-500/10 hover:bg-pink-500/20 text-pink-400 rounded-lg transition-colors backdrop-blur-sm flex items-center gap-2 text-sm font-medium border border-pink-500/20"
                >
                  <Share2 className="w-4 h-4" />
                  Share
                </button>
              </div>
            </div>
          </div>

          {/* Stats bar at bottom of hero */}
          {(discography.length > 0 || catalogArtist?.concert_count > 0 || catalogArtist?.story_count > 0) && (
            <div className="flex gap-6 mt-6 pt-4 border-t border-white/10">
              {discography.length > 0 && (
                <div className="text-center">
                  <p className="text-2xl font-bold text-white">{discography.length}</p>
                  <p className="text-xs text-gray-400 uppercase tracking-wider">Albums</p>
                </div>
              )}
              {catalogArtist?.concert_count > 0 && (
                <div className="text-center">
                  <p className="text-2xl font-bold text-white">{catalogArtist.concert_count}</p>
                  <p className="text-xs text-gray-400 uppercase tracking-wider">Shows Logged</p>
                </div>
              )}
              {catalogArtist?.story_count > 0 && (
                <div className="text-center">
                  <p className="text-2xl font-bold text-white">{catalogArtist.story_count}</p>
                  <p className="text-xs text-gray-400 uppercase tracking-wider">Stories</p>
                </div>
              )}
              {catalogArtist?.avg_rating > 0 && (
                <div className="text-center">
                  <p className="text-2xl font-bold text-warm">{Number(catalogArtist.avg_rating).toFixed(1)}</p>
                  <p className="text-xs text-gray-400 uppercase tracking-wider">Avg Rating</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ═══════════════ TABS ═══════════════ */}
      <div className="px-6 pt-2">
        <div className="flex gap-1 border-b border-white/10 overflow-x-auto scrollbar-hide">
          {tabs.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`py-3 px-4 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${
                tab === t.key
                  ? 'text-accent border-accent'
                  : 'text-gray-400 border-transparent hover:text-white hover:border-white/20'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ═══════════════ TAB CONTENT ═══════════════ */}
      <div className="px-6 pb-6 pt-4">

        {/* ─── About Tab ─── */}
        {tab === 'about' && (
          <div className="space-y-8">
            {/* Bio */}
            {displayArtist.bio ? (
              <div>
                <p className="text-gray-200 leading-relaxed text-[15px] max-w-3xl">
                  {displayArtist.bio}
                </p>
                {displayArtist.bio_source === 'wikipedia' && (
                  <p className="text-xs text-gray-600 mt-2">Source: Wikipedia</p>
                )}
              </div>
            ) : (
              <div className="bg-white/5 border border-white/10 rounded-xl p-8 text-center">
                <Music className="w-10 h-10 text-gray-600 mx-auto mb-3" />
                <p className="text-gray-400 mb-1">No biography available yet</p>
                <p className="text-xs text-gray-600">Bio will be fetched automatically when available</p>
              </div>
            )}

            {/* Discography preview (top 4 albums) */}
            {discography.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <Disc3 className="w-5 h-5 text-accent" />
                    Discography
                  </h3>
                  {discography.length > 4 && (
                    <button
                      onClick={() => setTab('discography')}
                      className="text-sm text-accent hover:text-accent/80 flex items-center gap-1"
                    >
                      View all {discography.length}
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {discography.slice(0, 4).map((album, i) => (
                    <div key={i} className="group">
                      <div className="aspect-square rounded-xl overflow-hidden mb-2 shadow-lg shadow-black/30 border border-white/5 group-hover:border-accent/30 transition-all">
                        <CoverImage
                          src={album.artwork}
                          alt={album.name}
                          variant="album"
                          fallbackLabel={album.name}
                          className="w-full h-full"
                        />
                      </div>
                      <p className="text-sm font-medium text-white truncate group-hover:text-accent transition-colors">{album.name}</p>
                      <p className="text-xs text-gray-500">{album.year} {album.track_count ? `· ${album.track_count} tracks` : ''}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Personal albums preview (if viewing own artist) */}
            {!isCatalogArtist && albums.length > 0 && discography.length === 0 && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <Disc3 className="w-5 h-5 text-accent" />
                    My Albums
                  </h3>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {albums.slice(0, 4).map((album) => (
                    <div key={album.id} onClick={() => handleFlipAlbum(album.id)} className="group cursor-pointer">
                      <div className="aspect-square rounded-xl overflow-hidden mb-2 shadow-lg shadow-black/30 border border-white/5 group-hover:border-accent/30 transition-all">
                        <CoverImage
                          src={album.coverUrl}
                          alt={album.title}
                          variant="album"
                          fallbackLabel={album.title}
                          className="w-full h-full"
                        />
                      </div>
                      <p className="text-sm font-medium text-white truncate group-hover:text-accent transition-colors">{album.title}</p>
                      <p className="text-xs text-gray-500">{album.year} · {album.format}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Upcoming shows preview */}
            {catalogArtist?.upcoming_events?.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <Ticket className="w-5 h-5 text-warm" />
                    Upcoming Shows
                  </h3>
                  {catalogArtist.upcoming_events.length > 3 && (
                    <button
                      onClick={() => setTab('events')}
                      className="text-sm text-accent hover:text-accent/80 flex items-center gap-1"
                    >
                      View all
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {catalogArtist.upcoming_events.slice(0, 3).map((event) => (
                    <div
                      key={event.id}
                      onClick={() => onNavigate('tickets')}
                      className="flex items-center gap-4 bg-white/5 border border-white/10 rounded-xl p-4 hover:bg-white/10 hover:border-accent/30 transition-all cursor-pointer group"
                    >
                      <div className="w-12 text-center flex-shrink-0">
                        <p className="text-lg font-bold text-accent">{new Date(event.event_date).getDate()}</p>
                        <p className="text-xs text-gray-400 uppercase">{new Date(event.event_date).toLocaleString('default', { month: 'short' })}</p>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-white font-medium truncate group-hover:text-accent transition-colors">{event.venue_name}</p>
                        <p className="text-xs text-gray-400">{event.venue_city}, {event.venue_state}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-gray-600 group-hover:text-accent transition-colors flex-shrink-0" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Similar artists preview */}
            {catalogArtist?.similar_artists?.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-purple-400" />
                    If You Like {displayArtist.name}
                  </h3>
                </div>
                <div className="flex gap-3 overflow-x-auto scrollbar-hide pb-2">
                  {catalogArtist.similar_artists.slice(0, 8).map((sim) => (
                    <div
                      key={sim.id}
                      onClick={() => onNavigate('catalogArtist', sim.id)}
                      className="flex-shrink-0 w-28 text-center cursor-pointer group"
                    >
                      <div className="w-28 h-28 rounded-full overflow-hidden mx-auto mb-2 border-2 border-white/10 group-hover:border-accent/50 transition-all shadow-lg">
                        <CoverImage
                          src={sim.image_url}
                          alt={sim.name}
                          variant="artist"
                          fallbackLabel={sim.name}
                          className="w-full h-full"
                        />
                      </div>
                      <p className="text-xs font-medium text-white truncate group-hover:text-accent transition-colors">{sim.name}</p>
                      {sim.primary_genre && <p className="text-xs text-gray-500 truncate">{sim.primary_genre}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ─── Discography Tab ─── */}
        {tab === 'discography' && (
          <div className="space-y-4">
            {/* iTunes discography (catalog) */}
            {discography.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                {discography.map((album, i) => (
                  <div key={i} className="group">
                    <div className="aspect-square rounded-xl overflow-hidden mb-3 shadow-xl shadow-black/30 border border-white/5 group-hover:border-accent/30 transition-all relative">
                      <CoverImage
                        src={album.artwork}
                        alt={album.name}
                        variant="album"
                        fallbackLabel={album.name}
                        className="w-full h-full"
                      />
                      {album.itunes_url && (
                        <a
                          href={album.itunes_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="absolute bottom-2 right-2 p-2 bg-black/60 rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-accent"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-white" />
                        </a>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-white truncate">{album.name}</p>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      {album.year && <span>{album.year}</span>}
                      {album.track_count && <span>· {album.track_count} tracks</span>}
                      {album.genre && <span>· {album.genre}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Personal albums (collection) */}
            {!isCatalogArtist && albums.length > 0 && (
              <div>
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-bold text-white">My Albums</h3>
                  <button
                    onClick={() => { setModalType('album'); setShowModal(true); }}
                    className="bg-accent hover:bg-accent/80 text-white text-sm font-medium py-2 px-4 rounded-lg flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" /> Add Album
                  </button>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                  {albums.map((album) => {
                    const isFlipped = flippedAlbums[album.id];
                    const tracks = albumTracks[album.id] || [];

                    return (
                      <div key={album.id} className="relative" style={{ perspective: '1000px' }}>
                        <div
                          className="relative aspect-square"
                          style={{
                            transformStyle: 'preserve-3d',
                            transition: 'transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)',
                            transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0)',
                          }}
                        >
                          {/* Front */}
                          <div
                            onClick={() => handleFlipAlbum(album.id)}
                            className="absolute inset-0 rounded-xl overflow-hidden cursor-pointer border border-white/10 hover:border-accent/30 transition-all group shadow-lg"
                            style={{ backfaceVisibility: 'hidden' }}
                          >
                            <CoverImage
                              src={album.coverUrl}
                              alt={album.title}
                              variant="album"
                              fallbackLabel={album.title}
                              className="w-full h-full"
                            />
                            <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/80 to-transparent">
                              <p className="text-sm font-semibold text-white truncate">{album.title}</p>
                              <p className="text-xs text-gray-400">{album.year} · {album.format}</p>
                            </div>
                            <div className="absolute top-2 right-2 p-1.5 bg-black/40 rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
                              <RotateCcw className="w-3 h-3 text-white/70" />
                            </div>
                          </div>

                          {/* Back — Tracklist */}
                          <div
                            className="absolute inset-0 bg-primary-light border border-accent/20 rounded-xl overflow-hidden"
                            style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
                          >
                            <div className="p-3 h-full flex flex-col">
                              <div className="flex items-center justify-between mb-2">
                                <h3 className="font-semibold text-accent text-xs truncate flex-1">{album.title}</h3>
                                <button
                                  onClick={(e) => { e.stopPropagation(); handleFlipAlbum(album.id); }}
                                  className="p-1 hover:bg-white/10 rounded text-gray-400"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="flex-1 overflow-y-auto space-y-0.5 text-xs">
                                {tracks.length === 0 ? (
                                  <div className="flex items-center justify-center h-full text-gray-600">
                                    <Music className="w-6 h-6 opacity-40" />
                                  </div>
                                ) : tracks.map((track) => (
                                  <div key={track.id} className="flex items-center gap-1.5 py-0.5 px-1 rounded hover:bg-white/5">
                                    <span className="text-gray-600 w-4 text-right flex-shrink-0">{track.track_number}</span>
                                    <span className="text-gray-300 flex-1 truncate">{track.title}</span>
                                    <span className="text-gray-600 flex-shrink-0">{formatDuration(track.duration_ms)}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ─── Events Tab ─── */}
        {tab === 'events' && (
          <div className="space-y-3">
            {(catalogArtist?.upcoming_events || []).map((event) => (
              <div
                key={event.id}
                onClick={() => onNavigate('tickets')}
                className="flex items-center gap-4 bg-white/5 border border-white/10 rounded-xl p-5 hover:bg-white/10 hover:border-accent/30 transition-all cursor-pointer group"
              >
                <div className="w-14 text-center flex-shrink-0 bg-accent/10 rounded-lg py-2">
                  <p className="text-xl font-bold text-accent">{new Date(event.event_date).getDate()}</p>
                  <p className="text-xs text-accent/70 uppercase">{new Date(event.event_date).toLocaleString('default', { month: 'short' })}</p>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-white font-semibold group-hover:text-accent transition-colors">{event.title}</p>
                  <p className="text-sm text-gray-400">{event.venue_name} · {event.venue_city}, {event.venue_state}</p>
                </div>
                <button className="px-4 py-2 bg-accent/20 text-accent rounded-lg text-sm font-medium hover:bg-accent/30 transition-colors flex-shrink-0">
                  Get Tickets
                </button>
              </div>
            ))}
          </div>
        )}

        {/* ─── Similar Artists Tab ─── */}
        {tab === 'similar' && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
            {(catalogArtist?.similar_artists || []).map((sim) => (
              <div
                key={sim.id}
                onClick={() => onNavigate('catalogArtist', sim.id)}
                className="text-center cursor-pointer group"
              >
                <div className="aspect-square rounded-2xl overflow-hidden mb-3 border-2 border-white/10 group-hover:border-accent/50 transition-all shadow-lg">
                  <CoverImage
                    src={sim.image_url}
                    alt={sim.name}
                    variant="artist"
                    fallbackLabel={sim.name}
                    className="w-full h-full"
                  />
                </div>
                <p className="text-sm font-semibold text-white group-hover:text-accent transition-colors truncate">{sim.name}</p>
                {sim.primary_genre && <p className="text-xs text-gray-500">{sim.primary_genre}</p>}
                {sim.similarity_score && (
                  <p className="text-xs text-accent/70 mt-1">{Math.round(sim.similarity_score * 100)}% match</p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* ─── Stories Tab ─── */}
        {tab === 'stories' && !isCatalogArtist && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                onClick={() => { setModalType('story'); setShowModal(true); }}
                className="bg-accent hover:bg-accent/80 text-white text-sm font-medium py-2 px-4 rounded-lg flex items-center gap-2"
              >
                <Plus className="w-4 h-4" /> Write Story
              </button>
            </div>
            {stories.map((story) => (
              <div key={story.id} className="bg-white/5 border border-white/10 rounded-xl p-5 hover:bg-white/10 transition-colors">
                <div className="flex items-start justify-between gap-4 mb-2">
                  <h3 className="font-semibold text-white">{story.title}</h3>
                  <span className={`text-xs px-2 py-1 rounded ${getCategoryColor(story.category)}`}>{story.category}</span>
                </div>
                <p className="text-gray-400 text-sm line-clamp-3">{story.content?.substring(0, 300)}</p>
                <p className="text-xs text-gray-600 mt-3">{formatDate(story.createdAt || story.created_at)}</p>
              </div>
            ))}
          </div>
        )}

        {/* ─── Concerts Tab ─── */}
        {tab === 'concerts' && !isCatalogArtist && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                onClick={() => { setModalType('concert'); setShowModal(true); }}
                className="bg-accent hover:bg-accent/80 text-white text-sm font-medium py-2 px-4 rounded-lg flex items-center gap-2"
              >
                <Plus className="w-4 h-4" /> Log Concert
              </button>
            </div>
            {concerts.map((concert) => (
              <div key={concert.id} className="bg-white/5 border border-white/10 rounded-xl p-5 hover:bg-white/10 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-white">{concert.venue}</h3>
                    <p className="text-sm text-gray-400">{concert.city}, {concert.state}</p>
                  </div>
                  <span className="text-sm text-accent">{formatDate(concert.concertDate || concert.concert_date)}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Notes (personal) */}
        {artist?.notes && (
          <div className="mt-6 bg-white/5 border border-white/10 rounded-xl p-5">
            <h3 className="font-semibold text-white mb-2">Notes</h3>
            <p className="text-gray-400 text-sm">{artist.notes}</p>
          </div>
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <FormModal
          modalType={modalType}
          artistId={artistId}
          formData={formData}
          setFormData={setFormData}
          isSubmitting={isSubmitting}
          setIsSubmitting={setIsSubmitting}
          onSubmit={async () => {
            try {
              setIsSubmitting(true);
              const endpoint = modalType === 'album' ? '/albums' : modalType === 'story' ? '/stories' : '/concerts';
              await post(endpoint, { artist_id: artistId, ...formData });
              setShowModal(false);
              setFormData({});
              fetchData();
            } catch (error) {
              console.error(`Failed to create ${modalType}:`, error);
            } finally {
              setIsSubmitting(false);
            }
          }}
          onClose={() => { setShowModal(false); setFormData({}); }}
        />
      )}
    </div>
  );
}

function FormModal({ modalType, formData, setFormData, isSubmitting, onSubmit, onClose }) {
  const handleInputChange = (field, value) => {
    setFormData({ ...formData, [field]: value });
  };

  const renderFormFields = () => {
    switch (modalType) {
      case 'album':
        return (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Album Title</label>
              <input
                type="text"
                placeholder="Album title"
                value={formData.title || ''}
                onChange={(e) => handleInputChange('title', e.target.value)}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Release Year</label>
              <input
                type="number"
                placeholder="2024"
                value={formData.release_year || ''}
                onChange={(e) => handleInputChange('release_year', e.target.value)}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Format</label>
              <select
                value={formData.format || ''}
                onChange={(e) => handleInputChange('format', e.target.value)}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent"
              >
                <option value="">Select format</option>
                <option value="vinyl">Vinyl</option>
                <option value="cd">CD</option>
                <option value="digital">Digital</option>
                <option value="cassette">Cassette</option>
              </select>
            </div>
          </div>
        );
      case 'story':
        return (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Title</label>
              <input
                type="text"
                placeholder="Story title"
                value={formData.title || ''}
                onChange={(e) => handleInputChange('title', e.target.value)}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Category</label>
              <select
                value={formData.category || ''}
                onChange={(e) => handleInputChange('category', e.target.value)}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent"
              >
                <option value="">Select category</option>
                <option value="discovery">Discovery</option>
                <option value="concert">Concert</option>
                <option value="memory">Memory</option>
                <option value="deep_cut">Deep Cut</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Content</label>
              <textarea
                placeholder="Tell your story..."
                value={formData.content || ''}
                onChange={(e) => handleInputChange('content', e.target.value)}
                rows={5}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
              />
            </div>
          </div>
        );
      case 'concert':
        return (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Venue</label>
              <input
                type="text"
                placeholder="Venue name"
                value={formData.venue || ''}
                onChange={(e) => handleInputChange('venue', e.target.value)}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">City</label>
                <input
                  type="text"
                  value={formData.city || ''}
                  onChange={(e) => handleInputChange('city', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">State</label>
                <input
                  type="text"
                  value={formData.state || ''}
                  onChange={(e) => handleInputChange('state', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Date</label>
              <input
                type="date"
                value={formData.concert_date || ''}
                onChange={(e) => handleInputChange('concert_date', e.target.value)}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Rating</label>
              <select
                value={formData.rating || ''}
                onChange={(e) => handleInputChange('rating', parseInt(e.target.value) || null)}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent"
              >
                <option value="">Rate it</option>
                {[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} star{n !== 1 ? 's' : ''}</option>)}
              </select>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <Modal onClose={onClose}>
      <h2 className="text-xl font-bold text-white mb-4">
        {modalType === 'album' ? 'Add Album' : modalType === 'story' ? 'Write Story' : 'Log Concert'}
      </h2>
      {renderFormFields()}
      <div className="flex justify-end gap-3 mt-6">
        <button onClick={onClose} className="px-4 py-2 bg-white/10 text-gray-300 rounded-lg hover:bg-white/20">
          Cancel
        </button>
        <button
          onClick={onSubmit}
          disabled={isSubmitting}
          className="px-4 py-2 bg-accent text-white rounded-lg hover:bg-accent/80 disabled:opacity-50 flex items-center gap-2"
        >
          {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          Save
        </button>
      </div>
    </Modal>
  );
}

export default ArtistDetail;

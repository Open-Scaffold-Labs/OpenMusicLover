import React, { useState, useEffect } from 'react';
import { ArrowLeft, Plus, Star, Music, RotateCcw, ExternalLink, Globe, Heart } from 'lucide-react';
import { get, post } from '../utils/api';
import { formatDate, getCategoryColor } from '../utils/formatters';
import Modal from '../components/Modal';
import CoverImage from '../components/CoverImage';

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
        // Catalog artist mode
        const catalogRes = await get(`/api/artist-catalog/${catalogArtistId}`);
        setCatalogArtist(catalogRes.data || catalogRes || null);
        setTab('about');
      } else if (artistId) {
        // Personal artist mode
        const [artistRes, albumsRes, storiesRes, concertsRes] = await Promise.all([
          get(`/artists/${artistId}`),
          get(`/albums?artistId=${artistId}`),
          get(`/stories?artistId=${artistId}`),
          get(`/concerts?artistId=${artistId}`),
        ]);

        setArtist(artistRes.data);
        setAlbums(albumsRes.data || []);
        setStories(storiesRes.data || []);
        setConcerts(concertsRes.data || []);
        setTab('personal');

        // Try to find matching catalog artist
        if (artistRes.data?.catalogArtistId) {
          try {
            const catRes = await get(`/api/artist-catalog/${artistRes.data.catalogArtistId}`);
            setCatalogArtist(catRes.data || catRes);
          } catch (err) {
            // Catalog artist not found, no worries
          }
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
    return <div className="p-6 text-center text-gray-400">Loading...</div>;
  }

  if (!artist && !catalogArtist) {
    return (
      <div className="p-6 text-center text-gray-400">
        Artist not found
      </div>
    );
  }

  const displayArtist = catalogArtist || artist;

  return (
    <div className="space-y-6">
      {/* Hero Section */}
      <div className="bg-gradient-to-r from-accent/20 to-purple-500/20 border-b border-white/10 p-6 rounded-lg">
        <div className="flex items-start gap-6">
          <button
            onClick={() => onNavigate(isCatalogArtist ? 'artists' : 'collection')}
            className="p-2 hover:bg-white/10 rounded transition-colors flex-shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1">
            <div className="flex gap-4 items-start">
              {displayArtist.image_url && (
                <div className="w-24 h-24 rounded-lg flex-shrink-0">
                  <CoverImage
                    src={displayArtist.image_url}
                    alt={displayArtist.name}
                    variant="artist"
                    fallbackLabel={displayArtist.name}
                    className="w-full h-full rounded-lg"
                  />
                </div>
              )}
              <div className="flex-1">
                <h1 className="text-4xl font-bold text-white mb-2">{displayArtist.name}</h1>
                <div className="flex flex-wrap gap-3 mb-3">
                  {displayArtist.primary_genre && (
                    <span className="text-sm bg-accent/20 text-accent px-3 py-1 rounded-full">
                      {displayArtist.primary_genre}
                    </span>
                  )}
                  {displayArtist.secondary_genre && (
                    <span className="text-sm bg-purple-500/20 text-purple-300 px-3 py-1 rounded-full">
                      {displayArtist.secondary_genre}
                    </span>
                  )}
                </div>
                {displayArtist.origin_city && (
                  <p className="text-gray-400 text-sm mb-3">
                    {displayArtist.origin_city}
                    {displayArtist.origin_country && `, ${displayArtist.origin_country}`}
                  </p>
                )}
                {displayArtist.years_active && (
                  <p className="text-gray-500 text-sm mb-4">{displayArtist.years_active}</p>
                )}
                {!isCatalogArtist && artist?.personalRating > 0 && (
                  <div className="flex items-center gap-1">
                    {[...Array(artist.personalRating)].map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-warm text-warm" />
                    ))}
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-2">
                {displayArtist.website_url && (
                  <a
                    href={displayArtist.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 bg-accent hover:bg-accent-dark text-white rounded-lg transition-colors flex items-center gap-2"
                  >
                    <Globe className="w-4 h-4" />
                    <span className="text-sm">Visit</span>
                  </a>
                )}
                {isCatalogArtist && (
                  <button
                    onClick={() => setInCollection(!inCollection)}
                    className={`p-2 rounded-lg transition-colors flex items-center gap-2 ${
                      inCollection
                        ? 'bg-warm text-white hover:bg-warm/80'
                        : 'bg-white/10 text-gray-300 hover:bg-white/20'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${inCollection ? 'fill-current' : ''}`} />
                    <span className="text-sm">{inCollection ? 'In Collection' : 'Add'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="p-6 space-y-6">
        {/* Tabs */}
        <div className="flex gap-2 border-b border-white/10 overflow-x-auto">
          {isCatalogArtist ? (
            <>
              <button
                onClick={() => setTab('about')}
                className={`py-3 px-4 font-medium border-b-2 transition-colors whitespace-nowrap ${
                  tab === 'about'
                    ? 'text-accent border-accent'
                    : 'text-gray-400 border-transparent hover:text-white'
                }`}
              >
                About
              </button>
              {catalogArtist?.upcoming_events && catalogArtist.upcoming_events.length > 0 && (
                <button
                  onClick={() => setTab('events')}
                  className={`py-3 px-4 font-medium border-b-2 transition-colors whitespace-nowrap ${
                    tab === 'events'
                      ? 'text-accent border-accent'
                      : 'text-gray-400 border-transparent hover:text-white'
                  }`}
                >
                  Events ({catalogArtist.upcoming_events.length})
                </button>
              )}
              {catalogArtist?.similar_artists && catalogArtist.similar_artists.length > 0 && (
                <button
                  onClick={() => setTab('similar')}
                  className={`py-3 px-4 font-medium border-b-2 transition-colors whitespace-nowrap ${
                    tab === 'similar'
                      ? 'text-accent border-accent'
                      : 'text-gray-400 border-transparent hover:text-white'
                  }`}
                >
                  Similar Artists ({catalogArtist.similar_artists.length})
                </button>
              )}
              {catalogArtist?.collector_count > 0 && (
                <button
                  onClick={() => setTab('community')}
                  className={`py-3 px-4 font-medium border-b-2 transition-colors whitespace-nowrap ${
                    tab === 'community'
                      ? 'text-accent border-accent'
                      : 'text-gray-400 border-transparent hover:text-white'
                  }`}
                >
                  Community
                </button>
              )}
              {artist && (
                <button
                  onClick={() => setTab('personal')}
                  className={`py-3 px-4 font-medium border-b-2 transition-colors whitespace-nowrap ${
                    tab === 'personal'
                      ? 'text-accent border-accent'
                      : 'text-gray-400 border-transparent hover:text-white'
                  }`}
                >
                  My Collection
                </button>
              )}
            </>
          ) : (
            <>
              <button
                onClick={() => setTab('albums')}
                className={`py-3 px-4 font-medium border-b-2 transition-colors ${
                  tab === 'albums'
                    ? 'text-accent border-accent'
                    : 'text-gray-400 border-transparent hover:text-white'
                }`}
              >
                Albums ({albums.length})
              </button>
              <button
                onClick={() => setTab('stories')}
                className={`py-3 px-4 font-medium border-b-2 transition-colors ${
                  tab === 'stories'
                    ? 'text-accent border-accent'
                    : 'text-gray-400 border-transparent hover:text-white'
                }`}
              >
                Stories ({stories.length})
              </button>
              <button
                onClick={() => setTab('concerts')}
                className={`py-3 px-4 font-medium border-b-2 transition-colors ${
                  tab === 'concerts'
                    ? 'text-accent border-accent'
                    : 'text-gray-400 border-transparent hover:text-white'
                }`}
              >
                Concerts ({concerts.length})
              </button>
            </>
          )}
        </div>

        {/* About Tab (Catalog) */}
        {isCatalogArtist && tab === 'about' && catalogArtist && (
          <div className="grid grid-cols-3 gap-8">
            <div className="col-span-2">
              {catalogArtist.bio && (
                <div>
                  <h3 className="text-xl font-bold text-white mb-3">Bio</h3>
                  <p className="text-gray-300 leading-relaxed">{catalogArtist.bio}</p>
                </div>
              )}
            </div>
            <div className="space-y-6">
              <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                <h4 className="font-semibold text-white mb-4">Quick Facts</h4>
                <div className="space-y-3 text-sm">
                  {catalogArtist.origin_city && (
                    <div>
                      <span className="text-gray-500">Origin</span>
                      <p className="text-white">{catalogArtist.origin_city}</p>
                    </div>
                  )}
                  {catalogArtist.years_active && (
                    <div>
                      <span className="text-gray-500">Active</span>
                      <p className="text-white">{catalogArtist.years_active}</p>
                    </div>
                  )}
                  {catalogArtist.genre_tags && catalogArtist.genre_tags.length > 0 && (
                    <div>
                      <span className="text-gray-500 block mb-1">Genres</span>
                      <div className="flex flex-wrap gap-1">
                        {catalogArtist.genre_tags.map((tag, i) => (
                          <span key={i} className="text-xs bg-accent/20 text-accent px-2 py-1 rounded">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {catalogArtist.avg_rating > 0 && (
                    <div>
                      <span className="text-gray-500">Rating</span>
                      <div className="flex items-center gap-1 mt-1">
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            className={`w-4 h-4 ${
                              i < Math.round(catalogArtist.avg_rating)
                                ? 'fill-warm text-warm'
                                : 'text-gray-600'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {(catalogArtist.collector_count > 0 ||
                catalogArtist.story_count > 0 ||
                catalogArtist.concert_count > 0) && (
                <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                  <h4 className="font-semibold text-white mb-4">In the Community</h4>
                  <div className="space-y-2 text-sm">
                    {catalogArtist.collector_count > 0 && (
                      <p className="text-gray-300">
                        <span className="text-accent font-bold">{catalogArtist.collector_count}</span> collectors
                      </p>
                    )}
                    {catalogArtist.story_count > 0 && (
                      <p className="text-gray-300">
                        <span className="text-accent font-bold">{catalogArtist.story_count}</span> stories
                      </p>
                    )}
                    {catalogArtist.concert_count > 0 && (
                      <p className="text-gray-300">
                        <span className="text-accent font-bold">{catalogArtist.concert_count}</span> concerts attended
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Events Tab (Catalog) */}
        {isCatalogArtist && tab === 'events' && catalogArtist?.upcoming_events && (
          <div className="space-y-3">
            {catalogArtist.upcoming_events.length === 0 ? (
              <div className="text-center py-12 text-gray-400">No upcoming shows</div>
            ) : (
              catalogArtist.upcoming_events.map((event) => (
                <div
                  key={event.id}
                  onClick={() => onNavigate('tickets')}
                  className="bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 hover:border-accent/50 transition-all cursor-pointer"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-semibold text-white">{event.title}</h3>
                      <p className="text-sm text-gray-400 mt-1">{event.venue_name}</p>
                    </div>
                    <span className="text-sm text-accent">{formatDate(event.event_date)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Similar Artists Tab (Catalog) */}
        {isCatalogArtist && tab === 'similar' && catalogArtist?.similar_artists && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {catalogArtist.similar_artists.map((similar) => (
              <div
                key={similar.id}
                onClick={() => onNavigate('catalogArtist', similar.id)}
                className="bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 hover:border-accent/50 transition-all cursor-pointer group"
              >
                {similar.image_url && (
                  <div className="w-full aspect-square rounded-lg mb-3 overflow-hidden">
                    <CoverImage
                      src={similar.image_url}
                      alt={similar.name}
                      variant="artist"
                      fallbackLabel={similar.name}
                      className="w-full h-full"
                    />
                  </div>
                )}
                <h3 className="font-semibold text-white group-hover:text-accent transition-colors">
                  {similar.name}
                </h3>
                {similar.similarity_score && (
                  <p className="text-xs text-gray-400 mt-1">
                    {Math.round(similar.similarity_score * 100)}% match
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Community Tab (Catalog) */}
        {isCatalogArtist && tab === 'community' && (
          <div className="space-y-4">
            {catalogArtist?.collector_count > 0 && (
              <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                <p className="text-white">
                  <span className="text-accent font-bold text-lg">{catalogArtist.collector_count}</span>
                  {' '}<span className="text-gray-400">people have this artist in their collection</span>
                </p>
              </div>
            )}
            {catalogArtist?.story_count > 0 && (
              <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                <p className="text-white">
                  <span className="text-accent font-bold text-lg">{catalogArtist.story_count}</span>
                  {' '}<span className="text-gray-400">stories written about this artist</span>
                </p>
              </div>
            )}
            {catalogArtist?.concert_count > 0 && (
              <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                <p className="text-white">
                  <span className="text-accent font-bold text-lg">{catalogArtist.concert_count}</span>
                  {' '}<span className="text-gray-400">concerts attended by collectors</span>
                </p>
              </div>
            )}
          </div>
        )}

        {/* Personal Albums Tab */}
        {!isCatalogArtist && tab === 'albums' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                onClick={() => {
                  setModalType('album');
                  setShowModal(true);
                }}
                className="bg-accent hover:bg-accent-dark text-white font-medium py-2 px-4 rounded-lg transition-colors flex items-center gap-2"
              >
                <Plus className="w-5 h-5" />
                Add Album
              </button>
            </div>

            {albums.length === 0 ? (
              <div className="text-center py-12 text-gray-400">
                No albums yet for this artist
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {albums.map((album) => {
                  const isFlipped = flippedAlbums[album.id];
                  const tracks = albumTracks[album.id] || [];

                  return (
                    <div
                      key={album.id}
                      className="relative h-[280px]"
                      style={{ perspective: '1000px' }}
                    >
                      <div
                        className="absolute inset-0"
                        style={{
                          transformStyle: 'preserve-3d',
                          transition: 'transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)',
                          transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0)',
                        }}
                      >
                        {/* FRONT */}
                        <div
                          onClick={() => handleFlipAlbum(album.id)}
                          className="absolute inset-0 bg-white/5 border border-white/10 rounded-lg overflow-hidden hover:bg-white/10 transition-colors cursor-pointer"
                          style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
                        >
                          <div className="w-full h-40 relative overflow-hidden">
                            <CoverImage
                              src={album.coverUrl}
                              alt={album.title}
                              variant="album"
                              fallbackLabel={album.title}
                              className="w-full h-full"
                            />
                            <div className="absolute bottom-2 right-2 bg-black/60 rounded-full p-1.5 z-10">
                              <RotateCcw className="w-3.5 h-3.5 text-white/70" />
                            </div>
                          </div>
                          <div className="p-4">
                            <h3 className="font-semibold text-white mb-1">{album.title}</h3>
                            <p className="text-sm text-gray-400 mb-3">{album.year}</p>
                            <span className="text-xs bg-warm/20 text-warm px-2 py-1 rounded">
                              {album.format}
                            </span>
                          </div>
                        </div>

                        {/* BACK — Tracklist */}
                        <div
                          className="absolute inset-0 bg-primary-light border border-accent/30 rounded-lg overflow-hidden"
                          style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
                        >
                          <div className="p-4 h-full flex flex-col">
                            <div className="flex items-center justify-between mb-3">
                              <h3 className="font-semibold text-accent text-sm truncate flex-1">{album.title}</h3>
                              <button
                                onClick={(e) => { e.stopPropagation(); handleFlipAlbum(album.id); }}
                                className="p-1.5 hover:bg-white/10 rounded transition-colors text-gray-400"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="flex-1 overflow-y-auto space-y-0.5">
                              {tracks.length === 0 ? (
                                <div className="flex flex-col items-center justify-center h-full text-gray-500">
                                  <Music className="w-8 h-8 mb-2 opacity-40" />
                                  <p className="text-sm">No tracks yet</p>
                                </div>
                              ) : (
                                tracks.map((track) => (
                                  <div key={track.id} className="flex items-center gap-2 py-1 px-1.5 rounded hover:bg-white/5 group">
                                    <span className="text-xs text-gray-600 w-5 text-right flex-shrink-0">{track.track_number}</span>
                                    <span className="text-sm text-gray-300 flex-1 truncate">{track.title}</span>
                                    {track.spotify_url && (
                                      <a
                                        href={track.spotify_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                        className="opacity-0 group-hover:opacity-100 transition-opacity text-green-500 hover:text-green-400 flex-shrink-0"
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" />
                                      </a>
                                    )}
                                    <span className="text-xs text-gray-600 flex-shrink-0">{formatDuration(track.duration_ms)}</span>
                                  </div>
                                ))
                              )}
                            </div>

                            {tracks.length > 0 && (
                              <div className="mt-2 pt-2 border-t border-white/10 flex justify-between text-xs text-gray-500">
                                <span>{tracks.length} tracks</span>
                                <span>{formatDuration(tracks.reduce((sum, t) => sum + (t.duration_ms || 0), 0))}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Personal Stories Tab */}
        {!isCatalogArtist && tab === 'stories' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                onClick={() => {
                  setModalType('story');
                  setShowModal(true);
                }}
                className="bg-accent hover:bg-accent-dark text-white font-medium py-2 px-4 rounded-lg transition-colors flex items-center gap-2"
              >
                <Plus className="w-5 h-5" />
                Write Story
              </button>
            </div>

            {stories.length === 0 ? (
              <div className="text-center py-12 text-gray-400">
                No stories yet for this artist
              </div>
            ) : (
              <div className="space-y-3">
                {stories.map((story) => (
                  <div
                    key={story.id}
                    className="bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4 mb-2">
                      <h3 className="font-semibold text-white">{story.title}</h3>
                      <span className={`text-xs px-2 py-1 rounded ${getCategoryColor(story.category)}`}>
                        {story.category}
                      </span>
                    </div>
                    <p className="text-gray-400 text-sm line-clamp-2">
                      {story.content?.substring(0, 200)}...
                    </p>
                    <p className="text-xs text-gray-600 mt-2">{formatDate(story.createdAt || story.created_at)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Personal Concerts Tab */}
        {!isCatalogArtist && tab === 'concerts' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                onClick={() => {
                  setModalType('concert');
                  setShowModal(true);
                }}
                className="bg-accent hover:bg-accent-dark text-white font-medium py-2 px-4 rounded-lg transition-colors flex items-center gap-2"
              >
                <Plus className="w-5 h-5" />
                Log Concert
              </button>
            </div>

            {concerts.length === 0 ? (
              <div className="text-center py-12 text-gray-400">
                No concerts logged yet for this artist
              </div>
            ) : (
              <div className="space-y-3">
                {concerts.map((concert) => (
                  <div
                    key={concert.id}
                    className="bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4 mb-2">
                      <div>
                        <h3 className="font-semibold text-white">{concert.venue}</h3>
                        <p className="text-sm text-gray-400">
                          {concert.city}, {concert.state}
                        </p>
                      </div>
                      <span className="text-sm text-gray-400">
                        {formatDate(concert.concertDate || concert.concert_date)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Notes Section (Personal) */}
        {artist?.notes && (
          <div className="bg-white/5 border border-white/10 rounded-lg p-4">
            <h3 className="font-semibold text-white mb-2">Notes</h3>
            <p className="text-gray-400">{artist.notes}</p>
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
              const endpoint = modalType === 'album' ? '/albums' :
                               modalType === 'story' ? '/stories' : '/concerts';
              const data = {
                artist_id: artistId,
                ...formData,
              };
              await post(endpoint, data);
              setShowModal(false);
              setFormData({});
              fetchData();
            } catch (error) {
              console.error(`Failed to create ${modalType}:`, error);
            } finally {
              setIsSubmitting(false);
            }
          }}
          onClose={() => {
            setShowModal(false);
            setFormData({});
          }}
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
          <>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Album Title
                </label>
                <input
                  type="text"
                  placeholder="Album title"
                  value={formData.title || ''}
                  onChange={(e) => handleInputChange('title', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Release Year
                </label>
                <input
                  type="number"
                  placeholder="2024"
                  value={formData.release_year || ''}
                  onChange={(e) => handleInputChange('release_year', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Format
                </label>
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

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Genre
                </label>
                <input
                  type="text"
                  placeholder="Genre"
                  value={formData.genre || ''}
                  onChange={(e) => handleInputChange('genre', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Label
                </label>
                <input
                  type="text"
                  placeholder="Record label"
                  value={formData.label || ''}
                  onChange={(e) => handleInputChange('label', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Personal Rating (1-5)
                </label>
                <input
                  type="number"
                  min="1"
                  max="5"
                  placeholder="5"
                  value={formData.personal_rating || ''}
                  onChange={(e) => handleInputChange('personal_rating', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
                />
              </div>
            </div>
          </>
        );

      case 'story':
        return (
          <>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Story Title
                </label>
                <input
                  type="text"
                  placeholder="Story title"
                  value={formData.title || ''}
                  onChange={(e) => handleInputChange('title', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Content
                </label>
                <textarea
                  placeholder="Tell your story..."
                  value={formData.content || ''}
                  onChange={(e) => handleInputChange('content', e.target.value)}
                  rows="4"
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent resize-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Category
                </label>
                <select
                  value={formData.category || ''}
                  onChange={(e) => handleInputChange('category', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent"
                >
                  <option value="">Select category</option>
                  <option value="discovery">Discovery</option>
                  <option value="live">Live</option>
                  <option value="people">People</option>
                  <option value="moments">Moments</option>
                  <option value="places">Places</option>
                </select>
              </div>
            </div>
          </>
        );

      case 'concert':
        return (
          <>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Venue
                </label>
                <input
                  type="text"
                  placeholder="Venue name"
                  value={formData.venue || ''}
                  onChange={(e) => handleInputChange('venue', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    placeholder="City"
                    value={formData.city || ''}
                    onChange={(e) => handleInputChange('city', e.target.value)}
                    className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    State
                  </label>
                  <input
                    type="text"
                    placeholder="State"
                    value={formData.state || ''}
                    onChange={(e) => handleInputChange('state', e.target.value)}
                    className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Concert Date
                </label>
                <input
                  type="date"
                  value={formData.concert_date || ''}
                  onChange={(e) => handleInputChange('concert_date', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Rating (1-5)
                </label>
                <input
                  type="number"
                  min="1"
                  max="5"
                  placeholder="5"
                  value={formData.rating || ''}
                  onChange={(e) => handleInputChange('rating', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Companions
                </label>
                <input
                  type="text"
                  placeholder="Who you went with"
                  value={formData.companions || ''}
                  onChange={(e) => handleInputChange('companions', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
                />
              </div>
            </div>
          </>
        );

      default:
        return null;
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-primary-light border border-white/10 rounded-lg p-6 max-w-md w-full max-h-[90vh] overflow-y-auto">
        <h2 className="text-xl font-bold text-white mb-4">
          Add {modalType.charAt(0).toUpperCase() + modalType.slice(1)}
        </h2>

        {renderFormFields()}

        <div className="flex gap-3 mt-6">
          <button
            onClick={onClose}
            disabled={isSubmitting}
            className="flex-1 px-4 py-2 border border-white/10 text-gray-300 rounded hover:bg-white/5 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={onSubmit}
            disabled={isSubmitting}
            className="flex-1 px-4 py-2 bg-accent hover:bg-accent-dark text-white rounded transition-colors disabled:opacity-50"
          >
            {isSubmitting ? 'Adding...' : 'Add'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ArtistDetail;

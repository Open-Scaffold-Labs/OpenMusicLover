import React, { useState, useEffect } from 'react';
import { ArrowLeft, Plus, Star, Music, RotateCcw, ExternalLink } from 'lucide-react';
import { get, post } from '../utils/api';
import { formatDate, getCategoryColor } from '../utils/formatters';
import Modal from '../components/Modal';

function ArtistDetail({ artistId, onNavigate }) {
  const [artist, setArtist] = useState(null);
  const [albums, setAlbums] = useState([]);
  const [stories, setStories] = useState([]);
  const [concerts, setConcerts] = useState([]);
  const [tab, setTab] = useState('albums');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState('album');
  const [formData, setFormData] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [flippedAlbums, setFlippedAlbums] = useState({});
  const [albumTracks, setAlbumTracks] = useState({});

  useEffect(() => {
    fetchData();
  }, [artistId]);

  const fetchData = async () => {
    try {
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

  if (!artist) {
    return (
      <div className="p-6 text-center text-gray-400">
        Artist not found
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-accent/20 to-accent-dark/20 border-b border-white/10 p-6">
        <div className="flex items-start gap-6">
          <button
            onClick={() => onNavigate('collection')}
            className="p-2 hover:bg-white/10 rounded transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1">
            <h1 className="text-4xl font-bold text-white mb-2">{artist.name}</h1>
            <p className="text-gray-400 mb-3">{artist.genre}</p>
            <div className="flex gap-4 items-center">
              <span className="text-sm text-gray-400">
                Discovered: {artist.discoveryYear}
              </span>
              {artist.personalRating > 0 && (
                <div className="flex items-center gap-1">
                  {[...Array(artist.personalRating)].map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-warm text-warm" />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="p-6 space-y-6">
        {/* Tabs */}
        <div className="flex gap-2 border-b border-white/10">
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
        </div>

        {/* Albums Tab */}
        {tab === 'albums' && (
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
                      className="relative"
                      style={{ perspective: '1000px', minHeight: '280px' }}
                    >
                      <div
                        style={{
                          transformStyle: 'preserve-3d',
                          transition: 'transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)',
                          transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0)',
                          position: 'relative',
                          width: '100%',
                          height: '100%',
                          minHeight: '280px',
                        }}
                      >
                        {/* FRONT */}
                        <div
                          onClick={() => handleFlipAlbum(album.id)}
                          className="absolute inset-0 bg-white/5 border border-white/10 rounded-lg overflow-hidden hover:bg-white/10 transition-colors cursor-pointer"
                          style={{ backfaceVisibility: 'hidden' }}
                        >
                          <div className="w-full h-40 bg-gradient-to-br from-accent to-accent-dark flex items-center justify-center relative">
                            {album.cover_url ? (
                              <img src={album.cover_url} alt={album.title} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-white text-sm font-semibold text-center px-4">
                                {album.title}
                              </span>
                            )}
                            <div className="absolute bottom-2 right-2 bg-black/60 rounded-full p-1.5">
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
                          style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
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

        {/* Stories Tab */}
        {tab === 'stories' && (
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
                    <p className="text-xs text-gray-600 mt-2">{formatDate(story.createdAt)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Concerts Tab */}
        {tab === 'concerts' && (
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
                        {formatDate(concert.date)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Notes Section */}
        {artist.notes && (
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

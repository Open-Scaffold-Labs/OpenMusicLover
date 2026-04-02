import React, { useState, useEffect } from 'react';
import { Plus, Search, LayoutGrid, List, RotateCcw, Pencil, Trash2 } from 'lucide-react';
import { get, post, put, del } from '../utils/api';
import { formatDate, getFormatLabel } from '../utils/formatters';
import Modal from '../components/Modal';

// Flip card styles injected once
const flipStyles = `
  .flip-card { perspective: 1000px; cursor: pointer; }
  .flip-card-inner {
    position: relative; width: 100%; height: 100%;
    transition: transform 0.6s cubic-bezier(0.4, 0, 0.2, 1);
    transform-style: preserve-3d;
  }
  .flip-card.flipped .flip-card-inner { transform: rotateY(180deg); }
  .flip-card-front, .flip-card-back {
    position: absolute; top: 0; left: 0; width: 100%; height: 100%;
    backface-visibility: hidden; -webkit-backface-visibility: hidden;
    border-radius: 0.5rem; overflow: hidden;
  }
  .flip-card-back { transform: rotateY(180deg); }
`;

function Collection({ onSelectArtist }) {
  const [tab, setTab] = useState('artists');
  const [viewMode, setViewMode] = useState('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('alphabetical');
  const [artists, setArtists] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState('create');
  const [flippedCards, setFlippedCards] = useState({});
  const [editingId, setEditingId] = useState(null);

  const toggleFlip = (id) => {
    setFlippedCards((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const [formData, setFormData] = useState({
    name: '',
    genre: '',
    discoveryYear: new Date().getFullYear(),
    personalRating: 0,
    imageUrl: '',
    notes: '',
    title: '',
    artistId: '',
    year: new Date().getFullYear(),
    format: 'vinyl',
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [artistsRes, albumsRes] = await Promise.all([
        get('/artists'),
        get('/albums'),
      ]);
      setArtists(artistsRes.data || []);
      setAlbums(albumsRes.data || []);
    } catch (error) {
      console.error('Failed to fetch collection:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddArtist = async () => {
    try {
      if (modalMode === 'edit') {
        await put(`/artists/${editingId}`, {
          name: formData.name,
          genre: formData.genre,
          discoveryYear: parseInt(formData.discoveryYear),
          personalRating: parseInt(formData.personalRating),
          imageUrl: formData.imageUrl,
          notes: formData.notes,
        });
      } else {
        await post('/artists', {
          name: formData.name,
          genre: formData.genre,
          discoveryYear: parseInt(formData.discoveryYear),
          personalRating: parseInt(formData.personalRating),
          imageUrl: formData.imageUrl,
          notes: formData.notes,
        });
      }
      await fetchData();
      setShowModal(false);
      resetForm();
      setEditingId(null);
    } catch (error) {
      console.error('Failed to save artist:', error);
    }
  };

  const handleAddAlbum = async () => {
    try {
      if (modalMode === 'edit') {
        await put(`/albums/${editingId}`, {
          title: formData.title,
          artistId: parseInt(formData.artistId),
          year: parseInt(formData.year),
          format: formData.format,
        });
      } else {
        await post('/albums', {
          title: formData.title,
          artistId: parseInt(formData.artistId),
          year: parseInt(formData.year),
          format: formData.format,
        });
      }
      await fetchData();
      setShowModal(false);
      resetForm();
      setEditingId(null);
    } catch (error) {
      console.error('Failed to save album:', error);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      genre: '',
      discoveryYear: new Date().getFullYear(),
      personalRating: 0,
      imageUrl: '',
      notes: '',
      title: '',
      artistId: '',
      year: new Date().getFullYear(),
      format: 'vinyl',
    });
    setEditingId(null);
    setModalMode('create');
  };

  const handleEditArtist = (e, artist) => {
    e.stopPropagation();
    setModalMode('edit');
    setEditingId(artist.id);
    setFormData({
      name: artist.name,
      genre: artist.genre,
      discoveryYear: artist.discoveryYear,
      personalRating: artist.personalRating,
      imageUrl: artist.imageUrl,
      notes: artist.notes,
      title: '',
      artistId: '',
      year: new Date().getFullYear(),
      format: 'vinyl',
    });
    setShowModal(true);
  };

  const handleDeleteArtist = async (e, id) => {
    e.stopPropagation();
    if (window.confirm('Are you sure you want to delete this artist?')) {
      try {
        await del(`/artists/${id}`);
        await fetchData();
      } catch (error) {
        console.error('Failed to delete artist:', error);
      }
    }
  };

  const handleEditAlbum = (e, album) => {
    e.stopPropagation();
    setModalMode('edit');
    setEditingId(album.id);
    setFormData({
      name: '',
      genre: '',
      discoveryYear: new Date().getFullYear(),
      personalRating: 0,
      imageUrl: '',
      notes: '',
      title: album.title,
      artistId: album.artistId,
      year: album.year,
      format: album.format,
    });
    setShowModal(true);
  };

  const handleDeleteAlbum = async (e, id) => {
    e.stopPropagation();
    if (window.confirm('Are you sure you want to delete this album?')) {
      try {
        await del(`/albums/${id}`);
        await fetchData();
      } catch (error) {
        console.error('Failed to delete album:', error);
      }
    }
  };

  const filteredArtists = artists.filter((a) =>
    a.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredAlbums = albums.filter((a) =>
    a.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const sortedAlbums = [...filteredAlbums].sort((a, b) => {
    if (sortBy === 'year') {
      return b.year - a.year;
    } else if (sortBy === 'autobiographical') {
      return b.autobiographical - a.autobiographical;
    }
    return a.title.localeCompare(b.title);
  });

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-4xl font-bold text-white">Your Collection</h1>
          <p className="text-gray-400 mt-1">
            {tab === 'artists' ? `${filteredArtists.length} artists` : `${filteredAlbums.length} albums`}
          </p>
        </div>
        <button
          onClick={() => {
            setModalMode('create');
            resetForm();
            setShowModal(true);
          }}
          className="bg-accent hover:bg-accent-dark text-white font-medium py-2 px-4 rounded-lg transition-colors flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          Add {tab === 'artists' ? 'Artist' : 'Album'}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-white/10">
        <button
          onClick={() => setTab('artists')}
          className={`py-3 px-4 font-medium border-b-2 transition-colors ${
            tab === 'artists'
              ? 'text-accent border-accent'
              : 'text-gray-400 border-transparent hover:text-white'
          }`}
        >
          Artists
        </button>
        <button
          onClick={() => setTab('albums')}
          className={`py-3 px-4 font-medium border-b-2 transition-colors ${
            tab === 'albums'
              ? 'text-accent border-accent'
              : 'text-gray-400 border-transparent hover:text-white'
          }`}
        >
          Albums
        </button>
      </div>

      {/* Controls */}
      <div className="flex gap-4 items-center">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-3 w-5 h-5 text-gray-500" />
          <input
            type="text"
            placeholder={`Search ${tab}...`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
          />
        </div>

        {tab === 'albums' && (
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:border-accent transition-colors"
          >
            <option value="alphabetical">Alphabetical</option>
            <option value="year">By Year</option>
            <option value="autobiographical">Autobiographical</option>
          </select>
        )}

        <div className="flex gap-1">
          <button
            onClick={() => setViewMode('grid')}
            className={`p-2 rounded transition-colors ${
              viewMode === 'grid'
                ? 'bg-accent text-white'
                : 'text-gray-400 hover:bg-white/10'
            }`}
          >
            <LayoutGrid className="w-5 h-5" />
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`p-2 rounded transition-colors ${
              viewMode === 'list'
                ? 'bg-accent text-white'
                : 'text-gray-400 hover:bg-white/10'
            }`}
          >
            <List className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : tab === 'artists' ? (
        <div className={viewMode === 'grid' ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4' : 'space-y-3'}>
          {filteredArtists.map((artist) => (
            <div
              key={artist.id}
              onClick={() => onSelectArtist('artistDetail', artist.id)}
              className="bg-white/5 border border-white/10 rounded-lg overflow-hidden hover:bg-white/10 transition-colors cursor-pointer"
            >
              {viewMode === 'grid' ? (
                <>
                  {artist.imageUrl && (
                    <img
                      src={artist.imageUrl}
                      alt={artist.name}
                      className="w-full h-40 object-cover"
                    />
                  )}
                  <div className="p-4">
                    <h3 className="font-semibold text-white mb-1">{artist.name}</h3>
                    <p className="text-sm text-gray-400 mb-2">{artist.genre}</p>
                    <div className="flex gap-2 mb-3">
                      <span className="text-xs bg-accent/20 text-accent px-2 py-1 rounded">
                        Discovered {artist.discoveryYear}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={(e) => handleEditArtist(e, artist)}
                        className="flex-1 flex items-center justify-center gap-1 bg-accent/20 hover:bg-accent/30 text-accent px-2 py-1.5 rounded text-sm transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                        Edit
                      </button>
                      <button
                        onClick={(e) => handleDeleteArtist(e, artist.id)}
                        className="flex-1 flex items-center justify-center gap-1 bg-red-500/20 hover:bg-red-500/30 text-red-400 px-2 py-1.5 rounded text-sm transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="p-4 flex items-center justify-between">
                  <div className="flex-1">
                    <h3 className="font-semibold text-white">{artist.name}</h3>
                    <p className="text-sm text-gray-400">{artist.genre}</p>
                  </div>
                  <span className="text-sm text-gray-500 mr-4">{artist.discoveryYear}</span>
                  <div className="flex gap-2 flex-shrink-0">
                    <button
                      onClick={(e) => handleEditArtist(e, artist)}
                      className="p-1.5 rounded hover:bg-accent/20 text-accent transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={(e) => handleDeleteArtist(e, artist.id)}
                      className="p-1.5 rounded hover:bg-red-500/20 text-red-400 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <>
          <style>{flipStyles}</style>
          <div className={viewMode === 'grid' ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4' : 'space-y-3'}>
            {sortedAlbums.map((album) => {
              const artist = artists.find((a) => a.id === album.artistId);
              return viewMode === 'grid' ? (
                <div
                  key={album.id}
                  className={`flip-card${flippedCards[album.id] ? ' flipped' : ''}`}
                  onClick={() => toggleFlip(album.id)}
                  style={{ height: '320px' }}
                >
                  <div className="flip-card-inner">
                    {/* FRONT — Album Cover */}
                    <div className="flip-card-front bg-white/5 border border-white/10">
                      <div className="w-full h-48 relative overflow-hidden">
                        {album.coverUrl ? (
                          <img
                            src={album.coverUrl}
                            alt={album.title}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-accent to-accent-dark flex items-center justify-center">
                            <span className="text-white text-sm font-semibold text-center px-4">
                              {album.title}
                            </span>
                          </div>
                        )}
                        <div className="absolute top-2 right-2 bg-black/50 backdrop-blur-sm rounded-full p-1.5">
                          <RotateCcw className="w-3.5 h-3.5 text-white/70" />
                        </div>
                      </div>
                      <div className="p-4">
                        <h3 className="font-semibold text-white mb-1">{album.title}</h3>
                        <p className="text-sm text-gray-400 mb-2">{artist?.name}</p>
                        <div className="flex gap-2 mb-3">
                          <span className="text-xs bg-accent/20 text-accent px-2 py-1 rounded">
                            {album.year}
                          </span>
                          <span className="text-xs bg-warm/20 text-warm px-2 py-1 rounded">
                            {getFormatLabel(album.format)}
                          </span>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={(e) => handleEditAlbum(e, album)}
                            className="flex-1 flex items-center justify-center gap-1 bg-accent/20 hover:bg-accent/30 text-accent px-2 py-1.5 rounded text-sm transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                            Edit
                          </button>
                          <button
                            onClick={(e) => handleDeleteAlbum(e, album.id)}
                            className="flex-1 flex items-center justify-center gap-1 bg-red-500/20 hover:bg-red-500/30 text-red-400 px-2 py-1.5 rounded text-sm transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                    {/* BACK — Back cover image or details fallback */}
                    <div className="flip-card-back border border-white/10">
                      {album.backCoverUrl ? (
                        <div className="w-full h-full relative">
                          <img
                            src={album.backCoverUrl}
                            alt={`${album.title} — back cover`}
                            className="w-full h-full object-cover rounded-lg"
                            loading="lazy"
                          />
                          <div className="absolute top-2 right-2 bg-black/50 backdrop-blur-sm rounded-full p-1.5">
                            <RotateCcw className="w-3.5 h-3.5 text-white/70" />
                          </div>
                          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-3 rounded-b-lg">
                            <p className="text-white text-sm font-semibold">{album.title}</p>
                            <p className="text-gray-300 text-xs">{artist?.name} · {album.year} · {getFormatLabel(album.format)}</p>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-primary-light h-full p-5 flex flex-col">
                          <div className="flex items-center justify-between mb-4">
                            <h3 className="font-bold text-white text-lg leading-tight flex-1 mr-2">{album.title}</h3>
                            <RotateCcw className="w-4 h-4 text-gray-500 flex-shrink-0" />
                          </div>
                          <div className="space-y-3 flex-1">
                            <div>
                              <span className="text-xs text-gray-500 uppercase tracking-wider">Artist</span>
                              <p className="text-white font-medium">{artist?.name}</p>
                            </div>
                            <div className="flex gap-6">
                              <div>
                                <span className="text-xs text-gray-500 uppercase tracking-wider">Year</span>
                                <p className="text-white">{album.year}</p>
                              </div>
                              <div>
                                <span className="text-xs text-gray-500 uppercase tracking-wider">Format</span>
                                <p className="text-white">{getFormatLabel(album.format)}</p>
                              </div>
                              {album.personalRating > 0 && (
                                <div>
                                  <span className="text-xs text-gray-500 uppercase tracking-wider">Rating</span>
                                  <p className="text-warm">{'★'.repeat(album.personalRating)}{'☆'.repeat(5 - album.personalRating)}</p>
                                </div>
                              )}
                            </div>
                            {album.genre && (
                              <div>
                                <span className="text-xs text-gray-500 uppercase tracking-wider">Genre</span>
                                <p className="text-gray-300">{album.genre}</p>
                              </div>
                            )}
                            {album.label && (
                              <div>
                                <span className="text-xs text-gray-500 uppercase tracking-wider">Label</span>
                                <p className="text-gray-300">{album.label}</p>
                              </div>
                            )}
                          </div>
                          <div className="mt-3 pt-3 border-t border-white/10 text-center">
                            <span className="text-xs text-gray-500">No back cover available</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  key={album.id}
                  className="bg-white/5 border border-white/10 rounded-lg overflow-hidden hover:bg-white/10 transition-colors"
                >
                  <div className="p-4 flex items-center gap-4">
                    {album.coverUrl ? (
                      <img
                        src={album.coverUrl}
                        alt={album.title}
                        className="w-12 h-12 rounded object-cover flex-shrink-0"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded bg-gradient-to-br from-accent to-accent-dark flex-shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-white truncate">{album.title}</h3>
                      <p className="text-sm text-gray-400">{artist?.name}</p>
                    </div>
                    <div className="flex gap-2 text-sm text-gray-400 flex-shrink-0 mr-4">
                      <span>{album.year}</span>
                      <span>{getFormatLabel(album.format)}</span>
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      <button
                        onClick={(e) => handleEditAlbum(e, album)}
                        className="p-1.5 rounded hover:bg-accent/20 text-accent transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={(e) => handleDeleteAlbum(e, album.id)}
                        className="p-1.5 rounded hover:bg-red-500/20 text-red-400 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Modal */}
      <Modal isOpen={showModal} onClose={() => { setShowModal(false); resetForm(); }}>
        <div className="space-y-4">
          <h2 className="text-2xl font-bold text-white">
            {modalMode === 'edit'
              ? (tab === 'artists' ? 'Edit Artist' : 'Edit Album')
              : (tab === 'artists' ? 'Add Artist' : 'Add Album')
            }
          </h2>

          {tab === 'artists' ? (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Artist Name
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
                  placeholder="Artist name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Genre
                </label>
                <input
                  type="text"
                  value={formData.genre}
                  onChange={(e) => setFormData({ ...formData, genre: e.target.value })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
                  placeholder="e.g., Jazz, Rock, Electronic"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    Discovery Year
                  </label>
                  <input
                    type="number"
                    value={formData.discoveryYear}
                    onChange={(e) => setFormData({ ...formData, discoveryYear: e.target.value })}
                    className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    Rating (1-5)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="5"
                    value={formData.personalRating}
                    onChange={(e) => setFormData({ ...formData, personalRating: e.target.value })}
                    className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Image URL
                </label>
                <input
                  type="text"
                  value={formData.imageUrl}
                  onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
                  placeholder="https://..."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Notes
                </label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
                  placeholder="Personal notes..."
                  rows="3"
                />
              </div>

              <button
                onClick={handleAddArtist}
                className="w-full bg-accent hover:bg-accent-dark text-white font-medium py-2 rounded transition-colors"
              >
                {modalMode === 'edit' ? 'Update Artist' : 'Add Artist'}
              </button>
            </>
          ) : (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Album Title
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
                  placeholder="Album title"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Artist
                </label>
                <select
                  value={formData.artistId}
                  onChange={(e) => setFormData({ ...formData, artistId: e.target.value })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent transition-colors"
                >
                  <option value="">Select an artist</option>
                  {artists.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    Year
                  </label>
                  <input
                    type="number"
                    value={formData.year}
                    onChange={(e) => setFormData({ ...formData, year: e.target.value })}
                    className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    Format
                  </label>
                  <select
                    value={formData.format}
                    onChange={(e) => setFormData({ ...formData, format: e.target.value })}
                    className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent transition-colors"
                  >
                    <option value="vinyl">Vinyl</option>
                    <option value="cd">CD</option>
                    <option value="cassette">Cassette</option>
                    <option value="digital">Digital</option>
                  </select>
                </div>
              </div>

              <button
                onClick={handleAddAlbum}
                className="w-full bg-accent hover:bg-accent-dark text-white font-medium py-2 rounded transition-colors"
              >
                {modalMode === 'edit' ? 'Update Album' : 'Add Album'}
              </button>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}

export default Collection;

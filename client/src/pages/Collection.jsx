import React, { useState, useEffect } from 'react';
import { Plus, Search, LayoutGrid, List, Music, RotateCcw, ExternalLink, Heart, Loader2, Download, FileText } from 'lucide-react';
import { get, post, put, del, getToken } from '../utils/api';
import { formatDate, getFormatLabel } from '../utils/formatters';
import Modal from '../components/Modal';
import CoverImage from '../components/CoverImage';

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
  const [flippedAlbums, setFlippedAlbums] = useState({});
  const [albumTracks, setAlbumTracks] = useState({});
  const [showTrackModal, setShowTrackModal] = useState(null);
  const [importAllProgress, setImportAllProgress] = useState(null); // { current, total, currentAlbum }
  const [exporting, setExporting] = useState(false);
  const [showRecentOnly, setShowRecentOnly] = useState(false); // Filter for recently added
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
      setArtists(Array.isArray(artistsRes) ? artistsRes : (artistsRes?.data || []));
      setAlbums(Array.isArray(albumsRes) ? albumsRes : (albumsRes?.data || []));
    } catch (error) {
      console.error('Failed to fetch collection:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddArtist = async () => {
    try {
      await post('/artists', {
        name: formData.name,
        genre: formData.genre,
        discoveryYear: parseInt(formData.discoveryYear),
        personalRating: parseInt(formData.personalRating),
        imageUrl: formData.imageUrl,
        notes: formData.notes,
      });
      await fetchData();
      setShowModal(false);
      resetForm();
    } catch (error) {
      console.error('Failed to add artist:', error);
    }
  };

  const handleAddAlbum = async () => {
    try {
      await post('/albums', {
        title: formData.title,
        artistId: parseInt(formData.artistId),
        year: parseInt(formData.year),
        format: formData.format,
      });
      await fetchData();
      setShowModal(false);
      resetForm();
    } catch (error) {
      console.error('Failed to add album:', error);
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
  };

  const handleFlipAlbum = async (albumId) => {
    const isCurrentlyFlipped = flippedAlbums[albumId];
    setFlippedAlbums((prev) => ({ ...prev, [albumId]: !prev[albumId] }));

    // Fetch tracks if we haven't yet
    if (!isCurrentlyFlipped && !albumTracks[albumId]) {
      try {
        const res = await get(`/tracks?album_id=${albumId}`);
        setAlbumTracks((prev) => ({ ...prev, [albumId]: res.data || [] }));
      } catch (err) {
        console.error('Failed to fetch tracks:', err);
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

  const handleImportAll = async () => {
    // Find albums that don't have tracks loaded yet
    const albumsToImport = albums.filter((alb) => {
      const existing = albumTracks[alb.id];
      return !existing || existing.length === 0;
    });

    if (albumsToImport.length === 0) {
      setImportAllProgress({ current: 0, total: 0, currentAlbum: 'All albums already have tracks!' });
      setTimeout(() => setImportAllProgress(null), 3000);
      return;
    }

    setImportAllProgress({ current: 0, total: albumsToImport.length, currentAlbum: 'Starting...' });

    for (let i = 0; i < albumsToImport.length; i++) {
      const alb = albumsToImport[i];
      const artist = artists.find((a) => a.id === alb.artistId);
      const searchTerm = `${artist?.name || ''} ${alb.title}`;
      setImportAllProgress({ current: i + 1, total: albumsToImport.length, currentAlbum: alb.title });

      try {
        // Search Apple Music
        const searchRes = await get(`/tracks/apple/search?q=${encodeURIComponent(searchTerm)}`);
        const results = searchRes.data || searchRes || [];
        if (results.length > 0) {
          const collectionId = results[0].collection_id;
          // Get tracks
          const albumRes = await get(`/tracks/apple/album/${collectionId}`);
          const data = albumRes.tracks ? albumRes : albumRes.data;
          if (data && data.tracks && data.tracks.length > 0) {
            await post('/tracks/bulk', { album_id: alb.id, tracks: data.tracks });
            setAlbumTracks((prev) => ({ ...prev, [alb.id]: data.tracks }));
            // Update cover art too
            if (data.cover_url) {
              try { await put(`/albums/${alb.id}`, { cover_url: data.cover_url }); } catch (e) { /* non-critical */ }
            }
          }
        }
      } catch (err) {
        console.error(`Failed to import tracks for ${alb.title}:`, err);
      }

      // Small delay to avoid rate limiting
      await new Promise((r) => setTimeout(r, 500));
    }

    setImportAllProgress({ current: albumsToImport.length, total: albumsToImport.length, currentAlbum: 'Done!' });
    // Refresh albums to pick up new cover art
    fetchData();
    setTimeout(() => setImportAllProgress(null), 3000);
  };

  // Calculate collection stats
  const calculateStats = () => {
    const genres = artists.map(a => a.genre).filter(g => g);
    const genreCount = {};
    genres.forEach(g => { genreCount[g] = (genreCount[g] || 0) + 1; });
    const topGenre = Object.keys(genreCount).reduce((a, b) => genreCount[a] > genreCount[b] ? a : b, null);

    const discoveryYears = artists.map(a => a.discoveryYear).filter(y => y);
    const earliestYear = discoveryYears.length > 0 ? Math.min(...discoveryYears) : null;
    const latestYear = discoveryYears.length > 0 ? Math.max(...discoveryYears) : null;

    return {
      totalArtists: artists.length,
      totalAlbums: albums.length,
      topGenre,
      earliestYear,
      latestYear,
    };
  };

  // Filter artists for "Recently Added" (last 30 days)
  const getRecentlyAddedArtists = () => {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    return artists.filter(a => a.createdAt && new Date(a.createdAt) >= thirtyDaysAgo);
  };

  const filteredArtists = artists.filter((a) => {
    const matchesSearch = a.name.toLowerCase().includes(searchQuery.toLowerCase());
    if (showRecentOnly) {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const isRecent = a.createdAt && new Date(a.createdAt) >= thirtyDaysAgo;
      return matchesSearch && isRecent;
    }
    return matchesSearch;
  });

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

  const handleExport = async (format) => {
    setExporting(true);
    try {
      const data = await get(`/exports/collection?format=${format}`);
      if (format === 'csv') {
        // CSV comes as string — trigger download
        const blob = new Blob([typeof data === 'string' ? data : JSON.stringify(data)], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `rizzona-collection-${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        // JSON — download as file
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `rizzona-collection-${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('Export failed:', err);
      alert('Export failed. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const stats = calculateStats();
  const recentlyAdded = getRecentlyAddedArtists();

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
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleExport('csv')}
            disabled={exporting}
            className="bg-white/5 hover:bg-white/10 text-gray-300 font-medium py-2 px-3 rounded-lg transition-colors flex items-center gap-1.5 text-sm border border-white/10"
            title="Export as CSV"
          >
            <Download className="w-4 h-4" />
            CSV
          </button>
          <button
            onClick={() => handleExport('json')}
            disabled={exporting}
            className="bg-white/5 hover:bg-white/10 text-gray-300 font-medium py-2 px-3 rounded-lg transition-colors flex items-center gap-1.5 text-sm border border-white/10"
            title="Export as JSON"
          >
            <FileText className="w-4 h-4" />
            JSON
          </button>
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
      </div>

      {/* Collection Stats */}
      {!loading && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="bg-white/5 border border-white/10 rounded-lg p-3">
            <p className="text-xs text-gray-400 uppercase">Artists</p>
            <p className="text-2xl font-bold text-white">{stats.totalArtists}</p>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-lg p-3">
            <p className="text-xs text-gray-400 uppercase">Albums</p>
            <p className="text-2xl font-bold text-white">{stats.totalAlbums}</p>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-lg p-3">
            <p className="text-xs text-gray-400 uppercase">Top Genre</p>
            <p className="text-lg font-bold text-accent truncate">{stats.topGenre || '—'}</p>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-lg p-3">
            <p className="text-xs text-gray-400 uppercase">Earliest</p>
            <p className="text-2xl font-bold text-white">{stats.earliestYear || '—'}</p>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-lg p-3">
            <p className="text-xs text-gray-400 uppercase">Latest</p>
            <p className="text-2xl font-bold text-white">{stats.latestYear || '—'}</p>
          </div>
        </div>
      )}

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
      <div className="flex gap-4 items-center flex-wrap">
        <div className="flex-1 relative min-w-[250px]">
          <Search className="absolute left-3 top-3 w-5 h-5 text-gray-500" />
          <input
            type="text"
            placeholder={`Search ${tab}...`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
          />
        </div>

        {/* Recently Added Filter (Artists only) */}
        {tab === 'artists' && (
          <button
            onClick={() => setShowRecentOnly(!showRecentOnly)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              showRecentOnly
                ? 'bg-accent text-white'
                : 'bg-white/5 border border-white/10 text-gray-300 hover:bg-white/10'
            }`}
          >
            Recently Added ({recentlyAdded.length})
          </button>
        )}

        {tab === 'albums' && (
          <div className="flex gap-2 items-center">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:border-accent transition-colors"
            >
              <option value="alphabetical">Alphabetical</option>
              <option value="year">By Year</option>
              <option value="autobiographical">Autobiographical</option>
            </select>
            <button
              onClick={handleImportAll}
              disabled={!!importAllProgress}
              className="px-4 py-2 bg-gradient-to-r from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 disabled:opacity-50 text-white text-sm rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap"
            >
              <Music className="w-4 h-4" />
              Import All
            </button>
          </div>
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

      {/* Import All progress bar */}
      {importAllProgress && (
        <div className="bg-white/5 border border-pink-500/30 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-white font-medium">
              Importing tracklists from Apple Music...
            </span>
            <span className="text-sm text-gray-400">
              {importAllProgress.current} / {importAllProgress.total}
            </span>
          </div>
          <div className="w-full bg-white/10 rounded-full h-2 mb-2">
            <div
              className="bg-gradient-to-r from-pink-500 to-red-500 h-2 rounded-full transition-all duration-300"
              style={{ width: importAllProgress.total > 0 ? `${(importAllProgress.current / importAllProgress.total) * 100}%` : '0%' }}
            />
          </div>
          <p className="text-xs text-gray-400 truncate">{importAllProgress.currentAlbum}</p>
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : tab === 'artists' ? (
        <>
          {filteredArtists.length === 0 ? (
            <div className="text-center py-12">
              <Music className="w-12 h-12 mx-auto mb-4 text-gray-600" />
              <p className="text-gray-400 mb-2">No artists match your search</p>
              {showRecentOnly && (
                <button
                  onClick={() => setShowRecentOnly(false)}
                  className="text-sm text-accent hover:text-accent-dark transition-colors mt-2"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className={viewMode === 'grid' ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4' : 'space-y-3'}>
              {filteredArtists.map((artist) => (
                <div
                  key={artist.id}
                  onClick={() => onSelectArtist('artistDetail', artist.id)}
                  className="bg-white/5 border border-white/10 rounded-lg overflow-hidden hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {viewMode === 'grid' ? (
                    <>
                      <CoverImage
                        src={artist.imageUrl}
                        alt={artist.name}
                        variant="artist"
                        fallbackLabel={artist.name}
                        className="w-full h-40"
                      />
                      <div className="p-4">
                        <h3 className="font-semibold text-white mb-1">{artist.name}</h3>
                        <p className="text-sm text-gray-400 mb-2">{artist.genre}</p>
                        <div className="flex gap-2 flex-wrap">
                          {artist.discoveryYear && (
                            <span className="text-xs bg-accent/20 text-accent px-2 py-1 rounded">
                              Discovered {artist.discoveryYear}
                            </span>
                          )}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="p-4 flex items-center justify-between gap-3">
                      <div className="flex-1">
                        <h3 className="font-semibold text-white">{artist.name}</h3>
                        <p className="text-sm text-gray-400">{artist.genre}</p>
                      </div>
                      {artist.discoveryYear && (
                        <span className="text-xs bg-accent/20 text-accent px-2 py-1 rounded whitespace-nowrap">
                          Discovered {artist.discoveryYear}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          {filteredAlbums.length === 0 ? (
            <div className="text-center py-12">
              <Music className="w-12 h-12 mx-auto mb-4 text-gray-600" />
              <p className="text-gray-400">No albums match your search</p>
            </div>
          ) : (
            <div className={viewMode === 'grid' ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4' : 'space-y-3'}>
              {sortedAlbums.map((album) => {
            const artist = artists.find((a) => a.id === album.artistId);
            const isFlipped = flippedAlbums[album.id];
            const tracks = albumTracks[album.id] || [];

            return viewMode === 'grid' ? (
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
                  {/* FRONT — Album Cover */}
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
                      <div className="absolute bottom-2 right-2 bg-black/60 rounded-full p-1.5 z-10" title="Flip to see tracks">
                        <RotateCcw className="w-3.5 h-3.5 text-white/70" />
                      </div>
                    </div>
                    <div className="p-4">
                      <h3 className="font-semibold text-white mb-1">{album.title}</h3>
                      <p className="text-sm text-gray-400 mb-2">{artist?.name}</p>
                      <div className="flex gap-2">
                        <span className="text-xs bg-accent/20 text-accent px-2 py-1 rounded">
                          {album.year}
                        </span>
                        <span className="text-xs bg-warm/20 text-warm px-2 py-1 rounded">
                          {getFormatLabel(album.format)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* BACK — Tracklist */}
                  <div
                    className="absolute inset-0 bg-primary-light border border-accent/30 rounded-lg overflow-hidden"
                    style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
                  >
                    <div className="p-4 h-full flex flex-col">
                      {/* Back header */}
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-accent text-sm truncate">{album.title}</h3>
                          <p className="text-xs text-gray-500 truncate">{artist?.name}</p>
                        </div>
                        <div className="flex gap-1.5 ml-2">
                          <button
                            onClick={(e) => { e.stopPropagation(); setShowTrackModal(album.id); }}
                            className="p-1.5 hover:bg-white/10 rounded transition-colors text-accent"
                            title="Manage tracks"
                          >
                            <Music className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleFlipAlbum(album.id); }}
                            className="p-1.5 hover:bg-white/10 rounded transition-colors text-gray-400"
                            title="Flip back"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Track listing */}
                      <div className="flex-1 overflow-y-auto space-y-0.5 scrollbar-thin">
                        {tracks.length === 0 ? (
                          <div className="flex flex-col items-center justify-center h-full text-gray-500">
                            <Music className="w-8 h-8 mb-2 opacity-40" />
                            <p className="text-sm">No tracks yet</p>
                            <button
                              onClick={(e) => { e.stopPropagation(); setShowTrackModal(album.id); }}
                              className="mt-2 text-xs text-accent hover:text-accent-dark transition-colors"
                            >
                              + Add tracklist
                            </button>
                          </div>
                        ) : (
                          tracks.map((track) => (
                            <div
                              key={track.id}
                              className="flex items-center gap-2 py-1 px-1.5 rounded hover:bg-white/5 group"
                            >
                              <span className="text-xs text-gray-600 w-5 text-right flex-shrink-0">
                                {track.track_number}
                              </span>
                              <span className="text-sm text-gray-300 flex-1 truncate">
                                {track.title}
                              </span>
                              {track.spotify_url && (
                                <a
                                  href={track.spotify_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="opacity-0 group-hover:opacity-100 transition-opacity text-green-500 hover:text-green-400 flex-shrink-0"
                                  title="Play on Spotify"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                              <span className="text-xs text-gray-600 flex-shrink-0">
                                {formatDuration(track.duration_ms)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Footer with total */}
                      {tracks.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-white/10 flex justify-between text-xs text-gray-500">
                          <span>{tracks.length} tracks</span>
                          <span>
                            {formatDuration(tracks.reduce((sum, t) => sum + (t.duration_ms || 0), 0))}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div
                key={album.id}
                className="bg-white/5 border border-white/10 rounded-lg overflow-hidden hover:bg-white/10 transition-colors"
              >
                <div className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => handleFlipAlbum(album.id)}
                      className="p-1.5 hover:bg-white/10 rounded transition-colors text-gray-400 hover:text-accent"
                      title="Show tracklist"
                    >
                      <Music className="w-4 h-4" />
                    </button>
                    <div>
                      <h3 className="font-semibold text-white">{album.title}</h3>
                      <p className="text-sm text-gray-400">{artist?.name}</p>
                    </div>
                  </div>
                  <div className="flex gap-2 text-sm text-gray-400">
                    <span>{album.year}</span>
                    <span>{getFormatLabel(album.format)}</span>
                  </div>
                </div>
                {/* Expandable tracklist in list view */}
                {isFlipped && (
                  <div className="border-t border-white/10 px-4 py-3 bg-white/[0.02]">
                    {tracks.length === 0 ? (
                      <p className="text-sm text-gray-500 text-center py-2">
                        No tracks.{' '}
                        <button onClick={() => setShowTrackModal(album.id)} className="text-accent hover:text-accent-dark">
                          Add tracklist
                        </button>
                      </p>
                    ) : (
                      <div className="space-y-1">
                        {tracks.map((track) => (
                          <div key={track.id} className="flex items-center gap-3 text-sm group">
                            <span className="text-gray-600 w-6 text-right">{track.track_number}.</span>
                            <span className="text-gray-300 flex-1">{track.title}</span>
                            {track.spotify_url && (
                              <a href={track.spotify_url} target="_blank" rel="noopener noreferrer" className="text-green-500 hover:text-green-400 opacity-0 group-hover:opacity-100 transition-opacity">
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <span className="text-gray-600">{formatDuration(track.duration_ms)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
              );
            })}
            </div>
          )}
        </>
      )}

      {/* Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)}>
        <div className="space-y-4">
          <h2 className="text-2xl font-bold text-white">
            {tab === 'artists' ? 'Add Artist' : 'Add Album'}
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
                Add Artist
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
                Add Album
              </button>
            </>
          )}
        </div>
      </Modal>

      {/* Track Management Modal */}
      {showTrackModal && (
        <TrackModal
          albumId={showTrackModal}
          albums={albums}
          artists={artists}
          existingTracks={albumTracks[showTrackModal] || []}
          onClose={() => setShowTrackModal(null)}
          onSave={async (albumId, tracks) => {
            setAlbumTracks((prev) => ({ ...prev, [albumId]: tracks }));
            // Refresh albums to pick up updated cover art
            try {
              const albumsRes = await get('/albums');
              setAlbums(albumsRes.data || []);
            } catch (e) { /* non-critical */ }
          }}
          formatDuration={formatDuration}
        />
      )}
    </div>
  );
}

/**
 * TrackModal — Add/manage tracks via manual entry or Spotify lookup
 */
function TrackModal({ albumId, albums, artists, existingTracks, onClose, onSave, formatDuration }) {
  const [mode, setMode] = useState('list'); // list, manual, apple
  const [tracks, setTracks] = useState(existingTracks);
  const [spotifyQuery, setSpotifyQuery] = useState('');
  const [spotifyResults, setSpotifyResults] = useState([]);
  const [spotifyLoading, setSpotifyLoading] = useState(false);
  const [spotifyError, setSpotifyError] = useState('');
  const [manualTrack, setManualTrack] = useState({ title: '', duration: '' });
  const [saving, setSaving] = useState(false);

  const album = albums.find((a) => a.id === albumId);
  const artist = artists.find((a) => a.id === album?.artistId);

  // Auto-populate Spotify search
  useEffect(() => {
    if (artist && album) {
      setSpotifyQuery(`${artist.name} ${album.title}`);
    }
  }, [artist, album]);

  const handleAppleSearch = async () => {
    if (!spotifyQuery.trim()) return;
    setSpotifyLoading(true);
    setSpotifyError('');
    try {
      const res = await get(`/tracks/apple/search?q=${encodeURIComponent(spotifyQuery)}`);
      setSpotifyResults(res.data || []);
      if ((res.data || []).length === 0) {
        setSpotifyError('No albums found. Try a different search.');
      }
    } catch (err) {
      setSpotifyError('Search failed. Check your connection.');
    } finally {
      setSpotifyLoading(false);
    }
  };

  const handleImportAppleAlbum = async (collectionId) => {
    setSpotifyLoading(true);
    setSpotifyError('');
    try {
      const res = await get(`/tracks/apple/album/${collectionId}`);
      // res is the raw object { album_name, artist, cover_url, tracks }
      const data = res.tracks ? res : res.data;
      if (data && data.tracks && data.tracks.length > 0) {
        const bulkRes = await post('/tracks/bulk', { album_id: albumId, tracks: data.tracks });
        const imported = Array.isArray(bulkRes) ? bulkRes : (bulkRes?.data || data.tracks);
        setTracks(imported);
        onSave(albumId, imported);
        setMode('list');

        // Update album cover with Apple Music artwork
        if (data.cover_url) {
          try { await put(`/albums/${albumId}`, { cover_url: data.cover_url }); } catch (e) { /* non-critical */ }
        }
      } else {
        setSpotifyError('No tracks found for this album.');
      }
    } catch (err) {
      console.error('Apple Music import error:', err);
      setSpotifyError('Failed to import tracklist.');
    } finally {
      setSpotifyLoading(false);
    }
  };

  const handleAutoImport = async () => {
    if (!spotifyQuery.trim()) return;
    setSpotifyLoading(true);
    setSpotifyError('');
    setMode('apple');
    try {
      // Search
      const searchRes = await get(`/tracks/apple/search?q=${encodeURIComponent(spotifyQuery)}`);
      const results = searchRes.data || searchRes || [];
      setSpotifyResults(results);
      if (results.length === 0) {
        setSpotifyError('No albums found. Try a different search.');
        return;
      }
      // Auto-import the first result
      await handleImportAppleAlbum(results[0].collection_id);
    } catch (err) {
      setSpotifyError('Auto-import failed. Try searching manually.');
    } finally {
      setSpotifyLoading(false);
    }
  };

  const handleAddManualTrack = async () => {
    if (!manualTrack.title.trim()) return;

    const trackNumber = tracks.length + 1;
    let durationMs = null;
    if (manualTrack.duration) {
      const parts = manualTrack.duration.split(':');
      if (parts.length === 2) {
        durationMs = (parseInt(parts[0]) * 60 + parseInt(parts[1])) * 1000;
      }
    }

    try {
      const res = await post('/tracks', {
        album_id: albumId,
        track_number: trackNumber,
        title: manualTrack.title,
        duration_ms: durationMs,
      });
      const newTrack = res.data;
      const updated = [...tracks, newTrack];
      setTracks(updated);
      onSave(albumId, updated);
      setManualTrack({ title: '', duration: '' });
    } catch (err) {
      console.error('Failed to add track:', err);
    }
  };

  const handleDeleteTrack = async (trackId) => {
    try {
      await del(`/tracks/${trackId}`);
      const updated = tracks.filter((t) => t.id !== trackId);
      setTracks(updated);
      onSave(albumId, updated);
    } catch (err) {
      console.error('Failed to delete track:', err);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div
        className="bg-primary-light border border-white/10 rounded-xl p-6 max-w-lg w-full max-h-[85vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-4">
          <h2 className="text-xl font-bold text-white">Tracklist</h2>
          <p className="text-sm text-gray-400">
            {album?.title} {artist ? `\u2014 ${artist.name}` : ''}
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="flex gap-1 mb-4 bg-white/5 rounded-lg p-1">
          {[
            { key: 'list', label: 'Tracks' },
            { key: 'manual', label: 'Add Manual' },
            { key: 'apple', label: 'Apple Music' },
          ].map((m) => (
            <button
              key={m.key}
              onClick={() => setMode(m.key)}
              className={`flex-1 py-2 text-sm rounded-md transition-colors ${
                mode === m.key ? 'bg-accent text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          {mode === 'list' && (
            <div className="space-y-1">
              {tracks.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <Music className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  <p>No tracks yet</p>
                  <p className="text-sm mt-1">Add tracks manually or import from Apple Music</p>
                </div>
              ) : (
                tracks.map((track) => (
                  <div key={track.id} className="flex items-center gap-2 py-2 px-2 rounded hover:bg-white/5 group">
                    <span className="text-xs text-gray-600 w-6 text-right">{track.track_number}</span>
                    <span className="text-sm text-white flex-1">{track.title}</span>
                    {track.spotify_url && (
                      <a
                        href={track.spotify_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-green-500 hover:text-green-400 flex-shrink-0"
                        title="Play on Spotify"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <span className="text-xs text-gray-500">{formatDuration(track.duration_ms)}</span>
                    <button
                      onClick={() => handleDeleteTrack(track.id)}
                      className="opacity-0 group-hover:opacity-100 text-red-500/60 hover:text-red-400 transition-opacity"
                    >
                      &times;
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {mode === 'manual' && (
            <div className="space-y-4">
              <p className="text-sm text-gray-400">
                Add one track at a time. Track number is auto-assigned.
              </p>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Song Title</label>
                <input
                  type="text"
                  value={manualTrack.title}
                  onChange={(e) => setManualTrack({ ...manualTrack, title: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddManualTrack()}
                  placeholder="Enter song title"
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Duration (optional)</label>
                <input
                  type="text"
                  value={manualTrack.duration}
                  onChange={(e) => setManualTrack({ ...manualTrack, duration: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddManualTrack()}
                  placeholder="3:45"
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent"
                />
              </div>

              <button
                onClick={handleAddManualTrack}
                disabled={!manualTrack.title.trim()}
                className="w-full bg-accent hover:bg-accent-dark disabled:opacity-40 text-white font-medium py-2 rounded transition-colors"
              >
                Add Track #{tracks.length + 1}
              </button>

              {tracks.length > 0 && (
                <div className="mt-4 border-t border-white/10 pt-3">
                  <p className="text-xs text-gray-500 mb-2">{tracks.length} tracks added:</p>
                  {tracks.map((t) => (
                    <div key={t.id} className="text-sm text-gray-400 py-0.5">
                      {t.track_number}. {t.title}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {mode === 'apple' && (
            <div className="space-y-4">
              {/* Auto-import button */}
              {tracks.length === 0 && (
                <button
                  onClick={handleAutoImport}
                  disabled={spotifyLoading}
                  className="w-full px-4 py-3 bg-gradient-to-r from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 disabled:opacity-50 text-white rounded-lg transition-colors flex items-center justify-center gap-2 font-medium"
                >
                  {spotifyLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Music className="w-4 h-4" />}
                  Auto-Import from Apple Music
                </button>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={spotifyQuery}
                  onChange={(e) => setSpotifyQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAppleSearch()}
                  placeholder="Search artist + album..."
                  className="flex-1 px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-pink-500"
                />
                <button
                  onClick={handleAppleSearch}
                  disabled={spotifyLoading}
                  className="px-4 py-2 bg-white/10 hover:bg-white/20 disabled:opacity-50 text-white rounded transition-colors flex items-center gap-2"
                >
                  {spotifyLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  Search
                </button>
              </div>

              {spotifyError && (
                <p className="text-sm text-yellow-500 bg-yellow-500/10 px-3 py-2 rounded">{spotifyError}</p>
              )}

              <div className="space-y-2">
                {spotifyResults.map((result) => (
                  <div
                    key={result.collection_id}
                    className="flex items-center gap-3 p-3 bg-white/5 border border-white/10 rounded-lg hover:border-pink-500/50 transition-colors"
                  >
                    <CoverImage
                      src={result.image}
                      alt={result.name}
                      variant="album"
                      iconSize="sm"
                      showLabel={false}
                      className="w-12 h-12 rounded flex-shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">{result.name}</p>
                      <p className="text-xs text-gray-400">{result.artist} &middot; {result.total_tracks} tracks</p>
                    </div>
                    <button
                      onClick={() => handleImportAppleAlbum(result.collection_id)}
                      disabled={spotifyLoading}
                      className="px-3 py-1.5 bg-gradient-to-r from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 disabled:opacity-50 text-white text-xs rounded transition-colors flex-shrink-0"
                    >
                      Import
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-white/10">
          <button
            onClick={onClose}
            className="w-full px-4 py-2 border border-white/10 text-gray-300 rounded hover:bg-white/5 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

export default Collection;

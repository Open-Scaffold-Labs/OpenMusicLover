import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Search, Sparkles, X, Loader2, Plus, Check } from 'lucide-react';
import { get, post } from '../utils/api';
import { formatDate } from '../utils/formatters';
import CoverImage from '../components/CoverImage';

function Artists({ onNavigate }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState(null);
  const [selectedLetter, setSelectedLetter] = useState(null);
  const [sortBy, setSortBy] = useState('popular');
  const [artists, setArtists] = useState([]);
  const [genres, setGenres] = useState([]);
  const [loading, setLoading] = useState(true);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const limit = 12;

  // SoundDNA State
  const [soundDnaArtists, setSoundDnaArtists] = useState([]);
  const [soundDnaInput, setSoundDnaInput] = useState('');
  const [soundDnaResults, setSoundDnaResults] = useState(null);
  const [soundDnaLoading, setSoundDnaLoading] = useState(false);

  // Collection State
  const [addedArtists, setAddedArtists] = useState(new Set());
  const [addingArtist, setAddingArtist] = useState(null);

  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

  useEffect(() => {
    fetchGenres();
    fetchArtists(0);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setOffset(0);
    fetchArtists(0, controller.signal);
    return () => controller.abort();
  }, [searchQuery, selectedGenre, selectedLetter, sortBy]);

  const fetchGenres = async () => {
    try {
      const res = await get('/artist-catalog/genres');
      setGenres(res.data || res || []);
    } catch (error) {
      console.warn('Failed to fetch genres:', error);
      setGenres([]);
    }
  };

  const fetchArtists = async (newOffset, signal) => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (selectedGenre) params.append('genre', selectedGenre);
      if (selectedLetter) params.append('letter', selectedLetter);
      params.append('sort', sortBy);
      params.append('limit', limit);
      params.append('offset', newOffset);

      const res = await get(`/artist-catalog?${params.toString()}`, signal);
      const data = res.data || res || [];

      if (newOffset === 0) {
        setArtists(data);
      } else {
        setArtists(prev => [...prev, ...data]);
      }

      setHasMore(data.length === limit);
      setOffset(newOffset);
    } catch (error) {
      console.error('Failed to fetch artists:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMore = () => {
    const newOffset = offset + limit;
    fetchArtists(newOffset);
  };

  const handleAddSoundDnaArtist = () => {
    if (!soundDnaInput.trim() || soundDnaArtists.length >= 10) return;
    if (!soundDnaArtists.includes(soundDnaInput.trim())) {
      setSoundDnaArtists([...soundDnaArtists, soundDnaInput.trim()]);
      setSoundDnaInput('');
    }
  };

  const handleRemoveSoundDnaArtist = (artist) => {
    setSoundDnaArtists(soundDnaArtists.filter(a => a !== artist));
  };

  const handleAnalyzeSoundDna = async () => {
    if (soundDnaArtists.length === 0) return;

    try {
      setSoundDnaLoading(true);
      const res = await post('/artist-catalog/sounddna', {
        artists: soundDnaArtists,
        limit: 10,
      });

      setSoundDnaResults(res.data || res || null);
    } catch (error) {
      console.error('Failed to analyze SoundDNA:', error);
    } finally {
      setSoundDnaLoading(false);
    }
  };

  const handleAddToCollection = async (e, artist) => {
    e.stopPropagation();
    if (addedArtists.has(artist.id)) return;
    setAddingArtist(artist.id);
    try {
      await post('/artists', { name: artist.name });
      setAddedArtists(prev => new Set([...prev, artist.id]));
    } catch (err) {
      console.error('Failed to add:', err);
    } finally {
      setAddingArtist(null);
    }
  };

  const getGenreColor = (genre) => {
    const colorMap = {
      'rock': '#E53E3E',
      'pop': '#D69E2E',
      'hip-hop': '#38A169',
      'jazz': '#744210',
      'classical': '#5A67D8',
      'electronic': '#2B6CB0',
      'folk': '#B7791D',
      'country': '#975A16',
      'r&b': '#7C2D12',
      'alternative': '#6B21A8',
    };

    const lowerGenre = (genre || '').toLowerCase();
    return colorMap[lowerGenre] || '#3B82F6';
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Header */}
      <div className="border-b border-white/10 pb-8">
        <h1 className="text-4xl font-bold text-white mb-2">Artists</h1>
        <p className="text-gray-400 text-lg">The Catalog of Authority</p>
      </div>

      {/* Search Bar */}
      <div className="flex gap-3 items-center">
        <div className="flex-1 relative">
          <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="text"
            placeholder="Search artists..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:border-accent"
        >
          <option value="popular">Popular</option>
          <option value="a-z">A-Z</option>
          <option value="recently-added">Recently Added</option>
        </select>
      </div>

      {/* Genre Filter Bar */}
      {genres.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
          <button
            onClick={() => setSelectedGenre(null)}
            className={`flex-shrink-0 px-4 py-2 rounded-full font-medium transition-colors whitespace-nowrap ${
              selectedGenre === null
                ? 'bg-accent text-white'
                : 'bg-white/5 text-gray-300 border border-white/10 hover:bg-white/10'
            }`}
          >
            All
          </button>
          {genres.slice(0, 10).map((genre) => (
            <button
              key={genre.id || genre.slug}
              onClick={() => setSelectedGenre(genre.slug || genre.id)}
              className={`flex-shrink-0 px-4 py-2 rounded-full font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${
                selectedGenre === (genre.slug || genre.id)
                  ? 'text-white'
                  : 'bg-white/5 text-gray-300 border border-white/10 hover:bg-white/10'
              }`}
              style={selectedGenre === (genre.slug || genre.id) ? { backgroundColor: getGenreColor(genre.name) + '40' } : {}}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: getGenreColor(genre.name) }}
              />
              {genre.name}
              {genre.artist_count && <span className="text-xs opacity-70">({genre.artist_count})</span>}
            </button>
          ))}
        </div>
      )}

      {/* Alphabet Filter */}
      <div className="flex gap-1 flex-wrap">
        <button
          onClick={() => setSelectedLetter(null)}
          className={`px-2 py-1 text-sm rounded transition-colors ${
            selectedLetter === null
              ? 'bg-accent text-white'
              : 'bg-white/5 text-gray-300 hover:bg-white/10'
          }`}
        >
          All
        </button>
        {alphabet.map((letter) => (
          <button
            key={letter}
            onClick={() => setSelectedLetter(letter)}
            className={`px-2 py-1 text-sm rounded transition-colors ${
              selectedLetter === letter
                ? 'bg-accent text-white'
                : 'bg-white/5 text-gray-300 hover:bg-white/10'
            }`}
          >
            {letter}
          </button>
        ))}
      </div>

      {/* SoundDNA Analyzer Section */}
      <div className="bg-gradient-to-br from-accent/5 to-purple-500/5 border border-white/10 rounded-lg p-8">
        <div className="flex items-start gap-3 mb-6">
          <Sparkles className="w-6 h-6 text-accent flex-shrink-0 mt-1" />
          <div>
            <h2 className="text-2xl font-bold text-white">SoundDNA Analyzer</h2>
            <p className="text-gray-400 text-sm mt-1">
              Drop in artists you love. We'll decode your musical DNA and find your next obsession.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {/* Input Area */}
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Type an artist name..."
              value={soundDnaInput}
              onChange={(e) => setSoundDnaInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSoundDnaArtist();
                }
              }}
              maxLength={50}
              className="flex-1 px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-accent"
              disabled={soundDnaArtists.length >= 10}
            />
            <button
              onClick={handleAddSoundDnaArtist}
              disabled={soundDnaArtists.length >= 10 || !soundDnaInput.trim()}
              className="px-4 py-2 bg-accent hover:bg-accent-dark text-white rounded-lg transition-colors disabled:opacity-50"
            >
              Add
            </button>
          </div>

          {/* Selected Artists Tags */}
          {soundDnaArtists.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {soundDnaArtists.map((artist) => (
                <div
                  key={artist}
                  className="flex items-center gap-2 bg-accent/20 border border-accent/50 rounded-full px-3 py-1"
                >
                  <span className="text-white text-sm">{artist}</span>
                  <button
                    onClick={() => handleRemoveSoundDnaArtist(artist)}
                    className="text-gray-400 hover:text-white transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Analyze Button */}
          <button
            onClick={handleAnalyzeSoundDna}
            disabled={soundDnaArtists.length === 0 || soundDnaLoading}
            className="w-full py-3 bg-accent hover:bg-accent-dark text-white font-bold rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {soundDnaLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Analyze My DNA
              </>
            )}
          </button>

          {/* Results */}
          {soundDnaResults && (
            <div className="mt-6 pt-6 border-t border-white/10">
              <h3 className="text-lg font-bold text-white mb-4">
                Your Sonic Soulmates ({soundDnaResults.recommendations?.length || 0})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {(soundDnaResults.recommendations || []).map((artist) => (
                  <div
                    key={artist.id}
                    onClick={() => onNavigate('catalogArtist', artist.id)}
                    className="bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 hover:border-accent/50 transition-all cursor-pointer group"
                  >
                    <div className="flex gap-3 mb-3">
                      {artist.image_url && (
                        <div className="w-12 h-12 rounded-lg flex-shrink-0">
                          <CoverImage
                            src={artist.image_url}
                            alt={artist.name}
                            variant="artist"
                            fallbackLabel={artist.name}
                            className="w-full h-full rounded"
                          />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-white truncate group-hover:text-accent transition-colors">
                          {artist.name}
                        </h4>
                        <p className="text-xs text-gray-400">{artist.primary_genre}</p>
                      </div>
                    </div>
                    {artist.shared_tags && artist.shared_tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-2">
                        {artist.shared_tags.slice(0, 3).map((tag, i) => (
                          <span
                            key={i}
                            className="text-xs bg-accent/20 text-accent px-2 py-1 rounded"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                    {artist.reason && (
                      <p className="text-xs text-gray-400 italic">"{artist.reason}"</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Artist Grid */}
      <div>
        <h2 className="text-xl font-bold text-white mb-6">
          {searchQuery ? 'Search Results' : selectedGenre ? 'By Genre' : 'All Artists'}
        </h2>

        {loading && artists.length === 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="space-y-3">
                <div className="bg-white/5 rounded-lg aspect-square animate-pulse" />
                <div className="h-4 bg-white/5 rounded w-3/4 animate-pulse" />
              </div>
            ))}
          </div>
        ) : artists.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-400">No artists found. Try adjusting your filters.</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {artists.map((artist) => (
                <div
                  key={artist.id}
                  onClick={() => onNavigate('catalogArtist', artist.id)}
                  className="group cursor-pointer"
                >
                  <div className="bg-white/5 border border-white/10 rounded-lg overflow-hidden hover:border-accent/50 hover:bg-white/10 transition-all aspect-square mb-3 relative">
                    <CoverImage
                      src={artist.image_url}
                      alt={artist.name}
                      variant="artist"
                      fallbackLabel={artist.name}
                      className="w-full h-full"
                    />
                    <button
                      onClick={(e) => handleAddToCollection(e, artist)}
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-black/50 hover:bg-accent text-white transition-all opacity-0 group-hover:opacity-100"
                      title="Add to Collection"
                    >
                      {addingArtist === artist.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : addedArtists.has(artist.id) ? (
                        <Check className="w-4 h-4 text-green-400" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  <h3 className="font-semibold text-white group-hover:text-accent transition-colors truncate">
                    {artist.name}
                  </h3>
                  <div className="flex items-center gap-2 mt-1">
                    <span
                      className="text-xs px-2 py-1 rounded-full text-white"
                      style={{ backgroundColor: getGenreColor(artist.primary_genre) + '40' }}
                    >
                      {artist.primary_genre}
                    </span>
                  </div>
                  {artist.collector_count > 0 && (
                    <p className="text-xs text-gray-500 mt-2">
                      {artist.collector_count} collectors
                    </p>
                  )}
                </div>
              ))}
            </div>

            {/* Load More Button */}
            {hasMore && (
              <div className="flex justify-center mt-8">
                <button
                  onClick={handleLoadMore}
                  disabled={loading}
                  className="px-6 py-3 bg-white/5 border border-white/10 text-white rounded-lg hover:bg-white/10 transition-colors disabled:opacity-50"
                >
                  {loading ? 'Loading...' : 'Load More'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default Artists;

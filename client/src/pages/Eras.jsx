import React, { useState, useEffect } from 'react';
import { Clock, Music, BookOpen, Ticket, Plus, ChevronDown, ChevronRight, Calendar } from 'lucide-react';
import { get } from '../utils/api';
import { formatDate } from '../utils/formatters';

function Eras() {
  const [artists, setArtists] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [stories, setStories] = useState([]);
  const [concerts, setConcerts] = useState([]);
  const [customEras, setCustomEras] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedEra, setExpandedEra] = useState(null);
  const [showNewEra, setShowNewEra] = useState(false);
  const [newEraForm, setNewEraForm] = useState({ name: '', startYear: '', endYear: '' });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [artistsRes, albumsRes, storiesRes, concertsRes] = await Promise.all([
        get('/artists'),
        get('/albums'),
        get('/stories'),
        get('/concerts'),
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

  const getYearFromDate = (dateString) => {
    if (!dateString) return null;
    return new Date(dateString).getFullYear();
  };

  const buildEras = () => {
    const eraMap = new Map();

    // Group artists by discovery year
    artists.forEach((artist) => {
      const year = artist.discoveryYear || artist.discovery_year || getYearFromDate(artist.createdAt || artist.created_at);
      if (year) {
        if (!eraMap.has(year)) {
          eraMap.set(year, { artists: [], albums: [], stories: [], concerts: [] });
        }
        eraMap.get(year).artists.push(artist);
      }
    });

    // Group albums by release year
    albums.forEach((album) => {
      const year = album.year || album.releaseYear || album.release_year || getYearFromDate(album.discoveryDate || album.discovery_date);
      if (year) {
        if (!eraMap.has(year)) {
          eraMap.set(year, { artists: [], albums: [], stories: [], concerts: [] });
        }
        eraMap.get(year).albums.push(album);
      }
    });

    // Group stories by creation year
    stories.forEach((story) => {
      const year = getYearFromDate(story.createdAt || story.created_at);
      if (year) {
        if (!eraMap.has(year)) {
          eraMap.set(year, { artists: [], albums: [], stories: [], concerts: [] });
        }
        eraMap.get(year).stories.push(story);
      }
    });

    // Group concerts by year
    concerts.forEach((concert) => {
      const year = getYearFromDate(concert.concertDate || concert.concert_date);
      if (year) {
        if (!eraMap.has(year)) {
          eraMap.set(year, { artists: [], albums: [], stories: [], concerts: [] });
        }
        eraMap.get(year).concerts.push(concert);
      }
    });

    return Array.from(eraMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([year, data]) => ({
        year,
        ...data,
        isCustom: false,
      }));
  };

  const addCustomEra = () => {
    if (newEraForm.name && newEraForm.startYear && newEraForm.endYear) {
      setCustomEras([
        ...customEras,
        {
          name: newEraForm.name,
          startYear: parseInt(newEraForm.startYear),
          endYear: parseInt(newEraForm.endYear),
        },
      ]);
      setNewEraForm({ name: '', startYear: '', endYear: '' });
      setShowNewEra(false);
    }
  };

  const eras = buildEras();
  const allYears = [...new Set(eras.map((e) => e.year))].sort();
  const hasData = allYears.length > 0 || customEras.length > 0;

  const EraContent = ({ era }) => {
    return (
      <div className="space-y-4 pl-4">
        {era.artists.length > 0 && (
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Music className="w-4 h-4 text-accent" />
              <span className="text-sm font-semibold text-white">Artists ({era.artists.length})</span>
            </div>
            <div className="space-y-1">
              {era.artists.map((artist) => (
                <div key={artist.id} className="text-sm text-gray-300 pl-6">
                  {artist.name}
                </div>
              ))}
            </div>
          </div>
        )}

        {era.albums.length > 0 && (
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Music className="w-4 h-4 text-blue-400" />
              <span className="text-sm font-semibold text-white">Albums ({era.albums.length})</span>
            </div>
            <div className="space-y-1">
              {era.albums.map((album) => (
                <div key={album.id} className="text-sm text-gray-300 pl-6 flex items-center gap-2">
                  {album.coverUrl ? (
                    <img src={album.coverUrl} alt="" className="w-6 h-6 rounded object-cover flex-shrink-0" loading="lazy" />
                  ) : (
                    <div className="w-6 h-6 rounded bg-accent/30 flex-shrink-0" />
                  )}
                  {album.title} • {album.artistName || 'Unknown'}
                </div>
              ))}
            </div>
          </div>
        )}

        {era.stories.length > 0 && (
          <div>
            <div className="flex items-center gap-2 mb-2">
              <BookOpen className="w-4 h-4 text-purple-400" />
              <span className="text-sm font-semibold text-white">Stories ({era.stories.length})</span>
            </div>
            <div className="space-y-1">
              {era.stories.map((story) => (
                <div key={story.id} className="text-sm text-gray-300 pl-6 line-clamp-1">
                  {story.title || 'Untitled Story'}
                </div>
              ))}
            </div>
          </div>
        )}

        {era.concerts.length > 0 && (
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Ticket className="w-4 h-4 text-rose-400" />
              <span className="text-sm font-semibold text-white">Concerts ({era.concerts.length})</span>
            </div>
            <div className="space-y-1">
              {era.concerts.map((concert) => (
                <div key={concert.id} className="text-sm text-gray-300 pl-6 line-clamp-1">
                  {concert.artistName || concert.artist_name || 'Unknown'} @ {concert.venue}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-4xl font-bold text-white">Your Music Timeline</h1>
          <p className="text-gray-400 mt-1">View your life through music</p>
        </div>
        <button
          onClick={() => setShowNewEra(true)}
          className="bg-accent hover:bg-blue-600 text-white font-medium py-2 px-4 rounded-lg transition-colors flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          Add Era Label
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading your music timeline...</div>
      ) : !hasData ? (
        <div className="text-center py-12">
          <Clock className="w-12 h-12 mx-auto mb-3 text-gray-600" />
          <p className="text-gray-400">No music data yet. Start adding artists, albums, stories, and concerts!</p>
        </div>
      ) : (
        <>
          {/* Custom Eras */}
          {customEras.length > 0 && (
            <div className="bg-white/5 border border-white/10 rounded-lg p-4 mb-6">
              <h2 className="text-lg font-bold text-white mb-3">Custom Eras</h2>
              <div className="space-y-2">
                {customEras.map((era, idx) => (
                  <div key={idx} className="flex items-center justify-between text-sm">
                    <span className="text-white font-medium">{era.name}</span>
                    <span className="text-gray-400">{era.startYear} - {era.endYear}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Timeline */}
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-white">Eras by Year</h2>
            <div className="relative">
              {/* Vertical line */}
              <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gradient-to-b from-accent via-accent to-transparent" />

              {/* Timeline items */}
              <div className="space-y-4 pl-16">
                {eras.map((era, idx) => (
                  <div key={idx}>
                    {/* Timeline dot */}
                    <div className="absolute left-0 top-2 w-10 h-10 bg-primary border-4 border-accent rounded-full flex items-center justify-center cursor-pointer hover:border-blue-400 transition-colors"
                      onClick={() => setExpandedEra(expandedEra === idx ? null : idx)}
                    >
                      <Calendar className="w-5 h-5 text-accent" />
                    </div>

                    {/* Era card */}
                    <div
                      className="bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/8 transition-colors cursor-pointer"
                      onClick={() => setExpandedEra(expandedEra === idx ? null : idx)}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="text-xl font-bold text-white">{era.year}</h3>
                          <p className="text-sm text-gray-400 mt-1">
                            {era.artists.length + era.albums.length + era.stories.length + era.concerts.length} items
                          </p>
                        </div>
                        <div className="text-accent">
                          {expandedEra === idx ? (
                            <ChevronDown className="w-5 h-5" />
                          ) : (
                            <ChevronRight className="w-5 h-5" />
                          )}
                        </div>
                      </div>

                      {/* Expanded content */}
                      {expandedEra === idx && (
                        <div className="mt-4 pt-4 border-t border-white/10">
                          <EraContent era={era} />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Modal for adding custom era */}
      {showNewEra && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-primary border border-white/10 rounded-lg p-6 w-full max-w-md">
            <h2 className="text-2xl font-bold text-white mb-4">Add Era Label</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Era Name
                </label>
                <input
                  type="text"
                  value={newEraForm.name}
                  onChange={(e) => setNewEraForm({ ...newEraForm, name: e.target.value })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
                  placeholder="e.g., College Years"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    Start Year
                  </label>
                  <input
                    type="number"
                    value={newEraForm.startYear}
                    onChange={(e) => setNewEraForm({ ...newEraForm, startYear: e.target.value })}
                    className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent transition-colors"
                    placeholder="2005"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    End Year
                  </label>
                  <input
                    type="number"
                    value={newEraForm.endYear}
                    onChange={(e) => setNewEraForm({ ...newEraForm, endYear: e.target.value })}
                    className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent transition-colors"
                    placeholder="2009"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-4">
                <button
                  onClick={() => setShowNewEra(false)}
                  className="flex-1 px-4 py-2 border border-white/10 text-white rounded hover:bg-white/5 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={addCustomEra}
                  className="flex-1 px-4 py-2 bg-accent hover:bg-blue-600 text-white rounded transition-colors"
                >
                  Add Era
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Eras;

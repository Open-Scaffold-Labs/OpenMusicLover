import React, { useState, useEffect } from 'react';
import { get, put } from '../utils/api';
import { Music, Plus, X, ChevronRight, Sparkles, Calendar, MapPin, Edit2, Trash2, Save, Loader2 } from 'lucide-react';

const GENRE_COLORS = {
  'indie rock': '#e94560',
  'lo-fi': '#f5a623',
  'alternative': '#533483',
  'electronic': '#3b82f6',
  'post-punk': '#ef4444',
  'dance-punk': '#ec4899',
  'folk': '#22c55e',
  'hip-hop': '#f97316',
  'jazz': '#a855f7',
  'classical': '#6366f1',
  'punk': '#dc2626',
  'metal': '#64748b',
  'shoegaze': '#8b5cf6',
  'dream pop': '#c084fc',
  'art rock': '#14b8a6',
  'psych rock': '#eab308',
  'garage rock': '#f43f5e',
  'math rock': '#06b6d4',
  'emo': '#fb923c',
  'noise rock': '#94a3b8',
  'country': '#84cc16',
  'blues': '#2563eb',
  'funk': '#d946ef',
  'soul': '#fbbf24',
  'r&b': '#a78bfa',
  'ambient': '#67e8f9',
  'trip-hop': '#818cf8',
  'space rock': '#4ade80',
  'alt metal': '#ef4444',
  'post-rock': '#38bdf8',
};

function getGenreColor(genre) {
  const lower = genre.toLowerCase();
  return GENRE_COLORS[lower] || '#' + Math.floor(Math.abs(Math.sin(lower.split('').reduce((a, c) => a + c.charCodeAt(0), 0)) * 16777215)).toString(16).padStart(6, '0');
}

const DEFAULT_PHASES = [
  { era: 'Childhood', startYear: '', endYear: '', genres: [], triggerEvent: '', location: '', stories: [] },
];

export default function GenreTimeline() {
  const [phases, setPhases] = useState([]);
  const [editing, setEditing] = useState(null);
  const [newGenre, setNewGenre] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [artists, setArtists] = useState([]);
  const [stories, setStories] = useState([]);
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [artistsRes, storiesRes, settingsRes] = await Promise.all([
        get('/artists'),
        get('/stories'),
        get('/settings/genre_timeline'),
      ]);
      setArtists(artistsRes.data || []);
      setStories(storiesRes.data || []);

      const serverTimeline = settingsRes.data?.genre_timeline || settingsRes.genre_timeline;

      if (Array.isArray(serverTimeline) && serverTimeline.length > 0) {
        setPhases(serverTimeline);
      } else {
        // Try localStorage migration
        const saved = localStorage.getItem('oml_genre_timeline');
        if (saved) {
          try {
            const parsed = JSON.parse(saved);
            setPhases(parsed);
            // Migrate to server
            put('/settings/genre_timeline', { value: parsed }).catch(() => {});
          } catch (e) {
            generateFromArtists(artistsRes.data || []);
          }
        } else {
          generateFromArtists(artistsRes.data || []);
        }
      }
    } catch (e) {
      console.error('Failed to load data:', e);
      // Fallback to localStorage
      const saved = localStorage.getItem('oml_genre_timeline');
      if (saved) {
        try { setPhases(JSON.parse(saved)); } catch (e2) { setPhases(DEFAULT_PHASES); }
      } else {
        setPhases(DEFAULT_PHASES);
      }
    } finally {
      setLoading(false);
    }
  };

  const generateFromArtists = (artistList) => {
    if (!artistList.length) {
      setPhases(DEFAULT_PHASES);
      return;
    }

    const decades = {};
    artistList.forEach((a) => {
      const discoveryYear = a.discoveryYear || a.discovery_year;
      if (discoveryYear) {
        const decade = Math.floor(discoveryYear / 10) * 10;
        if (!decades[decade]) decades[decade] = { genres: new Set(), artists: [] };
        decades[decade].artists.push(a.name);
        if (a.genres) {
          const genresArray = Array.isArray(a.genres) ? a.genres : (a.genres ? a.genres.split(',') : []);
          genresArray.forEach((g) =>
            decades[decade].genres.add(g.trim())
          );
        }
      }
    });

    const eraLabels = {
      1970: 'The Foundation',
      1980: 'Coming of Age',
      1990: 'The Deep Dive',
      2000: 'Peak Discovery',
      2010: 'The Modern Era',
      2020: 'Now Playing',
    };

    const generated = Object.entries(decades)
      .sort(([a], [b]) => a - b)
      .map(([decade, data]) => ({
        era: eraLabels[decade] || `${decade}s`,
        startYear: decade,
        endYear: String(Number(decade) + 9),
        genres: Array.from(data.genres),
        triggerEvent: `Discovered ${data.artists.slice(0, 3).join(', ')}${data.artists.length > 3 ? '...' : ''}`,
        location: '',
        stories: [],
      }));

    const result = generated.length ? generated : DEFAULT_PHASES;
    setPhases(result);
    // Persist to server
    put('/settings/genre_timeline', { value: result }).catch(() => {});
  };

  const savePhases = (updated) => {
    setPhases(updated);
    // Debounced auto-save to server
    localStorage.setItem('oml_genre_timeline', JSON.stringify(updated));
  };

  const persistToServer = async () => {
    setSaving(true);
    try {
      await put('/settings/genre_timeline', { value: phases });
      localStorage.setItem('oml_genre_timeline', JSON.stringify(phases));
      setSaveMessage('Saved!');
    } catch (e) {
      console.error('Failed to save timeline:', e);
      setSaveMessage('Saved locally');
    } finally {
      setSaving(false);
      setTimeout(() => setSaveMessage(''), 3000);
    }
  };

  const addPhase = () => {
    const updated = [
      ...phases,
      { era: '', startYear: '', endYear: '', genres: [], triggerEvent: '', location: '', stories: [] },
    ];
    savePhases(updated);
    setEditing(updated.length - 1);
  };

  const removePhase = (idx) => {
    savePhases(phases.filter((_, i) => i !== idx));
    if (editing === idx) setEditing(null);
  };

  const updatePhase = (idx, field, value) => {
    const updated = [...phases];
    updated[idx] = { ...updated[idx], [field]: value };
    savePhases(updated);
  };

  const addGenreToPhase = (idx) => {
    if (!newGenre.trim()) return;
    const updated = [...phases];
    if (!updated[idx].genres.includes(newGenre.trim())) {
      updated[idx].genres = [...updated[idx].genres, newGenre.trim()];
      savePhases(updated);
    }
    setNewGenre('');
  };

  const removeGenreFromPhase = (phaseIdx, genreIdx) => {
    const updated = [...phases];
    updated[phaseIdx].genres = updated[phaseIdx].genres.filter((_, i) => i !== genreIdx);
    savePhases(updated);
  };

  const allGenres = [...new Set(phases.flatMap((p) => p.genres))];

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-accent animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <Sparkles className="w-8 h-8 text-accent" />
            Genre Evolution
          </h1>
          <p className="text-gray-400 mt-1">
            Map how your taste changed across the decades — each phase tells a story
          </p>
          <div className="flex gap-4 mt-2">
            <span className="text-sm text-accent">{phases.length} eras</span>
            <span className="text-sm text-gray-500">·</span>
            <span className="text-sm text-accent">{allGenres.length} genres discovered</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={persistToServer}
            disabled={saving}
            className="px-4 py-2 bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white rounded-lg flex items-center gap-2 transition-colors text-sm"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Saving...' : 'Save'}
          </button>
          {saveMessage && <span className="text-green-400 text-sm">{saveMessage}</span>}
          <button
            onClick={addPhase}
            className="px-4 py-2 bg-accent hover:bg-accent/80 text-white rounded-lg flex items-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Era
          </button>
        </div>
      </div>

      {/* Genre Legend */}
      {allGenres.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {allGenres.map((g) => (
            <span
              key={g}
              className="px-3 py-1 rounded-full text-xs font-medium text-white"
              style={{ backgroundColor: getGenreColor(g) + 'cc' }}
            >
              {g}
            </span>
          ))}
        </div>
      )}

      {/* ═══ VISUAL TIMELINE BAR ═══ */}
      {phases.length > 0 && (
        <div className="bg-primary-light/50 border border-white/10 rounded-xl p-6">
          <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4">Your Musical Journey</h3>
          <div className="flex items-end gap-1 h-32">
            {phases.map((phase, idx) => {
              const maxGenres = Math.max(...phases.map(p => p.genres.length), 1);
              const barHeight = phase.genres.length > 0 ? Math.max((phase.genres.length / maxGenres) * 100, 20) : 10;
              return (
                <div
                  key={idx}
                  className="flex-1 flex flex-col items-center gap-1 group cursor-pointer"
                  onClick={() => setEditing(editing === idx ? null : idx)}
                >
                  {/* Stacked genre colors */}
                  <div
                    className="w-full rounded-t-lg transition-all duration-300 group-hover:opacity-80 relative overflow-hidden"
                    style={{ height: `${barHeight}%`, minHeight: '12px' }}
                  >
                    {phase.genres.length > 0 ? (
                      phase.genres.map((g, gi) => (
                        <div
                          key={gi}
                          style={{
                            backgroundColor: getGenreColor(g),
                            height: `${100 / phase.genres.length}%`,
                            minHeight: '4px',
                            opacity: 0.85,
                          }}
                        />
                      ))
                    ) : (
                      <div className="w-full h-full bg-white/10 rounded-t-lg" />
                    )}
                  </div>
                  {/* Year label */}
                  <span className="text-xs text-gray-500 group-hover:text-accent transition-colors whitespace-nowrap">
                    {phase.startYear || '?'}
                  </span>
                </div>
              );
            })}
          </div>
          {/* Era labels below */}
          <div className="flex gap-1 mt-2">
            {phases.map((phase, idx) => (
              <div key={idx} className="flex-1 text-center">
                <span className="text-xs text-gray-600 truncate block">{phase.era}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Timeline */}
      <div className="relative">
        <div className="absolute left-8 top-0 bottom-0 w-0.5 bg-gradient-to-b from-accent via-secondary to-accent/20" />

        <div className="space-y-8">
          {phases.map((phase, idx) => {
            const isEditing = editing === idx;

            return (
              <div key={idx} className="relative flex gap-6">
                <div className="relative z-10 flex-shrink-0">
                  <div
                    className="w-16 h-16 rounded-full bg-primary-light border-2 border-accent flex items-center justify-center cursor-pointer hover:scale-110 transition-transform"
                    onClick={() => setEditing(isEditing ? null : idx)}
                  >
                    <span className="text-xs font-bold text-accent">
                      {phase.startYear || '?'}
                    </span>
                  </div>
                </div>

                <div
                  className={`flex-1 bg-primary-light/50 rounded-xl border transition-all ${
                    isEditing ? 'border-accent shadow-lg shadow-accent/10' : 'border-white/10'
                  }`}
                >
                  <div className="p-5">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        {isEditing ? (
                          <input
                            type="text"
                            value={phase.era}
                            onChange={(e) => updatePhase(idx, 'era', e.target.value)}
                            placeholder="Era name (e.g., 'The Brooklyn Years')"
                            className="text-xl font-bold bg-transparent border-b border-accent/50 text-white w-full focus:outline-none focus:border-accent pb-1"
                          />
                        ) : (
                          <h3 className="text-xl font-bold text-white">
                            {phase.era || 'Untitled Era'}
                          </h3>
                        )}

                        <div className="flex items-center gap-4 mt-1 text-sm text-gray-400">
                          {isEditing ? (
                            <div className="flex items-center gap-2">
                              <Calendar className="w-3 h-3" />
                              <input type="text" value={phase.startYear} onChange={(e) => updatePhase(idx, 'startYear', e.target.value)} placeholder="Start" className="w-16 bg-transparent border-b border-white/20 text-gray-300 focus:outline-none focus:border-accent text-center" />
                              <span>-</span>
                              <input type="text" value={phase.endYear} onChange={(e) => updatePhase(idx, 'endYear', e.target.value)} placeholder="End" className="w-16 bg-transparent border-b border-white/20 text-gray-300 focus:outline-none focus:border-accent text-center" />
                            </div>
                          ) : (
                            phase.startYear && (
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                {phase.startYear}{phase.endYear && ` - ${phase.endYear}`}
                              </span>
                            )
                          )}

                          {isEditing ? (
                            <div className="flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              <input type="text" value={phase.location || ''} onChange={(e) => updatePhase(idx, 'location', e.target.value)} placeholder="Location" className="w-32 bg-transparent border-b border-white/20 text-gray-300 focus:outline-none focus:border-accent" />
                            </div>
                          ) : (
                            phase.location && (
                              <span className="flex items-center gap-1">
                                <MapPin className="w-3 h-3" />
                                {phase.location}
                              </span>
                            )
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button onClick={() => setEditing(isEditing ? null : idx)} className="p-1.5 text-gray-400 hover:text-accent transition-colors">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button onClick={() => removePhase(idx)} className="p-1.5 text-gray-400 hover:text-red-400 transition-colors">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Genres */}
                    <div className="flex flex-wrap gap-2 mb-3">
                      {phase.genres.map((g, gi) => (
                        <span
                          key={gi}
                          className="px-3 py-1 rounded-full text-xs font-medium text-white flex items-center gap-1 group"
                          style={{ backgroundColor: getGenreColor(g) + 'cc' }}
                        >
                          <Music className="w-3 h-3" />
                          {g}
                          {isEditing && (
                            <button onClick={() => removeGenreFromPhase(idx, gi)} className="ml-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      ))}
                      {isEditing && (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={newGenre}
                            onChange={(e) => setNewGenre(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && addGenreToPhase(idx)}
                            placeholder="Add genre..."
                            className="px-3 py-1 rounded-full text-xs bg-white/5 border border-white/20 text-gray-300 focus:outline-none focus:border-accent w-28"
                          />
                          <button onClick={() => addGenreToPhase(idx)} className="p-1 text-accent hover:text-accent/80">
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Trigger event */}
                    {isEditing ? (
                      <textarea
                        value={phase.triggerEvent}
                        onChange={(e) => updatePhase(idx, 'triggerEvent', e.target.value)}
                        placeholder="What triggered this shift? (e.g., 'Moved to Brooklyn, started going to shows at Death by Audio...')"
                        rows={3}
                        className="w-full bg-white/5 border border-white/10 rounded-lg p-3 text-gray-300 text-sm focus:outline-none focus:border-accent resize-none"
                      />
                    ) : (
                      phase.triggerEvent && (
                        <p className="text-gray-400 text-sm leading-relaxed">
                          <ChevronRight className="w-3 h-3 inline mr-1 text-accent" />
                          {phase.triggerEvent}
                        </p>
                      )
                    )}

                    {/* Related artists */}
                    {!isEditing && phase.genres.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-white/5">
                        <p className="text-xs text-gray-500 mb-1">Artists from this era:</p>
                        <div className="flex flex-wrap gap-1">
                          {artists
                            .filter((a) => {
                              const dy = a.discoveryYear || a.discovery_year;
                              if (!dy) return false;
                              const start = parseInt(phase.startYear) || 0;
                              const end = parseInt(phase.endYear) || 9999;
                              return dy >= start && dy <= end;
                            })
                            .slice(0, 8)
                            .map((a) => (
                              <span key={a.id} className="px-2 py-0.5 bg-white/5 rounded text-xs text-gray-300">
                                {a.name}
                              </span>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {phases.length > 0 && (
          <div className="relative flex gap-6 mt-8">
            <div className="relative z-10 flex-shrink-0">
              <button onClick={addPhase} className="w-16 h-16 rounded-full bg-primary-light border-2 border-dashed border-white/20 flex items-center justify-center hover:border-accent transition-colors">
                <Plus className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <div className="flex items-center">
              <p className="text-gray-500 text-sm">Add another era to your journey...</p>
            </div>
          </div>
        )}
      </div>

      {/* Empty state */}
      {phases.length === 0 && (
        <div className="text-center py-16">
          <Sparkles className="w-16 h-16 text-accent mx-auto mb-4 opacity-50" />
          <h2 className="text-xl font-bold text-white mb-2">Map Your Genre Evolution</h2>
          <p className="text-gray-400 mb-6 max-w-md mx-auto">
            Chart how your music taste evolved over time. Each era marks a shift in what you were listening to and why.
          </p>
          <button onClick={addPhase} className="px-6 py-3 bg-accent hover:bg-accent/80 text-white rounded-lg font-medium transition-colors">
            Start Your Timeline
          </button>
        </div>
      )}
    </div>
  );
}

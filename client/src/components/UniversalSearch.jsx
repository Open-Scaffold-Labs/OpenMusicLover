import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, X, Music, Disc3, BookOpen, Ticket, Calendar, Mic2, Loader2, MapPin } from 'lucide-react';
import { get } from '../utils/api';

export default function UniversalSearch({ onNavigate }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef(null);
  const containerRef = useRef(null);

  // Keyboard shortcut: Cmd+K or Ctrl+K
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setOpen(true);
      }
      if (e.key === 'Escape') {
        setOpen(false);
        setQuery('');
        setResults(null);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Focus input when opened
  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  // Click outside to close
  useEffect(() => {
    if (!open) return;

    const handler = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
        setResults(null);
      }
    };

    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  // Debounced search
  useEffect(() => {
    if (!query || query.length < 2) {
      setResults(null);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await get(`/search?q=${encodeURIComponent(query)}`);
        setResults(res);
      } catch (e) {
        console.error('Search failed:', e);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  const handleSelect = (page, id) => {
    setOpen(false);
    setQuery('');
    setResults(null);
    onNavigate(page, id);
  };

  const totalResults = results
    ? (results?.artists?.length || 0) +
      (results?.catalogArtists?.length || 0) +
      (results?.albums?.length || 0) +
      (results?.stories?.length || 0) +
      (results?.concerts?.length || 0) +
      (results?.events?.length || 0) +
      (results?.venues?.length || 0)
    : 0;

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-gray-400 hover:bg-white/10 hover:text-white transition-colors text-sm"
        title="Search (⌘K)"
      >
        <Search className="w-4 h-4" />
        <span className="hidden md:inline">Search...</span>
        <kbd className="hidden md:inline text-xs bg-white/10 px-1.5 py-0.5 rounded ml-2">
          ⌘K
        </kbd>
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-black/60 backdrop-blur-sm">
      <div
        ref={containerRef}
        className="w-full max-w-2xl bg-primary-light border border-white/20 rounded-xl shadow-2xl overflow-hidden"
      >
        {/* Search input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10">
          <Search className="w-5 h-5 text-gray-400 flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search everything..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-transparent text-white text-lg placeholder-gray-500 focus:outline-none"
          />
          {loading && <Loader2 className="w-5 h-5 text-accent animate-spin" />}
          <button
            onClick={() => {
              setOpen(false);
              setQuery('');
              setResults(null);
            }}
            className="p-1 text-gray-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Results */}
        {results && (
          <div className="max-h-96 overflow-y-auto p-2">
            {totalResults === 0 && (
              <div className="text-center py-8 text-gray-400">
                <p>No results for "{query}"</p>
              </div>
            )}

            {/* Collection Artists */}
            {results.artists?.length > 0 && (
              <ResultSection title="My Collection" icon={Music}>
                {results.artists.map((a) => (
                  <ResultItem
                    key={`col-${a.id}`}
                    onClick={() => handleSelect('artists', a.id)}
                    image={a.image_url}
                    title={a.name}
                    subtitle="In your collection"
                  />
                ))}
              </ResultSection>
            )}

            {/* Catalog Artists */}
            {results.catalogArtists?.length > 0 && (
              <ResultSection title="Artist Catalog" icon={Mic2}>
                {results.catalogArtists.map((a) => (
                  <ResultItem
                    key={`cat-${a.id}`}
                    onClick={() => handleSelect('artists', a.id)}
                    image={a.image_url}
                    title={a.name}
                    subtitle={a.genre || 'Artist'}
                  />
                ))}
              </ResultSection>
            )}

            {/* Albums */}
            {results.albums?.length > 0 && (
              <ResultSection title="Albums" icon={Disc3}>
                {results.albums.map((a) => (
                  <ResultItem
                    key={`alb-${a.id}`}
                    onClick={() => handleSelect('collection')}
                    image={a.image_url}
                    title={a.title}
                    subtitle={a.artist_name}
                  />
                ))}
              </ResultSection>
            )}

            {/* Stories */}
            {results.stories?.length > 0 && (
              <ResultSection title="Stories" icon={BookOpen}>
                {results.stories.map((s) => (
                  <ResultItem
                    key={`st-${s.id}`}
                    onClick={() => handleSelect('stories')}
                    title={s.title}
                    subtitle={s.category}
                  />
                ))}
              </ResultSection>
            )}

            {/* Concerts */}
            {results.concerts?.length > 0 && (
              <ResultSection title="Concerts" icon={Ticket}>
                {results.concerts.map((c) => (
                  <ResultItem
                    key={`con-${c.id}`}
                    onClick={() => handleSelect('concerts')}
                    title={c.artist_name}
                    subtitle={`${c.venue}${c.city ? `, ${c.city}` : ''}`}
                  />
                ))}
              </ResultSection>
            )}

            {/* Events */}
            {results.events?.length > 0 && (
              <ResultSection title="Upcoming Shows" icon={Calendar}>
                {results.events.map((e) => (
                  <ResultItem
                    key={`ev-${e.id}`}
                    onClick={() => handleSelect('events')}
                    title={e.artist_name || e.title}
                    subtitle={`${e.venue_name}${e.venue_city ? `, ${e.venue_city}` : ''}`}
                  />
                ))}
              </ResultSection>
            )}

            {/* Venues */}
            {results.venues?.length > 0 && (
              <ResultSection title="Venues" icon={MapPin}>
                {results.venues.map((v) => (
                  <ResultItem
                    key={`ven-${v.id}`}
                    onClick={() => handleSelect('venues', v.id)}
                    title={v.name}
                    subtitle={`${v.city}${v.country ? `, ${v.country}` : ''}`}
                  />
                ))}
              </ResultSection>
            )}
          </div>
        )}

        {!results && query.length < 2 && (
          <div className="p-6 text-center text-gray-500 text-sm">
            Type at least 2 characters to search across your entire music world
          </div>
        )}
      </div>
    </div>
  );
}

function ResultSection({ title, icon: Icon, children }) {
  return (
    <div className="mb-2">
      <div className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">
        <Icon className="w-3.5 h-3.5" />
        {title}
      </div>
      {children}
    </div>
  );
}

function ResultItem({ onClick, image, title, subtitle }) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-white/10 transition-colors text-left"
    >
      {image ? (
        <div className="w-8 h-8 rounded overflow-hidden flex-shrink-0 bg-white/5">
          <img src={image} alt="" className="w-full h-full object-cover" />
        </div>
      ) : (
        <div className="w-8 h-8 rounded bg-white/5 flex-shrink-0" />
      )}
      <div className="flex-1 min-w-0">
        <p className="text-white text-sm font-medium truncate">{title}</p>
        {subtitle && <p className="text-gray-400 text-xs truncate">{subtitle}</p>}
      </div>
    </button>
  );
}

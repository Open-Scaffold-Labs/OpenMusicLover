import React, { useState, useMemo } from 'react';
import { Compass, ExternalLink, Search, Newspaper, Mic, Radio, Globe, BookOpen, Plug, Database, Activity, CheckCircle, Circle, Zap } from 'lucide-react';

// MCP Connector definitions
const MCP_CONNECTORS = [
  {
    id: 'discogs',
    name: 'Discogs',
    description: 'World\'s largest music database. Import your collection, get release details, market values.',
    status: 'available',
    capabilities: ['Collection Import', 'Release Data', 'Market Values', 'Label Info'],
    icon: '📀',
    color: '#333',
  },
  {
    id: 'musicbrainz',
    name: 'MusicBrainz',
    description: 'Open music encyclopedia. Accurate metadata, recording relationships, and credits.',
    status: 'available',
    capabilities: ['Artist Metadata', 'Recording Credits', 'Release Groups', 'Genre Tags'],
    icon: '🎵',
    color: '#BA478F',
  },
  {
    id: 'lastfm',
    name: 'Last.fm',
    description: 'Scrobbling and listening history. Import your play counts and discover patterns.',
    status: 'available',
    capabilities: ['Listening History', 'Play Counts', 'Similar Artists', 'Weekly Charts'],
    icon: '📊',
    color: '#D51007',
  },
  {
    id: 'spotify',
    name: 'Spotify',
    description: 'Sync your playlists, saved albums, and listening stats from Spotify.',
    status: 'coming_soon',
    capabilities: ['Playlist Sync', 'Saved Albums', 'Top Artists', 'Audio Features'],
    icon: '🟢',
    color: '#1DB954',
  },
  {
    id: 'songkick',
    name: 'Songkick',
    description: 'Concert tracking and live event discovery. Import past concerts.',
    status: 'coming_soon',
    capabilities: ['Concert History', 'Tour Alerts', 'Venue Info', 'Setlists'],
    icon: '🎤',
    color: '#F80046',
  },
  {
    id: 'bandsintown',
    name: 'Bandsintown',
    description: 'Live music alerts based on your collection artists. Never miss a show.',
    status: 'coming_soon',
    capabilities: ['Tour Tracking', 'RSVP Events', 'Local Shows', 'Artist Alerts'],
    icon: '🎪',
    color: '#00CEC8',
  },
  {
    id: 'apple_music',
    name: 'Apple Music / iTunes',
    description: 'Search and import album data, track listings, and cover art from iTunes.',
    status: 'connected',
    capabilities: ['Album Search', 'Track Import', 'Cover Art', 'Preview URLs'],
    icon: '🍎',
    color: '#FC3C44',
  },
];

const EDITORIAL_SOURCES = [
  // Discovery Blogs
  { id: 1, name: 'Obscure Sound', url: 'https://obscuresound.com', description: 'Underground and alternative music discovery', category: 'Discovery' },
  { id: 2, name: 'Indie Shuffle', url: 'https://www.indieshuffleblog.com', description: 'Curated indie and electronic tracks daily', category: 'Discovery' },
  { id: 3, name: 'The Line of Best Fit', url: 'https://www.thelineofbestfit.com', description: 'Independent music journalism and reviews', category: 'Discovery' },
  { id: 4, name: 'EARMILK', url: 'https://www.earmilk.com', description: 'Emerging artists and experimental sounds', category: 'Discovery' },
  { id: 5, name: 'Atwood Magazine', url: 'https://www.atwoodmagazine.com', description: 'Artist spotlights and music discovery magazine', category: 'Discovery' },

  // Storytelling & Songwriting
  { id: 6, name: 'Two Story Melody', url: 'https://www.twostorymelody.com', description: 'Music narratives and behind-the-songs stories', category: 'Storytelling' },
  { id: 7, name: 'Song Exploder', url: 'https://www.songexploder.net', description: 'Artists breaking down their creative process', category: 'Storytelling' },
  { id: 8, name: 'Hype Machine', url: 'https://hypemachine.com', description: 'Music bloggers and editorial curation platform', category: 'Storytelling' },

  // Live & Concert
  { id: 9, name: 'BrooklynVegan', url: 'https://www.brooklynvegan.com', description: 'Concert listings and live music coverage', category: 'Live' },
  { id: 10, name: 'Oh My Rockness', url: 'https://ohmyrockness.com', description: 'NYC concert guide and music discovery', category: 'Live' },
  { id: 11, name: 'Ones To Watch', url: 'https://www.onestowatch.com', description: 'Emerging artists and live performance coverage', category: 'Live' },
  { id: 12, name: 'Songkick Blog', url: 'https://www.songkick.com/articles', description: 'Concert announcements and tour insights', category: 'Live' },

  // Artist Development
  { id: 13, name: 'Indie on the Move', url: 'https://www.indieonthemove.com', description: 'Independent artist resources and opportunities', category: 'Industry' },
  { id: 14, name: 'A&R Factory', url: 'https://www.arfactory.com', description: 'Music industry insight and talent development', category: 'Industry' },
  { id: 15, name: 'Kings of A&R', url: 'https://kingsofar.com', description: 'Artist development and music business strategy', category: 'Industry' },
  { id: 16, name: 'Indie Music Academy', url: 'https://www.indiemusicacademy.com', description: 'Education for independent artists and musicians', category: 'Industry' },

  // Genre Niches
  { id: 17, name: 'Aquarium Drunkard', url: 'https://www.aquariumdrunkard.com', description: 'Psych, folk, and experimental music editorial', category: 'Genre' },
  { id: 18, name: 'No Depression', url: 'https://www.nodepression.com', description: 'Americana, country, and roots music coverage', category: 'Genre' },
  { id: 19, name: '2DopeBoyz', url: 'https://2dopeboyz.com', description: 'Hip-hop news, reviews, and mixtape releases', category: 'Genre' },
  { id: 20, name: 'Japanese Breakfast Blog', url: 'https://www.japanesebreakfast.com/journal', description: 'Asian indie, experimental, and alternative music', category: 'Genre' },
];

const CATEGORIES = [
  { value: 'All', label: 'All Sources', icon: Globe },
  { value: 'Discovery', label: 'Discovery Blogs', icon: Compass },
  { value: 'Storytelling', label: 'Storytelling', icon: BookOpen },
  { value: 'Live', label: 'Live & Concert', icon: Radio },
  { value: 'Industry', label: 'Artist Development', icon: Mic },
  { value: 'Genre', label: 'Genre Niches', icon: Newspaper },
];

function Discover({ onNavigate }) {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('editorial');
  const handleDiscogsImport = () => {
    // Link to Discogs import flow
    window.open('https://www.discogs.com/user/login', '_blank');
  };

  const handleMusicBrainzSearch = () => {
    // Link to MusicBrainz search
    window.open('https://musicbrainz.org/search', '_blank');
  };

  const handleLastfmImport = () => {
    // Link to Last.fm import
    window.open('https://www.last.fm', '_blank');
  };

  const handleAppleMusicSearch = () => {
    // Link to Apple Music / iTunes search
    window.open('https://music.apple.com', '_blank');
  };

  const filteredSources = useMemo(() => {
    return EDITORIAL_SOURCES.filter((source) => {
      const matchesCategory = selectedCategory === 'All' || source.category === selectedCategory;
      const matchesSearch = source.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                           source.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [selectedCategory, searchQuery]);

  const getCategoryIcon = (category) => {
    const config = CATEGORIES.find((c) => c.value === category);
    const Icon = config?.icon || Globe;
    return Icon;
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div>
        <div className="flex items-center gap-3 mb-2">
          <Compass className="w-8 h-8 text-accent" />
          <h1 className="text-4xl font-bold text-white">Discover</h1>
        </div>
        <p className="text-gray-400">Curated editorial sources matched to your taste</p>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-1 bg-white/5 rounded-lg p-1">
        {[
          { id: 'editorial', label: 'Editorial Sources', icon: Newspaper },
          { id: 'connectors', label: 'MCP Connectors', icon: Plug },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              activeTab === tab.id ? 'bg-accent text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* ============ MCP CONNECTORS TAB ============ */}
      {activeTab === 'connectors' && (
        <div className="space-y-6">
          <div className="bg-accent/10 border border-accent/30 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-2">
              <Zap className="w-4 h-4 text-accent" />
              <span className="text-accent font-medium text-sm">Model Context Protocol</span>
            </div>
            <p className="text-gray-300 text-sm leading-relaxed">
              OML connects to external expertise hubs through MCP — the universal plug system for AI-native apps. Each connector enriches your collection with metadata, history, and recommendations without building proprietary databases.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MCP_CONNECTORS.map(connector => (
                <div
                  key={connector.id}
                  className={`bg-white/5 border rounded-xl p-5 transition-all ${
                    connector.status === 'connected'
                      ? 'border-green-500/30 bg-green-500/5'
                      : 'border-white/10 hover:border-accent/30'
                  }`}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <span className="text-3xl">{connector.icon}</span>
                      <div>
                        <h3 className="font-semibold text-white">{connector.name}</h3>
                        <div className="flex items-center gap-1 mt-0.5">
                          {connector.status === 'connected' && (
                            <span className="flex items-center gap-1 text-xs text-green-400">
                              <CheckCircle className="w-3 h-3" /> Connected
                            </span>
                          )}
                          {connector.status === 'available' && (
                            <span className="flex items-center gap-1 text-xs text-accent">
                              <Circle className="w-3 h-3" /> Available
                            </span>
                          )}
                          {connector.status === 'coming_soon' && (
                            <span className="flex items-center gap-1 text-xs text-gray-500">
                              <Circle className="w-3 h-3" /> Coming Soon
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <p className="text-gray-400 text-sm mb-3">{connector.description}</p>

                  <div className="flex flex-wrap gap-1 mb-4">
                    {connector.capabilities.map(cap => (
                      <span key={cap} className="px-2 py-0.5 bg-white/5 border border-white/10 rounded text-xs text-gray-400">
                        {cap}
                      </span>
                    ))}
                  </div>

                  {/* Discogs - Search & Import */}
                  {connector.id === 'discogs' && (
                    <button
                      onClick={handleDiscogsImport}
                      className="w-full py-2 bg-accent hover:bg-accent/80 text-white text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
                    >
                      <ExternalLink className="w-4 h-4" /> Search Discogs
                    </button>
                  )}

                  {/* MusicBrainz - Search */}
                  {connector.id === 'musicbrainz' && (
                    <button
                      onClick={handleMusicBrainzSearch}
                      className="w-full py-2 bg-accent hover:bg-accent/80 text-white text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
                    >
                      <ExternalLink className="w-4 h-4" /> Search Metadata
                    </button>
                  )}

                  {/* Last.fm - Import History */}
                  {connector.id === 'lastfm' && (
                    <button
                      onClick={handleLastfmImport}
                      className="w-full py-2 bg-accent hover:bg-accent/80 text-white text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
                    >
                      <ExternalLink className="w-4 h-4" /> Import History
                    </button>
                  )}

                  {/* Apple Music - Search Albums */}
                  {connector.id === 'apple_music' && (
                    <button
                      onClick={handleAppleMusicSearch}
                      className="w-full py-2 bg-green-500/20 border border-green-500/30 hover:bg-green-500/30 text-green-400 text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
                    >
                      <CheckCircle className="w-4 h-4" /> Search iTunes
                    </button>
                  )}

                  {/* Spotify, Songkick, Bandsintown - Coming Soon */}
                  {['spotify', 'songkick', 'bandsintown'].includes(connector.id) && (
                    <div className="w-full py-2 bg-white/5 text-gray-500 text-sm rounded-lg text-center cursor-not-allowed">
                      Coming in Phase 2
                    </div>
                  )}
                </div>
            ))}
          </div>
        </div>
      )}

      {/* ============ EDITORIAL SOURCES TAB ============ */}
      {activeTab === 'editorial' && (
      <>
      {/* Callout */}
      <div className="bg-accent/10 border border-accent/30 rounded-lg p-4">
        <p className="text-accent text-sm leading-relaxed">
          Music discovery still flows through editorial niches, not just streaming algorithms. Build your taste graph from trusted voices.
        </p>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-500" />
        <input
          type="text"
          placeholder="Search sources by name or description..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-white/5 border border-white/10 rounded-lg pl-12 pr-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-accent/50 transition-colors"
        />
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            onClick={() => setSelectedCategory(value)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all ${
              selectedCategory === value
                ? 'bg-accent text-white'
                : 'bg-white/5 text-gray-300 border border-white/10 hover:bg-white/10'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Sources Grid */}
      <div>
        {filteredSources.length === 0 ? (
          <div className="bg-white/5 border border-white/10 rounded-lg p-12 text-center">
            <Globe className="w-12 h-12 mx-auto mb-3 text-gray-600" />
            <p className="text-gray-400">No sources found matching your search.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredSources.map((source) => {
              const CategoryIcon = getCategoryIcon(source.category);
              return (
                <div
                  key={source.id}
                  className="bg-white/5 border border-white/10 rounded-lg p-5 hover:bg-white/10 hover:border-accent/30 transition-all group"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <CategoryIcon className="w-5 h-5 text-accent flex-shrink-0" />
                      <span className="text-xs font-semibold text-accent bg-accent/10 px-2.5 py-1 rounded">
                        {source.category}
                      </span>
                    </div>
                  </div>
                  <h3 className="font-semibold text-white mb-2 group-hover:text-accent transition-colors">
                    {source.name}
                  </h3>
                  <p className="text-gray-400 text-sm mb-4 line-clamp-2">
                    {source.description}
                  </p>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-accent hover:text-accent-dark text-sm font-medium transition-colors"
                  >
                    Open <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Results Counter */}
      <div className="text-center text-gray-400 text-sm">
        Showing {filteredSources.length} of {EDITORIAL_SOURCES.length} sources
      </div>
      </>
      )}
    </div>
  );
}

export default Discover;

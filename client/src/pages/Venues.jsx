import React, { useState, useEffect } from 'react';
import {
  MapPin, Search, Users, Calendar, Clock, Star, ChevronRight,
  ChevronLeft, Ticket, Armchair, Car, Accessibility, Globe, Phone,
  Music, Building2, TreePine, LayoutGrid, Sparkles, Radar, TrendingUp, Zap, Filter as FilterIcon,
} from 'lucide-react';
import { get, post } from '../utils/api';
import { formatDate, safeDate } from '../utils/formatters';
import SeatMap from '../components/SeatMap';
import CoverImage from '../components/CoverImage';
import FollowButton from '../components/FollowButton';

const VENUE_TYPE_ICONS = {
  arena: Building2,
  club: Music,
  amphitheatre: TreePine,
  stadium: LayoutGrid,
};

const VENUE_TYPE_LABELS = {
  arena: 'Arena',
  club: 'Club / Theater',
  amphitheatre: 'Amphitheatre',
  stadium: 'Stadium',
};

function Venues({ onNavigate }) {
  const [venues, setVenues] = useState([]);
  const [selectedVenue, setSelectedVenue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [selectedSection, setSelectedSection] = useState(null);

  // ScoutLight state
  const [scoutResults, setScoutResults] = useState(null);
  const [scoutLoading, setScoutLoading] = useState(false);
  const [scoutSettings, setScoutSettings] = useState({
    emerging_only: true,
    capacity_match: true,
    genre_focus: '',
  });
  const [showScoutLight, setShowScoutLight] = useState(false);
  const [venueDna, setVenueDna] = useState([]);
  const [trendingArtists, setTrendingArtists] = useState([]);

  useEffect(() => {
    const fetchVenues = async () => {
      try {
        const data = await get('/venues');
        setVenues(Array.isArray(data) ? data : data.data || []);
      } catch (err) {
        console.error('Error fetching venues:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchVenues();
  }, []);

  const loadVenueDetail = async (venueId) => {
    try {
      setSelectedSection(null);
      const data = await get(`/venues/${venueId}`);
      setSelectedVenue(data);
    } catch (err) {
      console.error('Error loading venue:', err);
    }
  };

  const loadVenueDna = async (venueId) => {
    try {
      const data = await get(`/artist-catalog/scoutlight/genres/${venueId}`);
      setVenueDna(data);
    } catch (err) {
      console.error('Error loading venue DNA:', err);
    }
  };

  const loadTrendingArtists = async () => {
    try {
      const data = await get('/artist-catalog/scoutlight/trending');
      setTrendingArtists(Array.isArray(data) ? data : data.data || []);
    } catch (err) {
      console.error('Error loading trending artists:', err);
    }
  };

  const handleScoutLight = async () => {
    if (!selectedVenue) return;

    setScoutLoading(true);
    try {
      const payload = {
        venue_id: selectedVenue.id,
        ...(scoutSettings.genre_focus && { genre_focus: scoutSettings.genre_focus }),
        capacity_match: scoutSettings.capacity_match,
        emerging_only: scoutSettings.emerging_only,
        limit: 12,
      };

      const data = await post('/artist-catalog/scoutlight', payload);
      setScoutResults(data);
    } catch (err) {
      console.error('Error running ScoutLight:', err);
    } finally {
      setScoutLoading(false);
    }
  };

  const handleScoutLightOpen = async () => {
    setShowScoutLight(true);
    if (selectedVenue && venueDna.length === 0) {
      await loadVenueDna(selectedVenue.id);
    }
    if (trendingArtists.length === 0) {
      await loadTrendingArtists();
    }
  };

  const filteredVenues = venues.filter(v => {
    const matchesSearch = !searchQuery ||
      v.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      v.city?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      v.state?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = filterType === 'all' || v.venue_type === filterType;
    return matchesSearch && matchesType;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-accent"></div>
      </div>
    );
  }

  // ─── VENUE DETAIL VIEW ───
  if (selectedVenue) {
    const v = selectedVenue;
    return (
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <button onClick={() => setSelectedVenue(null)} className="text-accent text-sm hover:underline flex items-center gap-1">
          <ChevronLeft className="w-4 h-4" /> All Venues
        </button>

        {/* Hero */}
        <div className="relative rounded-2xl overflow-hidden h-64">
          <CoverImage
            src={v.image_url}
            alt={v.name}
            variant="venue"
            fallbackLabel={v.name}
            iconSize="lg"
            className="w-full h-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
          <div className="absolute bottom-0 left-0 p-6">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs bg-accent/20 text-accent px-2 py-0.5 rounded-full uppercase tracking-wider">
                {VENUE_TYPE_LABELS[v.venue_type] || v.venue_type}
              </span>
              <span className="text-xs text-gray-300 flex items-center gap-1">
                <Users className="w-3 h-3" /> Capacity: {v.capacity?.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-3xl font-bold text-white">{v.name}</h1>
              <FollowButton followeeType="venue" followeeId={v.id} small />
            </div>
            <p className="text-gray-300 flex items-center gap-1 mt-1">
              <MapPin className="w-4 h-4" /> {v.address}, {v.city}, {v.state} {v.zip}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-6">
          {/* Main Column */}
          <div className="col-span-2 space-y-6">
            {/* About */}
            {v.description && (
              <div className="bg-white/5 border border-white/10 rounded-xl p-5">
                <h3 className="text-lg font-bold text-white mb-2">About</h3>
                <p className="text-gray-300 text-sm leading-relaxed">{v.description}</p>
              </div>
            )}

            {/* Seat Map / Sections */}
            <div className="bg-white/5 border border-white/10 rounded-xl p-5">
              <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <Armchair className="w-5 h-5 text-accent" />
                Seat Map
              </h3>

              {/* Interactive SVG seat map */}
              <div className="bg-black/30 rounded-xl p-4 mb-4">
                <SeatMap
                  venueType={v.venue_type}
                  sections={v.sections || []}
                  venueName={v.name}
                  selectedSection={selectedSection}
                  onSelectSection={(s) => setSelectedSection(selectedSection?.id === s.id ? null : s)}
                />
              </div>

              {/* Selected section detail */}
              {selectedSection && (
                <div className="mb-4 p-4 rounded-lg border-2 transition-all" style={{ borderColor: selectedSection.color || '#3B82F6', backgroundColor: `${selectedSection.color || '#3B82F6'}10` }}>
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-white font-bold text-lg flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: selectedSection.color || '#3B82F6' }} />
                        {selectedSection.name}
                      </h4>
                      <p className="text-gray-400 text-sm mt-1">
                        {selectedSection.capacity?.toLocaleString()} {selectedSection.section_type === 'standing' ? 'standing capacity' : 'seats'}
                        {selectedSection.row_count && selectedSection.seats_per_row ? ` · ${selectedSection.row_count} rows × ${selectedSection.seats_per_row} seats` : ''}
                      </p>
                    </div>
                    <span className="text-xs uppercase tracking-wider px-2 py-1 rounded-full bg-white/10 text-gray-300 capitalize">
                      {selectedSection.section_type}
                    </span>
                  </div>
                </div>
              )}

              {/* Section legend */}
              <div className="flex flex-wrap gap-4">
                {(v.sections || []).map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setSelectedSection(selectedSection?.id === s.id ? null : s)}
                    className={`flex items-center gap-2 text-sm px-3 py-1.5 rounded-full border transition-all ${
                      selectedSection?.id === s.id
                        ? 'border-white/30 bg-white/10 text-white'
                        : 'border-white/5 text-gray-400 hover:text-white hover:border-white/20'
                    }`}
                  >
                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color || '#3B82F6' }} />
                    {s.name}
                    <span className="text-gray-500 text-xs">{s.capacity?.toLocaleString()}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Upcoming Events */}
            {v.upcomingEvents && v.upcomingEvents.length > 0 && (
              <div className="bg-white/5 border border-white/10 rounded-xl p-5">
                <h3 className="text-lg font-bold text-white mb-3 flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-accent" />
                  Upcoming Events
                </h3>
                <div className="space-y-2">
                  {v.upcomingEvents.map((ev) => (
                    <button
                      key={ev.id}
                      onClick={() => onNavigate('tickets')}
                      className="w-full flex items-center gap-4 p-3 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-left"
                    >
                      <CoverImage src={ev.image_url} alt="" variant="event" iconSize="sm" showLabel={false} className="w-12 h-12 rounded-lg flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-white font-medium text-sm truncate">{ev.title}</p>
                        <div className="flex items-center gap-3 text-xs text-gray-400 mt-0.5">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {safeDate(ev.event_date)?.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                          </span>
                          {ev.start_time && (
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {new Date('2000-01-01T' + ev.start_time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                            </span>
                          )}
                        </div>
                      </div>
                      <Ticket className="w-4 h-4 text-accent flex-shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-4">
            {/* Quick Info */}
            <div className="bg-white/5 border border-white/10 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Venue Info</h3>
              {v.website && (
                <a href={v.website.match(/^https?:\/\//) ? v.website : `https://${v.website}`} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-2 text-accent text-sm hover:underline">
                  <Globe className="w-4 h-4" /> {v.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                </a>
              )}
              {v.phone && (
                <p className="flex items-center gap-2 text-gray-300 text-sm">
                  <Phone className="w-4 h-4 text-gray-500" /> {v.phone}
                </p>
              )}
              {v.age_policy && (
                <p className="flex items-center gap-2 text-gray-300 text-sm">
                  <Users className="w-4 h-4 text-gray-500" /> {v.age_policy}
                </p>
              )}
            </div>

            {/* Parking */}
            {v.parking_info && (
              <div className="bg-white/5 border border-white/10 rounded-xl p-5">
                <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2 mb-2">
                  <Car className="w-4 h-4 text-accent" /> Parking & Transit
                </h3>
                <p className="text-gray-400 text-sm leading-relaxed">{v.parking_info}</p>
              </div>
            )}

            {/* Accessibility */}
            {v.accessibility_info && (
              <div className="bg-white/5 border border-white/10 rounded-xl p-5">
                <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2 mb-2">
                  <Accessibility className="w-4 h-4 text-accent" /> Accessibility
                </h3>
                <p className="text-gray-400 text-sm leading-relaxed">{v.accessibility_info}</p>
              </div>
            )}

            {/* Find Tickets CTA */}
            <button
              onClick={() => onNavigate('tickets')}
              className="w-full py-3 bg-accent text-white rounded-xl font-medium hover:bg-accent/80 transition-colors flex items-center justify-center gap-2"
            >
              <Ticket className="w-5 h-5" /> Find Tickets at {v.name.split(' ')[0]}
            </button>
          </div>
        </div>

        {/* ScoutLight Section */}
        <div className="bg-gradient-to-br from-purple-500/5 to-accent/5 border border-purple-500/10 rounded-2xl p-6 space-y-6">
          {/* Header */}
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-2xl font-bold text-white flex items-center gap-2 mb-1">
                <Radar className="w-6 h-6 text-purple-400 animate-pulse" />
                ScoutLight
              </h3>
              <p className="text-gray-400 text-sm">AI-powered talent discovery for your venue</p>
            </div>
            <button
              onClick={handleScoutLightOpen}
              className="px-4 py-2 bg-purple-600/40 hover:bg-purple-600/60 text-purple-300 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" /> Find Artists
            </button>
          </div>

          {/* Expanded View */}
          {showScoutLight && (
            <div className="space-y-6 border-t border-white/10 pt-6">
              {/* Venue DNA */}
              <div>
                <h4 className="text-sm font-semibold text-white uppercase tracking-wider mb-3 flex items-center gap-2">
                  <Music className="w-4 h-4" /> Your Genre DNA
                </h4>
                {venueDna.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {venueDna.slice(0, 8).map((item) => (
                      <div
                        key={item.genre}
                        className="px-3 py-1 bg-white/10 rounded-full text-xs text-gray-300 border border-white/5 flex items-center gap-1"
                      >
                        <span className="font-medium">{item.genre}</span>
                        <span className="text-gray-500">×{item.count}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500 text-sm">Load venue data to analyze genres...</p>
                )}
              </div>

              {/* Filters */}
              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center gap-3 p-3 bg-white/5 rounded-lg cursor-pointer hover:bg-white/10 transition-colors">
                  <input
                    type="checkbox"
                    checked={scoutSettings.emerging_only}
                    onChange={(e) => setScoutSettings({ ...scoutSettings, emerging_only: e.target.checked })}
                    className="w-4 h-4"
                  />
                  <span className="text-sm text-gray-300">Emerging Artists Only</span>
                </label>
                <label className="flex items-center gap-3 p-3 bg-white/5 rounded-lg cursor-pointer hover:bg-white/10 transition-colors">
                  <input
                    type="checkbox"
                    checked={scoutSettings.capacity_match}
                    onChange={(e) => setScoutSettings({ ...scoutSettings, capacity_match: e.target.checked })}
                    className="w-4 h-4"
                  />
                  <span className="text-sm text-gray-300">Match Venue Size</span>
                </label>
              </div>

              {/* Scout Button */}
              <button
                onClick={handleScoutLight}
                disabled={scoutLoading}
                className="w-full py-3 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-600/50 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
              >
                {scoutLoading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-white"></div>
                    Scouting...
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" /> Scout Now
                  </>
                )}
              </button>

              {/* Results Grid */}
              {scoutResults && scoutResults.recommendations.length > 0 && (
                <div className="space-y-4">
                  <h4 className="text-sm font-semibold text-white uppercase tracking-wider">Recommended Artists</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {scoutResults.recommendations.map((artist) => (
                      <button
                        key={artist.id}
                        onClick={() => {
                          setSelectedVenue(null);
                          onNavigate('catalogArtist', artist.id);
                        }}
                        className="bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg p-4 text-left transition-all group"
                      >
                        <div className="flex gap-3 mb-3">
                          <div className="w-12 h-12 rounded-lg flex-shrink-0 overflow-hidden">
                            <CoverImage src={artist.image_url} alt={artist.name} variant="artist" showLabel={false} className="w-full h-full" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h5 className="text-white font-bold text-sm truncate">{artist.name}</h5>
                            {artist.primary_genre && (
                              <span className="text-xs px-2 py-0.5 bg-accent/20 text-accent rounded-full inline-block mt-1">
                                {artist.primary_genre}
                              </span>
                            )}
                          </div>
                          {artist.is_emerging && (
                            <span className="px-2 py-1 bg-green-500/20 text-green-400 text-xs rounded-full whitespace-nowrap">
                              Emerging
                            </span>
                          )}
                        </div>

                        <div className="space-y-2">
                          {/* Fit Score */}
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-gray-400">Fit Score</span>
                            <div className="flex gap-1">
                              {Array(10).fill(0).map((_, i) => (
                                <div
                                  key={i}
                                  className={`h-1.5 w-1 rounded-full ${i < Math.floor(artist.fit_score) ? 'bg-purple-500' : 'bg-white/10'}`}
                                />
                              ))}
                            </div>
                          </div>

                          {/* Match Reasons */}
                          <div className="flex flex-wrap gap-1">
                            {artist.match_reasons.map((reason, idx) => (
                              <span key={idx} className="text-xs px-2 py-0.5 bg-warm/10 text-warm rounded-full">
                                {reason}
                              </span>
                            ))}
                          </div>

                          {/* Bio */}
                          {artist.bio && (
                            <p className="text-xs text-gray-400 line-clamp-2 leading-snug mt-2">
                              {artist.bio.substring(0, 100)}...
                            </p>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Trending Section */}
              {trendingArtists.length > 0 && (
                <div className="border-t border-white/10 pt-6 space-y-4">
                  <h4 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
                    <TrendingUp className="w-4 h-4" /> Trending Artists
                  </h4>
                  <div className="flex gap-3 overflow-x-auto pb-2">
                    {trendingArtists.slice(0, 10).map((artist) => (
                      <button
                        key={artist.id}
                        onClick={() => {
                          setSelectedVenue(null);
                          onNavigate('catalogArtist', artist.id);
                        }}
                        className="flex-shrink-0 w-20 h-28 rounded-lg overflow-hidden group relative"
                      >
                        <div className="w-full h-full">
                          <CoverImage src={artist.image_url} alt={artist.name} variant="artist" showLabel={false} className="w-full h-full group-hover:scale-110 transition-transform" />
                        </div>
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2">
                          <div className="text-left">
                            <p className="text-white text-xs font-bold line-clamp-2">{artist.name}</p>
                            {artist.primary_genre && (
                              <p className="text-gray-300 text-xs mt-0.5">{artist.primary_genre}</p>
                            )}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ─── VENUE LIST VIEW ───
  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-3xl font-bold text-white flex items-center gap-3">
          <Building2 className="w-8 h-8 text-accent" />
          Venues
        </h2>
        <p className="text-gray-400 mt-1">Explore venues, seating maps, and upcoming events</p>
      </div>

      {/* Search + Filter */}
      <div className="flex gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-500" />
          <input
            type="text"
            placeholder="Search venues by name or city..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-lg pl-12 pr-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-accent/50"
          />
        </div>
        <div className="flex gap-1 bg-white/5 border border-white/10 rounded-lg p-1">
          {['all', 'arena', 'club', 'amphitheatre'].map(t => (
            <button
              key={t}
              onClick={() => setFilterType(t)}
              className={`px-3 py-2 rounded text-sm font-medium transition-colors ${
                filterType === t ? 'bg-accent text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              {t === 'all' ? 'All' : VENUE_TYPE_LABELS[t] || t}
            </button>
          ))}
        </div>
      </div>

      {/* Venue Grid */}
      {filteredVenues.length === 0 ? (
        <div className="text-center py-16">
          <Building2 className="w-16 h-16 text-gray-600 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-white mb-2">No Venues Found</h3>
          <p className="text-gray-400">Try adjusting your search or filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredVenues.map((v) => {
            const TypeIcon = VENUE_TYPE_ICONS[v.venue_type] || Building2;
            return (
              <button
                key={v.id}
                onClick={() => loadVenueDetail(v.id)}
                className="bg-white/5 border border-white/10 rounded-xl overflow-hidden hover:bg-white/10 hover:border-accent/30 transition-all text-left group"
              >
                <div className="h-40 relative overflow-hidden">
                  <CoverImage
                    src={v.image_url}
                    alt={v.name}
                    variant="venue"
                    fallbackLabel={v.name}
                    className="w-full h-full group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute top-2 right-2 bg-black/60 backdrop-blur-sm rounded-full px-2 py-1 text-xs text-white flex items-center gap-1">
                    <TypeIcon className="w-3 h-3" />
                    {VENUE_TYPE_LABELS[v.venue_type] || v.venue_type}
                  </div>
                </div>
                <div className="p-4">
                  <h3 className="font-bold text-white text-lg">{v.name}</h3>
                  <p className="text-gray-400 text-sm flex items-center gap-1 mt-1">
                    <MapPin className="w-3.5 h-3.5" /> {v.city}, {v.state}
                  </p>
                  <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                    <span className="flex items-center gap-1">
                      <Users className="w-3 h-3" /> {parseInt(v.total_capacity || v.capacity || 0).toLocaleString()} capacity
                    </span>
                    <span className="flex items-center gap-1">
                      <Armchair className="w-3 h-3" /> {v.section_count || 0} sections
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default Venues;

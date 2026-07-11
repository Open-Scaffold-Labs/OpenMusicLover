import React, { useState, useEffect } from 'react';
import {
  Search, MapPin, Ticket, Calendar, Music,
  ChevronLeft, ChevronRight, AlertCircle, Loader, Share2, Megaphone,
  MessageCircle
} from 'lucide-react';
import { get, post } from '../utils/api';
import { formatDate } from '../utils/formatters';
import { googleCalendarUrl } from '../utils/calendar';
import EventWall from '../components/EventWall';

export default function Events({ onNavigate, user }) {
  // Search and filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [selectedState, setSelectedState] = useState('');
  const [selectedEventType, setSelectedEventType] = useState('');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });

  // Data state
  const [forYouEvents, setForYouEvents] = useState([]);
  const [allEvents, setAllEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const eventsPerPage = 12;

  // Promoted events + sharing
  const [promotedEvents, setPromotedEvents] = useState([]);
  const [sharingId, setSharingId] = useState(null);

  // Fan Graph: event wall modal
  const [wallEvent, setWallEvent] = useState(null);

  // Available filter options
  const [cities, setCities] = useState([]);
  const [states, setStates] = useState([]);
  const eventTypes = ['concert', 'festival', 'workshop', 'open_mic', 'jam_session', 'other'];

  useEffect(() => {
    loadEvents();
  }, []);

  const loadEvents = async () => {
    try {
      setLoading(true);
      setError('');

      // Load "For You" recommendations.
      // Route returns { events, profile } and api.js may wrap as { data: { events, profile } }.
      const forYouRaw = await get('/events/for-you');
      const forYouData =
        (Array.isArray(forYouRaw) && forYouRaw) ||
        (Array.isArray(forYouRaw?.events) && forYouRaw.events) ||
        (Array.isArray(forYouRaw?.data?.events) && forYouRaw.data.events) ||
        (Array.isArray(forYouRaw?.data) && forYouRaw.data) ||
        [];
      setForYouEvents(forYouData.slice(0, 6));

      // Load all events with current filters
      const allEventsRaw = await get('/events');
      const allEventsData = Array.isArray(allEventsRaw) ? allEventsRaw : (allEventsRaw?.data || []);
      setAllEvents(allEventsData);

      // Extract unique cities and states for filter options
      if (Array.isArray(allEventsData) && allEventsData.length > 0) {
        const uniqueCities = [...new Set(allEventsData.map(e => e.venue_city).filter(Boolean))];
        const uniqueStates = [...new Set(allEventsData.map(e => e.venue_state).filter(Boolean))];
        setCities(uniqueCities.sort());
        setStates(uniqueStates.sort());
      }

      // Load promoted events
      try {
        const promoData = await get('/promoted/events?limit=3&placement=feed');
        setPromotedEvents(promoData.promoted || []);
      } catch (e) { /* non-critical */ }
    } catch (err) {
      setError('Failed to load events');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const buildFilterQuery = () => {
    const params = new URLSearchParams();
    if (searchQuery) params.append('search', searchQuery);
    if (selectedCity) params.append('city', selectedCity);
    if (selectedState) params.append('state', selectedState);
    if (selectedEventType) params.append('event_type', selectedEventType);
    if (dateRange.start) params.append('start_date', dateRange.start);
    if (dateRange.end) params.append('end_date', dateRange.end);
    params.append('upcoming', 'true');
    return params.toString();
  };

  const filteredAllEvents = allEvents.filter(event => {
    const matchesSearch = !searchQuery ||
      (event.artist_name?.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (event.venue_name?.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (event.venue_city?.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesCity = !selectedCity || event.venue_city === selectedCity;
    const matchesState = !selectedState || event.venue_state === selectedState;
    const matchesType = !selectedEventType || event.event_type === selectedEventType;

    const eventDate = new Date(event.event_date);
    const startDate = dateRange.start ? new Date(dateRange.start) : null;
    const endDate = dateRange.end ? new Date(dateRange.end) : null;
    const matchesDateRange =
      (!startDate || eventDate >= startDate) &&
      (!endDate || eventDate <= endDate);

    return matchesSearch && matchesCity && matchesState && matchesType && matchesDateRange;
  });

  // Pagination
  const totalPages = Math.ceil(filteredAllEvents.length / eventsPerPage);
  const startIdx = (currentPage - 1) * eventsPerPage;
  const paginatedEvents = filteredAllEvents.slice(startIdx, startIdx + eventsPerPage);

  const handleShareEvent = async (eventId) => {
    setSharingId(eventId);
    try {
      const shareData = await post('/sharing/event', { event_id: eventId });
      if (navigator.share) {
        await navigator.share({ title: shareData.short_text, text: shareData.text, url: shareData.share_url });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareData.text);
        alert('Link copied to clipboard!');
      }
    } catch (e) {
      if (e.name !== 'AbortError') console.error('Share failed:', e);
    } finally {
      setSharingId(null);
    }
  };

  const handlePromoClick = async (promoId) => {
    try { await post('/promoted/click', { ad_type: 'promoted_event', ad_id: promoId }); } catch (e) { /* silent */ }
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedCity('');
    setSelectedState('');
    setSelectedEventType('');
    setDateRange({ start: '', end: '' });
    setCurrentPage(1);
  };

  const handleGetTickets = (eventId) => {
    if (onNavigate) {
      onNavigate('tickets', { eventId });
    } else {
      window.location.href = `/tickets?event=${eventId}`;
    }
  };

  const EventCard = ({ event, isSmall = false }) => {
    // External (ingested) events have no internal inventory — price comes
    // from the source's price range and tickets link out.
    const extPrice = event.raw_data?.price_min;
    const isExternal = !parseInt(event.total_available) && event.ticket_url;
    const priceRange = event.min_price && event.max_price
      ? `$${event.min_price} - $${event.max_price}`
      : event.min_price ? `$${event.min_price}+`
      : extPrice ? `$${Math.round(extPrice)}+` : 'TBA';

    const cardClasses = isSmall
      ? 'bg-white/5 border border-white/10 rounded-lg p-3 hover:bg-white/10 transition'
      : 'bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 transition';

    return (
      <div className={cardClasses}>
        <div className="flex items-start justify-between gap-3 mb-2">
          <div className="flex-1">
            <h4 className={`font-bold text-white ${isSmall ? 'text-sm' : 'text-base'}`}>
              {event.artist_name}
            </h4>
            {event.event_title && (
              <p className={`text-gray-400 ${isSmall ? 'text-xs' : 'text-sm'}`}>
                {event.event_title}
              </p>
            )}
          </div>
          <Music size={isSmall ? 16 : 18} className="text-accent flex-shrink-0 mt-0.5" />
        </div>

        <div className={`space-y-1.5 mb-3 ${isSmall ? 'text-xs' : 'text-sm'}`}>
          {event.venue_name && (
            <div className="flex items-center gap-2 text-gray-300">
              <MapPin size={isSmall ? 14 : 16} />
              <span>{event.venue_name}{event.venue_city ? `, ${event.venue_city}` : ''}</span>
            </div>
          )}

          {event.event_date && (
            <div className="flex items-center gap-2 text-gray-300">
              <Calendar size={isSmall ? 14 : 16} />
              <span>{formatDate(new Date(event.event_date))}</span>
            </div>
          )}

          {event.total_available > 0 && (
            <div className="flex items-center gap-2 text-gray-300">
              <Ticket size={isSmall ? 14 : 16} />
              <span>{event.total_available} tickets available</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
          <span className="text-accent font-semibold text-sm">{priceRange}</span>
          <div className="flex gap-2">
            <button
              onClick={() => setWallEvent(event)}
              className="px-2 py-1.5 bg-white/5 hover:bg-white/10 text-gray-300 rounded-lg transition text-sm font-medium flex items-center gap-1"
              title="Event wall — who's going"
            >
              <MessageCircle size={14} />
            </button>
            <button
              onClick={() => handleShareEvent(event.id)}
              disabled={sharingId === event.id}
              className="px-2 py-1.5 bg-pink-500/10 hover:bg-pink-500/20 text-pink-400 rounded-lg transition text-sm font-medium flex items-center gap-1"
              title="Share event"
            >
              <Share2 size={14} />
            </button>
            <a
              href={googleCalendarUrl({
                artist_name: event.artist_name,
                event_date: event.event_date,
                start_time: event.start_time,
                doors_time: event.doors_time,
                venue_name: event.venue_name,
                venue_city: event.venue_city,
                venue_state: event.venue_state,
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2 py-1.5 bg-accent/10 hover:bg-accent/20 text-accent rounded-lg transition text-sm font-medium flex items-center gap-1"
              title="Add to Google Calendar"
            >
              <Calendar size={14} />
            </a>
            {isExternal ? (
              <a
                href={event.ticket_url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 bg-accent hover:bg-blue-600 text-white rounded-lg transition text-sm font-medium"
              >
                Get Tickets ↗
              </a>
            ) : (
              <button
                onClick={() => handleGetTickets(event.id)}
                className="px-3 py-1.5 bg-accent hover:bg-blue-600 text-white rounded-lg transition text-sm font-medium"
              >
                Get Tickets
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-primary text-white">
      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold mb-2">What's On</h1>
          <p className="text-gray-400 text-lg">Live music happening now</p>
        </div>

        {/* Search Bar */}
        <div className="mb-6">
          <div className="relative">
            <Search size={20} className="absolute left-4 top-3 text-gray-400" />
            <input
              type="text"
              placeholder="Search artist, venue, or city..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-12 pr-4 py-3 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>

        {/* Filter Row */}
        <div className="mb-8 pb-4 border-b border-white/10">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 mb-3">
            <select
              value={selectedCity}
              onChange={(e) => {
                setSelectedCity(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-accent text-sm"
            >
              <option value="">All Cities</option>
              {cities.map(city => (
                <option key={city} value={city}>{city}</option>
              ))}
            </select>

            <select
              value={selectedState}
              onChange={(e) => {
                setSelectedState(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-accent text-sm"
            >
              <option value="">All States</option>
              {states.map(state => (
                <option key={state} value={state}>{state}</option>
              ))}
            </select>

            <select
              value={selectedEventType}
              onChange={(e) => {
                setSelectedEventType(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-accent text-sm"
            >
              <option value="">All Types</option>
              {eventTypes.map(type => (
                <option key={type} value={type}>{type.replace('_', ' ')}</option>
              ))}
            </select>

            <input
              type="date"
              value={dateRange.start}
              onChange={(e) => {
                setDateRange({ ...dateRange, start: e.target.value });
                setCurrentPage(1);
              }}
              className="px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-accent text-sm"
            />

            <input
              type="date"
              value={dateRange.end}
              onChange={(e) => {
                setDateRange({ ...dateRange, end: e.target.value });
                setCurrentPage(1);
              }}
              className="px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-accent text-sm"
            />
          </div>

          {(searchQuery || selectedCity || selectedState || selectedEventType || dateRange.start || dateRange.end) && (
            <button
              onClick={handleClearFilters}
              className="text-sm text-accent hover:text-blue-400 transition"
            >
              Clear filters
            </button>
          )}
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-lg flex items-center gap-3">
            <AlertCircle size={20} className="text-red-400 flex-shrink-0" />
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="text-center">
              <Loader size={40} className="text-accent mx-auto mb-4 animate-spin" />
              <p className="text-gray-400">Loading events...</p>
            </div>
          </div>
        ) : (
          <>
            {/* For You Section */}
            {forYouEvents.length > 0 && (
              <div className="mb-12">
                <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
                  <span className="text-accent">For You</span>
                  <span className="text-gray-500 text-base">Personalized recommendations</span>
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {forYouEvents.map(event => (
                    <EventCard key={event.id} event={event} />
                  ))}
                </div>
              </div>
            )}

            {/* Promoted / Sponsored Events */}
            {promotedEvents.length > 0 && (
              <div className="mb-12">
                <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
                  <Megaphone size={20} className="text-amber-400" />
                  <span className="text-amber-400">Featured</span>
                  <span className="text-gray-500 text-base">Promoted events</span>
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {promotedEvents.map(event => (
                    <div key={event.promo_id} onClick={() => handlePromoClick(event.promo_id)}>
                      <EventCard event={event} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* All Shows Section */}
            <div>
              <h2 className="text-2xl font-bold mb-4">All Shows</h2>

              {paginatedEvents.length === 0 ? (
                <div className="text-center py-12 bg-white/5 border border-white/10 rounded-lg">
                  <Music size={48} className="text-gray-500 mx-auto mb-4" />
                  <h3 className="text-xl font-semibold text-white mb-2">No shows found</h3>
                  <p className="text-gray-400 mb-4">
                    {filteredAllEvents.length === 0 && (searchQuery || selectedCity || selectedState || selectedEventType)
                      ? 'Try adjusting your filters'
                      : 'No upcoming events at the moment'}
                  </p>
                  {(searchQuery || selectedCity || selectedState || selectedEventType) && (
                    <button
                      onClick={handleClearFilters}
                      className="inline-block px-4 py-2 bg-accent hover:bg-blue-600 text-white rounded-lg transition"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                    {paginatedEvents.map(event => (
                      <EventCard key={event.id} event={event} isSmall={true} />
                    ))}
                  </div>

                  {/* Pagination */}
                  {totalPages > 1 && (
                    <div className="flex items-center justify-center gap-4 mt-8">
                      <button
                        onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={currentPage === 1}
                        className="p-2 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed transition"
                      >
                        <ChevronLeft size={20} />
                      </button>

                      <div className="flex items-center gap-2">
                        {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                          let pageNum;
                          if (totalPages <= 5) {
                            pageNum = i + 1;
                          } else if (currentPage <= 3) {
                            pageNum = i + 1;
                          } else if (currentPage >= totalPages - 2) {
                            pageNum = totalPages - 4 + i;
                          } else {
                            pageNum = currentPage - 2 + i;
                          }
                          return (
                            <button
                              key={pageNum}
                              onClick={() => setCurrentPage(pageNum)}
                              className={`w-8 h-8 rounded-lg transition ${
                                currentPage === pageNum
                                  ? 'bg-accent text-white'
                                  : 'bg-white/5 border border-white/10 hover:bg-white/10'
                              }`}
                            >
                              {pageNum}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                        disabled={currentPage === totalPages}
                        className="p-2 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed transition"
                      >
                        <ChevronRight size={20} />
                      </button>
                    </div>
                  )}

                  <p className="text-center text-gray-400 text-sm mt-6">
                    Showing {startIdx + 1}-{Math.min(startIdx + eventsPerPage, filteredAllEvents.length)} of {filteredAllEvents.length} shows
                  </p>
                </>
              )}
            </div>
          </>
        )}
      </div>

      {/* Fan Graph: event wall */}
      {wallEvent && (
        <EventWall
          event={wallEvent}
          user={user}
          onClose={() => setWallEvent(null)}
          onGetTickets={(eventId) => { setWallEvent(null); handleGetTickets(eventId); }}
        />
      )}
    </div>
  );
}

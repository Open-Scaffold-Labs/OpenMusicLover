import React, { useState, useEffect } from 'react';
import {
  Route, MapPin, Calendar, Music, Car, Moon, Loader,
  AlertCircle, Sparkles, Ticket, Home, RefreshCw,
} from 'lucide-react';
import { get, post } from '../utils/api';
import { formatDate } from '../utils/formatters';

const matchBadge = {
  collection: { label: 'In your collection', cls: 'bg-accent/20 text-accent' },
  spotify: { label: 'Spotify rotation', cls: 'bg-green-500/20 text-green-400' },
  genre: { label: 'Genre match', cls: 'bg-purple-500/20 text-purple-400' },
  discovery: { label: 'Discovery', cls: 'bg-white/10 text-gray-300' },
};

export default function Trips({ onNavigate }) {
  const [cities, setCities] = useState([]);
  const [startCity, setStartCity] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [maxDrive, setMaxDrive] = useState(6);
  const [returnHome, setReturnHome] = useState(true);

  const [trip, setTrip] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadCities = async () => {
      try {
        const res = await get('/trips/cities');
        setCities(res?.data?.cities || res?.cities || []);
      } catch { /* dropdown falls back to empty */ }
    };
    loadCities();

    // Default to a one-week window starting next Friday
    const now = new Date();
    const fri = new Date(now.getTime() + ((5 - now.getDay() + 7) % 7 || 7) * 86400000);
    const end = new Date(fri.getTime() + 6 * 86400000);
    setStartDate(fri.toISOString().slice(0, 10));
    setEndDate(end.toISOString().slice(0, 10));
  }, []);

  const planTrip = async () => {
    setError('');
    if (!startCity) { setError('Pick a starting city.'); return; }
    if (!startDate || !endDate) { setError('Pick your trip dates.'); return; }

    const [city, state] = startCity.split('|');
    setLoading(true);
    setTrip(null);
    try {
      const res = await post('/trips/plan', {
        start_city: city,
        start_state: state,
        start_date: startDate,
        end_date: endDate,
        max_drive_hours: maxDrive,
        return_home: returnHome,
      });
      const data = res?.data || res;
      setTrip(data.trip);
      setProfile(data.profile);
    } catch (err) {
      setError(err.message || 'Could not plan the trip.');
    } finally {
      setLoading(false);
    }
  };

  const shows = trip?.days?.filter((d) => d.type === 'show') || [];

  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-4xl font-bold mb-2 flex items-center gap-3">
          <Route className="text-accent" size={36} />
          Trip Planner
        </h1>
        <p className="text-gray-400">
          Give it a week and a starting point — it routes you city to city through the shows
          that match your sound.
        </p>
      </div>

      {/* Planner form */}
      <div className="bg-white/5 border border-white/10 rounded-lg p-6 mb-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          <div>
            <label className="block text-sm text-gray-400 mb-1">Starting city</label>
            <select
              value={startCity}
              onChange={(e) => setStartCity(e.target.value)}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-accent text-sm"
            >
              <option value="">Select a city…</option>
              {cities.map((c) => (
                <option key={`${c.city}|${c.state}`} value={`${c.city}|${c.state}`} className="bg-secondary">
                  {c.city}, {c.state}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm text-gray-400 mb-1">From</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-accent text-sm"
            />
          </div>
          <div>
            <label className="block text-sm text-gray-400 mb-1">To</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-accent text-sm"
            />
          </div>
          <div>
            <label className="block text-sm text-gray-400 mb-1">
              Max drive per day: <span className="text-white font-medium">{maxDrive}h</span>
            </label>
            <input
              type="range"
              min="1"
              max="12"
              value={maxDrive}
              onChange={(e) => setMaxDrive(parseInt(e.target.value))}
              className="w-full accent-blue-500 mt-2"
            />
          </div>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-3">
          <label className="flex items-center gap-2 text-gray-300 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={returnHome}
              onChange={(e) => setReturnHome(e.target.checked)}
              className="accent-blue-500"
            />
            Include the drive home
          </label>
          <button
            onClick={planTrip}
            disabled={loading}
            className="px-6 py-2 bg-accent hover:bg-accent-dark disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-white font-semibold flex items-center gap-2 transition"
          >
            {loading ? <Loader size={18} className="animate-spin" /> : <Sparkles size={18} />}
            {loading ? 'Routing your week…' : 'Plan my trip'}
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 text-red-400 text-sm">
            <AlertCircle size={16} className="flex-shrink-0" />
            {error}
          </div>
        )}
      </div>

      {/* Results */}
      {trip && (
        <>
          {/* Stats bar */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-8">
            {[
              { label: 'Shows', value: trip.stats.shows, icon: Music },
              { label: 'Cities', value: trip.stats.cities.length, icon: MapPin },
              { label: 'Miles', value: trip.stats.total_miles.toLocaleString(), icon: Car },
              { label: 'Drive hours', value: trip.stats.total_drive_hours, icon: Route },
              { label: 'Tickets from', value: `$${Math.round(trip.stats.est_ticket_cost)}`, icon: Ticket },
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className="bg-white/5 border border-white/10 rounded-lg p-4 text-center">
                <Icon size={18} className="text-accent mx-auto mb-1" />
                <div className="text-2xl font-bold text-white">{value}</div>
                <div className="text-xs text-gray-400">{label}</div>
              </div>
            ))}
          </div>

          {trip.stats.shows === 0 && (
            <div className="text-center py-12 bg-white/5 border border-white/10 rounded-lg mb-8">
              <Music size={40} className="text-gray-500 mx-auto mb-4" />
              <p className="text-gray-400 mb-2">
                No shows matched your taste in reach of {trip.start.city} that week.
              </p>
              <p className="text-gray-500 text-sm">
                Try a longer drive radius, different dates, or grow your collection so the
                planner knows your sound better.
              </p>
            </div>
          )}

          {/* Itinerary */}
          <div className="space-y-3 mb-8">
            {trip.days.map((day) => (
              <div key={day.date} className="flex gap-4">
                {/* Date rail */}
                <div className="w-24 flex-shrink-0 text-right pt-4">
                  <div className="text-sm font-semibold text-white">{formatDate(day.date)}</div>
                </div>

                {day.type === 'show' ? (
                  <div className="flex-1 bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 transition">
                    {day.drive.miles > 5 && (
                      <div className="flex items-center gap-2 text-gray-400 text-xs mb-3">
                        <Car size={14} />
                        Drive from {day.drive.from} — ~{day.drive.miles} mi, {day.drive.hours}h
                      </div>
                    )}
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <div>
                        <div className="text-lg font-bold text-white">{day.event.artist_name}</div>
                        <div className="text-gray-400 text-sm">{day.event.title}</div>
                        <div className="flex items-center gap-2 text-gray-300 text-sm mt-2">
                          <MapPin size={14} className="text-accent flex-shrink-0" />
                          {day.event.venue_name} · {day.event.venue_city}, {day.event.venue_state}
                        </div>
                      </div>
                      <div className="text-right">
                        <span className={`inline-block px-2 py-1 rounded text-xs font-medium ${(matchBadge[day.event.match_type] || matchBadge.discovery).cls}`}>
                          {(matchBadge[day.event.match_type] || matchBadge.discovery).label}
                        </span>
                        {day.event.min_price && (
                          <div className="text-sm text-gray-300 mt-2">
                            From <span className="text-white font-semibold">${Math.round(day.event.min_price)}</span>
                          </div>
                        )}
                        <button
                          onClick={() => onNavigate && onNavigate('events')}
                          className="text-sm text-accent hover:text-blue-400 transition mt-1 flex items-center gap-1 ml-auto"
                        >
                          <Ticket size={14} /> Get tickets
                        </button>
                      </div>
                    </div>
                    {day.event.match_reasons?.length > 0 && (
                      <div className="text-xs text-gray-500 mt-2">
                        {day.event.match_reasons.join(' · ')}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex-1 border border-dashed border-white/10 rounded-lg p-4 flex items-center gap-2 text-gray-500 text-sm">
                    <Moon size={16} />
                    Rest day in {day.location}
                  </div>
                )}
              </div>
            ))}

            {trip.return_home && (
              <div className="flex gap-4">
                <div className="w-24 flex-shrink-0" />
                <div className="flex-1 border border-dashed border-white/10 rounded-lg p-4 flex items-center gap-2 text-gray-400 text-sm">
                  <Home size={16} className="text-accent" />
                  Drive home to {trip.return_home.to} — ~{trip.return_home.miles} mi, {trip.return_home.hours}h
                </div>
              </div>
            )}
          </div>

          {/* Profile footnote */}
          {profile && (
            <div className="text-center text-gray-500 text-sm mb-8 flex items-center justify-center gap-2">
              <RefreshCw size={14} />
              Planned from {profile.candidates_considered} taste-matched shows
              {profile.top_genres?.length > 0 && <> · your sound: {profile.top_genres.slice(0, 4).join(', ')}</>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

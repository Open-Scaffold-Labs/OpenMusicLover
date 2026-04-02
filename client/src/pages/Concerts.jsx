import React, { useState, useEffect } from 'react';
import { Plus, MapPin, Calendar, Users } from 'lucide-react';
import { get, post } from '../utils/api';
import { formatDate, getRatingStars } from '../utils/formatters';
import Modal from '../components/Modal';

function Concerts() {
  const [concerts, setConcerts] = useState([]);
  const [artists, setArtists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    artistId: '',
    venue: '',
    city: '',
    state: '',
    date: '',
    rating: 0,
    companions: '',
    notes: '',
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [concertsRes, artistsRes] = await Promise.all([
        get('/concerts'),
        get('/artists'),
      ]);

      const sortedConcerts = (concertsRes.data || []).sort(
        (a, b) => new Date(b.concert_date) - new Date(a.concert_date)
      );

      setConcerts(sortedConcerts);
      setArtists(artistsRes.data || []);
    } catch (error) {
      console.error('Failed to fetch concerts:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleLogConcert = async () => {
    try {
      await post('/concerts', {
        artistId: parseInt(formData.artistId),
        venue: formData.venue,
        city: formData.city,
        state: formData.state,
        date: formData.date,
        rating: parseInt(formData.rating) || 0,
        companions: formData.companions.split(',').map((c) => c.trim()).filter(Boolean),
        notes: formData.notes,
      });
      await fetchData();
      setShowModal(false);
      setFormData({
        artistId: '',
        venue: '',
        city: '',
        state: '',
        date: '',
        rating: 0,
        companions: '',
        notes: '',
      });
    } catch (error) {
      console.error('Failed to log concert:', error);
    }
  };

  const upcomingConcerts = concerts.filter((c) => new Date(c.concert_date) > new Date());
  const pastConcerts = concerts.filter((c) => new Date(c.concert_date) <= new Date());

  const ConcertCard = ({ concert, upcoming = false }) => {
    const artist = artists.find((a) => a.id === (concert.artist_id || concert.artistId));

    return (
      <div className="bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 transition-colors">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div className="flex-1">
            <h3 className="font-semibold text-white text-lg">{concert.artist_name || artist?.name}</h3>
            {upcoming && (
              <span className="text-xs bg-blue-500/20 text-blue-300 px-2 py-1 rounded inline-block mt-1">
                Upcoming
              </span>
            )}
          </div>
          {concert.rating > 0 && (
            <div className="text-warm text-sm flex-shrink-0">
              {getRatingStars(concert.rating)}
            </div>
          )}
        </div>

        <div className="space-y-2 text-sm">
          <div className="flex items-center gap-2 text-gray-300">
            <MapPin className="w-4 h-4 text-accent" />
            <span>{concert.venue}</span>
          </div>
          <div className="flex items-center gap-2 text-gray-300">
            <MapPin className="w-4 h-4 text-accent opacity-60" />
            <span>{concert.city}, {concert.state}</span>
          </div>
          <div className="flex items-center gap-2 text-gray-300">
            <Calendar className="w-4 h-4 text-accent" />
            <span>{formatDate(concert.concert_date)}</span>
          </div>

          {concert.companions && (
            <div className="flex items-center gap-2 text-gray-300">
              <Users className="w-4 h-4 text-accent" />
              <span>{Array.isArray(concert.companions) ? concert.companions.join(', ') : concert.companions}</span>
            </div>
          )}
        </div>

        {concert.notes && (
          <div className="mt-3 pt-3 border-t border-white/10">
            <p className="text-gray-400 text-sm">{concert.notes}</p>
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
          <h1 className="text-4xl font-bold text-white">Concert Log</h1>
          <p className="text-gray-400 mt-1">{pastConcerts.length} concerts attended</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="bg-accent hover:bg-accent-dark text-white font-medium py-2 px-4 rounded-lg transition-colors flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          Log Concert
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading concerts...</div>
      ) : (
        <>
          {/* Upcoming Concerts */}
          {upcomingConcerts.length > 0 && (
            <div>
              <h2 className="text-xl font-bold text-white mb-4">Upcoming</h2>
              <div className="space-y-3">
                {upcomingConcerts.map((concert) => (
                  <ConcertCard key={concert.id} concert={concert} upcoming={true} />
                ))}
              </div>
            </div>
          )}

          {/* Past Concerts */}
          {pastConcerts.length === 0 && upcomingConcerts.length === 0 ? (
            <div className="text-center py-12">
              <Calendar className="w-12 h-12 mx-auto mb-3 text-gray-600" />
              <p className="text-gray-400">No concerts logged yet. Start adding your memories!</p>
            </div>
          ) : (
            <div>
              <h2 className="text-xl font-bold text-white mb-4">
                Concert History ({pastConcerts.length})
              </h2>
              <div className="space-y-3">
                {pastConcerts.map((concert) => (
                  <ConcertCard key={concert.id} concert={concert} />
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)}>
        <div className="space-y-4 max-h-96 overflow-y-auto">
          <h2 className="text-2xl font-bold text-white">Log a Concert</h2>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Artist
            </label>
            <select
              value={formData.artistId}
              onChange={(e) => setFormData({ ...formData, artistId: e.target.value })}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent transition-colors"
              required
            >
              <option value="">Select an artist</option>
              {artists.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Venue
            </label>
            <input
              type="text"
              value={formData.venue}
              onChange={(e) => setFormData({ ...formData, venue: e.target.value })}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
              placeholder="Venue name"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                City
              </label>
              <input
                type="text"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
                placeholder="City"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                State
              </label>
              <input
                type="text"
                value={formData.state}
                onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
                placeholder="State/Region"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Date
            </label>
            <input
              type="date"
              value={formData.date}
              onChange={(e) => setFormData({ ...formData, date: e.target.value })}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent transition-colors"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Rating (0-5)
            </label>
            <input
              type="number"
              min="0"
              max="5"
              value={formData.rating}
              onChange={(e) => setFormData({ ...formData, rating: e.target.value })}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white focus:outline-none focus:border-accent transition-colors"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Who did you go with? (comma separated)
            </label>
            <input
              type="text"
              value={formData.companions}
              onChange={(e) => setFormData({ ...formData, companions: e.target.value })}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
              placeholder="Names of companions"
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
              placeholder="Memorable moments..."
              rows="3"
            />
          </div>

          <button
            onClick={handleLogConcert}
            className="w-full bg-accent hover:bg-accent-dark text-white font-medium py-2 rounded transition-colors"
          >
            Log Concert
          </button>
        </div>
      </Modal>
    </div>
  );
}

export default Concerts;

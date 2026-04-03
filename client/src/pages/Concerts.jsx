import React, { useState, useEffect } from 'react';
import { Plus, MapPin, Calendar, Users, Pencil, Trash2, Music, MapIcon } from 'lucide-react';
import { get, post, put, del } from '../utils/api';
import { formatDate, getRatingStars } from '../utils/formatters';
import Modal from '../components/Modal';

function Concerts() {
  const [concerts, setConcerts] = useState([]);
  const [artists, setArtists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState('create');
  const [editingId, setEditingId] = useState(null);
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
        (a, b) => new Date(b.concertDate || b.concert_date) - new Date(a.concertDate || a.concert_date)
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
      const payload = {
        artist_id: parseInt(formData.artistId),
        venue: formData.venue,
        city: formData.city,
        state: formData.state,
        concert_date: formData.date,
        rating: parseInt(formData.rating) || 0,
        companions: formData.companions.split(',').map((c) => c.trim()).filter(Boolean),
        notes: formData.notes,
      };

      if (modalMode === 'edit') {
        await put(`/concerts/${editingId}`, payload);
      } else {
        await post('/concerts', payload);
      }

      await fetchData();
      setShowModal(false);
      setModalMode('create');
      setEditingId(null);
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

  const handleEditConcert = (concert) => {
    setEditingId(concert.id);
    setModalMode('edit');
    const concertDate = concert.concertDate || concert.concert_date || '';
    setFormData({
      artistId: concert.artistId || concert.artist_id || '',
      venue: concert.venue,
      city: concert.city,
      state: concert.state,
      date: concertDate ? concertDate.split('T')[0] : '',
      rating: concert.rating || 0,
      companions: Array.isArray(concert.companions) ? concert.companions.join(', ') : concert.companions || '',
      notes: concert.notes || '',
    });
    setShowModal(true);
  };

  const handleDeleteConcert = async (id) => {
    if (!window.confirm('Are you sure you want to delete this concert?')) {
      return;
    }
    try {
      await del(`/concerts/${id}`);
      await fetchData();
    } catch (error) {
      console.error('Failed to delete concert:', error);
    }
  };

  const handleOpenCreateModal = () => {
    setModalMode('create');
    setEditingId(null);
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
    setShowModal(true);
  };

  const upcomingConcerts = concerts.filter((c) => new Date(c.concertDate || c.concert_date) > new Date());
  const pastConcerts = concerts.filter((c) => new Date(c.concertDate || c.concert_date) <= new Date());

  const computeStats = () => {
    const uniqueVenues = new Set(pastConcerts.map((c) => c.venue)).size;
    const uniqueCities = new Set(pastConcerts.map((c) => c.city)).size;
    const avgRating = pastConcerts.length > 0
      ? (pastConcerts.reduce((sum, c) => sum + (c.rating || 0), 0) / pastConcerts.length).toFixed(1)
      : 0;

    return {
      total: pastConcerts.length,
      venues: uniqueVenues,
      cities: uniqueCities,
      avgRating,
    };
  };

  const computeConcertBuddies = () => {
    const buddyMap = {};
    pastConcerts.forEach((concert) => {
      if (concert.companions && Array.isArray(concert.companions)) {
        concert.companions.forEach((companion) => {
          const trimmed = companion.trim();
          buddyMap[trimmed] = (buddyMap[trimmed] || 0) + 1;
        });
      }
    });

    return Object.entries(buddyMap)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  };

  const computeConcertHeatmap = () => {
    const heatmap = {};
    pastConcerts.forEach((concert) => {
      const date = new Date(concert.concertDate || concert.concert_date);
      const yearMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      heatmap[yearMonth] = (heatmap[yearMonth] || 0) + 1;
    });
    return heatmap;
  };

  const stats = computeStats();
  const buddies = computeConcertBuddies();
  const heatmap = computeConcertHeatmap();

  const ConcertCard = ({ concert, upcoming = false }) => {
    const artist = artists.find((a) => a.id === (concert.artistId || concert.artist_id));

    return (
      <div className="bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 transition-colors">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div className="flex-1">
            <h3 className="font-semibold text-white text-lg">{concert.artistName || concert.artist_name || artist?.name}</h3>
            {upcoming && (
              <span className="text-xs bg-blue-500/20 text-blue-300 px-2 py-1 rounded inline-block mt-1">
                Upcoming
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {concert.rating > 0 && (
              <div className="text-warm text-sm">
                {getRatingStars(concert.rating)}
              </div>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleEditConcert(concert);
              }}
              className="p-1.5 text-accent hover:bg-white/10 rounded transition-colors"
              title="Edit concert"
            >
              <Pencil className="w-4 h-4" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleDeleteConcert(concert.id);
              }}
              className="p-1.5 text-warm hover:bg-white/10 rounded transition-colors"
              title="Delete concert"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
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
            <span>{formatDate(concert.concertDate || concert.concert_date)}</span>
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
          onClick={handleOpenCreateModal}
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
          {/* Concert Stats */}
          {pastConcerts.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                <div className="text-accent text-2xl font-bold">{stats.total}</div>
                <p className="text-gray-400 text-sm mt-1">Total Concerts</p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                <div className="text-accent text-2xl font-bold">{stats.venues}</div>
                <p className="text-gray-400 text-sm mt-1">Unique Venues</p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                <div className="text-accent text-2xl font-bold">{stats.cities}</div>
                <p className="text-gray-400 text-sm mt-1">Unique Cities</p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                <div className="text-accent text-2xl font-bold">{stats.avgRating}</div>
                <p className="text-gray-400 text-sm mt-1">Average Rating</p>
              </div>
            </div>
          )}

          {/* Concert Heatmap */}
          {pastConcerts.length > 0 && Object.keys(heatmap).length > 0 && (
            <div className="bg-white/5 border border-white/10 rounded-lg p-4">
              <h3 className="text-white font-semibold mb-3">Concert Activity</h3>
              <div className="flex flex-wrap gap-2">
                {Object.entries(heatmap)
                  .sort((a, b) => a[0].localeCompare(b[0]))
                  .map(([yearMonth, count]) => {
                    const intensity = Math.min(count / 5, 1);
                    const bgColor = `rgba(59, 130, 246, ${0.1 + intensity * 0.5})`;
                    return (
                      <div
                        key={yearMonth}
                        className="px-2 py-1 rounded text-xs text-gray-300 border border-accent/30"
                        style={{ backgroundColor: bgColor }}
                        title={`${count} concert${count !== 1 ? 's' : ''} in ${yearMonth}`}
                      >
                        {yearMonth}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Concert Buddies */}
          {buddies.length > 0 && (
            <div className="bg-white/5 border border-white/10 rounded-lg p-4">
              <h3 className="text-white font-semibold mb-3">Concert Buddies</h3>
              <div className="space-y-2">
                {buddies.map((buddy) => (
                  <div key={buddy.name} className="flex items-center justify-between text-sm">
                    <span className="text-gray-300">{buddy.name}</span>
                    <span className="bg-accent/20 text-accent px-2 py-1 rounded text-xs font-medium">
                      {buddy.count} show{buddy.count !== 1 ? 's' : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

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
          <h2 className="text-2xl font-bold text-white">
            {modalMode === 'edit' ? 'Edit Concert' : 'Log a Concert'}
          </h2>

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
            {modalMode === 'edit' ? 'Save Changes' : 'Log Concert'}
          </button>
        </div>
      </Modal>
    </div>
  );
}

export default Concerts;

import React, { useState, useEffect } from 'react';
import { Headphones, Speaker, Disc3, Save, Plus, X, Clock, Settings, Check } from 'lucide-react';

const STORAGE_KEY = 'oml_gear_profile';

const defaultGearProfile = {
  setup: {
    turntable: '',
    speakers: '',
    amplifier: '',
    headphones: '',
    roomDescription: '',
    setupNotes: '',
  },
  rituals: {
    favoriteTime: 'evening',
    preferredFormat: 'vinyl',
    cleaningRoutine: '',
    listeningHabits: '',
  },
  wishlist: [],
};

export default function Gear() {
  const [gearProfile, setGearProfile] = useState(defaultGearProfile);
  const [wishlistInput, setWishlistInput] = useState('');
  const [wishlistNotes, setWishlistNotes] = useState('');
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        setGearProfile(JSON.parse(stored));
      } catch (e) {
        console.error('Failed to load gear profile:', e);
      }
    }
  }, []);

  const handleSetupChange = (field, value) => {
    setGearProfile(prev => ({
      ...prev,
      setup: { ...prev.setup, [field]: value },
    }));
  };

  const handleRitualChange = (field, value) => {
    setGearProfile(prev => ({
      ...prev,
      rituals: { ...prev.rituals, [field]: value },
    }));
  };

  const handleAddWishlistItem = () => {
    if (wishlistInput.trim()) {
      setGearProfile(prev => ({
        ...prev,
        wishlist: [
          ...prev.wishlist,
          { id: Date.now(), name: wishlistInput, notes: wishlistNotes },
        ],
      }));
      setWishlistInput('');
      setWishlistNotes('');
    }
  };

  const handleRemoveWishlistItem = (id) => {
    setGearProfile(prev => ({
      ...prev,
      wishlist: prev.wishlist.filter(item => item.id !== id),
    }));
  };

  const handleSave = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(gearProfile));
    setSaveMessage('Gear profile saved!');
    setTimeout(() => setSaveMessage(''), 3000);
  };

  return (
    <div className="min-h-screen bg-primary text-white p-6">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <Headphones className="w-8 h-8 text-accent" />
            <h1 className="text-4xl font-bold">Gear & Rituals</h1>
          </div>
          <p className="text-gray-400">Your listening setup and habits</p>
        </div>

        {/* Listening Setup Section */}
        <div className="bg-white/5 border border-white/10 rounded-lg p-6 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Speaker className="w-5 h-5 text-accent" />
            <h2 className="text-2xl font-semibold">Listening Setup</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              placeholder="Turntable"
              value={gearProfile.setup.turntable}
              onChange={(e) => handleSetupChange('turntable', e.target.value)}
              className="bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500"
            />
            <input
              type="text"
              placeholder="Speakers"
              value={gearProfile.setup.speakers}
              onChange={(e) => handleSetupChange('speakers', e.target.value)}
              className="bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500"
            />
            <input
              type="text"
              placeholder="Amplifier/Receiver"
              value={gearProfile.setup.amplifier}
              onChange={(e) => handleSetupChange('amplifier', e.target.value)}
              className="bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500"
            />
            <input
              type="text"
              placeholder="Headphones"
              value={gearProfile.setup.headphones}
              onChange={(e) => handleSetupChange('headphones', e.target.value)}
              className="bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500"
            />
          </div>

          <textarea
            placeholder="Room/Space description"
            value={gearProfile.setup.roomDescription}
            onChange={(e) => handleSetupChange('roomDescription', e.target.value)}
            className="w-full mt-4 bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500"
            rows="3"
          />

          <textarea
            placeholder="Notes about the setup"
            value={gearProfile.setup.setupNotes}
            onChange={(e) => handleSetupChange('setupNotes', e.target.value)}
            className="w-full mt-4 bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500"
            rows="3"
          />
        </div>

        {/* Listening Rituals Section */}
        <div className="bg-white/5 border border-white/10 rounded-lg p-6 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="w-5 h-5 text-accent" />
            <h2 className="text-2xl font-semibold">Listening Rituals</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-400 mb-2">Favorite time to listen</label>
              <select
                value={gearProfile.rituals.favoriteTime}
                onChange={(e) => handleRitualChange('favoriteTime', e.target.value)}
                className="w-full bg-white/10 border border-white/20 rounded px-3 py-2 text-white"
              >
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="evening">Evening</option>
                <option value="late-night">Late Night</option>
              </select>
            </div>

            <div>
              <label className="block text-sm text-gray-400 mb-2">Preferred format</label>
              <select
                value={gearProfile.rituals.preferredFormat}
                onChange={(e) => handleRitualChange('preferredFormat', e.target.value)}
                className="w-full bg-white/10 border border-white/20 rounded px-3 py-2 text-white"
              >
                <option value="vinyl">Vinyl</option>
                <option value="cd">CD</option>
                <option value="cassette">Cassette</option>
                <option value="digital">Digital</option>
                <option value="mixed">Mixed</option>
              </select>
            </div>
          </div>

          <textarea
            placeholder="Cleaning routine notes"
            value={gearProfile.rituals.cleaningRoutine}
            onChange={(e) => handleRitualChange('cleaningRoutine', e.target.value)}
            className="w-full mt-4 bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500"
            rows="2"
          />

          <textarea
            placeholder="Any listening rules or habits"
            value={gearProfile.rituals.listeningHabits}
            onChange={(e) => handleRitualChange('listeningHabits', e.target.value)}
            className="w-full mt-4 bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500"
            rows="3"
          />
        </div>

        {/* Wishlist Section */}
        <div className="bg-white/5 border border-white/10 rounded-lg p-6 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Disc3 className="w-5 h-5 text-accent" />
            <h2 className="text-2xl font-semibold">Wishlist</h2>
          </div>

          <div className="space-y-3 mb-4">
            <input
              type="text"
              placeholder="Item name (record, gear, etc.)"
              value={wishlistInput}
              onChange={(e) => setWishlistInput(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleAddWishlistItem()}
              className="w-full bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500"
            />
            <textarea
              placeholder="Optional notes"
              value={wishlistNotes}
              onChange={(e) => setWishlistNotes(e.target.value)}
              className="w-full bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500"
              rows="2"
            />
            <button
              onClick={handleAddWishlistItem}
              className="flex items-center gap-2 bg-accent hover:bg-blue-600 text-white px-4 py-2 rounded font-medium transition"
            >
              <Plus className="w-4 h-4" />
              Add to Wishlist
            </button>
          </div>

          <div className="space-y-2">
            {gearProfile.wishlist.length === 0 ? (
              <p className="text-gray-400">No items yet. Add something you want!</p>
            ) : (
              gearProfile.wishlist.map(item => (
                <div key={item.id} className="bg-white/10 border border-white/20 rounded p-3 flex justify-between items-start">
                  <div className="flex-1">
                    <p className="font-medium">{item.name}</p>
                    {item.notes && <p className="text-sm text-gray-400 mt-1">{item.notes}</p>}
                  </div>
                  <button
                    onClick={() => handleRemoveWishlistItem(item.id)}
                    className="text-gray-400 hover:text-red-400 ml-2"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Save Section */}
        <div className="flex items-center justify-between">
          <button
            onClick={handleSave}
            className="flex items-center gap-2 bg-accent hover:bg-blue-600 text-white px-6 py-3 rounded-lg font-medium transition"
          >
            <Save className="w-5 h-5" />
            Save Profile
          </button>
          {saveMessage && (
            <div className="flex items-center gap-2 text-green-400">
              <Check className="w-5 h-5" />
              {saveMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

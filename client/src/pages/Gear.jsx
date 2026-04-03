import React, { useState, useEffect } from 'react';
import { get, put } from '../utils/api';
import { Headphones, Speaker, Disc3, Save, Plus, X, Clock, Settings, Check, Radio, Smartphone, Music, Monitor, Wifi, Loader2 } from 'lucide-react';

// Music tech devices with era labels and icons
const TECH_DEVICES = [
  { id: 'record_player', name: 'Record Player', era: '1950s+', icon: '🎵', category: 'analog' },
  { id: 'radio', name: 'AM/FM Radio', era: '1960s+', icon: '📻', category: 'broadcast' },
  { id: '8track', name: '8-Track Player', era: '1970s', icon: '📼', category: 'analog' },
  { id: 'boombox', name: 'Boombox', era: '1980s', icon: '📻', category: 'portable' },
  { id: 'walkman', name: 'Walkman', era: '1980s', icon: '🎧', category: 'portable' },
  { id: 'cd_player', name: 'CD Player', era: '1990s', icon: '💿', category: 'digital' },
  { id: 'discman', name: 'Discman', era: '1990s', icon: '💿', category: 'portable' },
  { id: 'minidisc', name: 'MiniDisc', era: '1990s', icon: '💽', category: 'digital' },
  { id: 'napster', name: 'Napster / P2P', era: '2000', icon: '💾', category: 'software' },
  { id: 'ipod', name: 'iPod', era: '2001', icon: '🎵', category: 'portable' },
  { id: 'itunes', name: 'iTunes Store', era: '2003', icon: '🍎', category: 'software' },
  { id: 'pandora', name: 'Pandora', era: '2005', icon: '📡', category: 'streaming' },
  { id: 'spotify', name: 'Spotify', era: '2008', icon: '🟢', category: 'streaming' },
  { id: 'soundcloud', name: 'SoundCloud', era: '2008', icon: '☁️', category: 'streaming' },
  { id: 'apple_music', name: 'Apple Music', era: '2015', icon: '🍎', category: 'streaming' },
  { id: 'tidal', name: 'Tidal', era: '2015', icon: '🌊', category: 'streaming' },
  { id: 'vinyl_revival', name: 'Vinyl Revival Setup', era: '2010s', icon: '🎶', category: 'analog' },
  { id: 'hifi_dac', name: 'Hi-Fi DAC', era: '2010s+', icon: '🔊', category: 'audiophile' },
  { id: 'airpods', name: 'AirPods / Wireless', era: '2016+', icon: '🎧', category: 'portable' },
];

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
  const [techHistory, setTechHistory] = useState([]);
  const [activeTab, setActiveTab] = useState('history');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadFromServer();
  }, []);

  const loadFromServer = async () => {
    try {
      const res = await get('/settings');
      const data = res.data || res;
      if (data.gear_profile && Object.keys(data.gear_profile).length > 0) {
        setGearProfile({ ...defaultGearProfile, ...data.gear_profile });
      } else {
        // Migrate from localStorage if server has no data
        const stored = localStorage.getItem('oml_gear_profile');
        if (stored) {
          try {
            const parsed = JSON.parse(stored);
            setGearProfile({ ...defaultGearProfile, ...parsed });
          } catch (e) {}
        }
      }
      if (Array.isArray(data.tech_history) && data.tech_history.length > 0) {
        setTechHistory(data.tech_history);
      } else {
        // Migrate from localStorage
        const historyStored = localStorage.getItem('oml_tech_history');
        if (historyStored) {
          try {
            setTechHistory(JSON.parse(historyStored));
          } catch (e) {}
        }
      }
    } catch (e) {
      console.error('Failed to load settings from server:', e);
      // Fallback to localStorage
      try {
        const stored = localStorage.getItem('oml_gear_profile');
        if (stored) setGearProfile({ ...defaultGearProfile, ...JSON.parse(stored) });
        const historyStored = localStorage.getItem('oml_tech_history');
        if (historyStored) setTechHistory(JSON.parse(historyStored));
      } catch (e2) {}
    } finally {
      setLoading(false);
    }
  };

  const toggleDevice = (deviceId) => {
    setTechHistory(prev => {
      const exists = prev.find(d => d.id === deviceId);
      if (exists) {
        return prev.filter(d => d.id !== deviceId);
      } else {
        return [...prev, { id: deviceId, year: '', memory: '' }];
      }
    });
  };

  const updateDeviceDetail = (deviceId, field, value) => {
    setTechHistory(prev =>
      prev.map(d => d.id === deviceId ? { ...d, [field]: value } : d)
    );
  };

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

  const handleSave = async () => {
    setSaving(true);
    try {
      await put('/settings', {
        gear_profile: gearProfile,
        tech_history: techHistory,
      });
      // Also keep localStorage as local cache
      localStorage.setItem('oml_gear_profile', JSON.stringify(gearProfile));
      localStorage.setItem('oml_tech_history', JSON.stringify(techHistory));
      setSaveMessage('Saved to your account!');
    } catch (e) {
      console.error('Failed to save to server:', e);
      // Fallback: save to localStorage
      localStorage.setItem('oml_gear_profile', JSON.stringify(gearProfile));
      localStorage.setItem('oml_tech_history', JSON.stringify(techHistory));
      setSaveMessage('Saved locally (offline mode)');
    } finally {
      setSaving(false);
      setTimeout(() => setSaveMessage(''), 3000);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-primary text-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-accent animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-primary text-white p-6">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <Headphones className="w-8 h-8 text-accent" />
            <h1 className="text-4xl font-bold">Gear & Rituals</h1>
          </div>
          <p className="text-gray-400">Your music tech history, listening setup, and habits</p>
        </div>

        {/* Tab Navigation */}
        <div className="flex gap-1 mb-6 bg-white/5 rounded-lg p-1">
          {[
            { id: 'history', label: 'Tech History', icon: Radio },
            { id: 'setup', label: 'Current Setup', icon: Speaker },
            { id: 'rituals', label: 'Rituals & Wishlist', icon: Clock },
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

        {/* ============ MUSIC TECH HISTORY TAB ============ */}
        {activeTab === 'history' && (
          <div className="space-y-6">
            <div className="bg-white/5 border border-white/10 rounded-lg p-6">
              <h2 className="text-2xl font-semibold mb-2">Your Music Tech Journey</h2>
              <p className="text-gray-400 text-sm mb-6">
                Select every device you've owned or used. Add the year you got it and a memory attached to it.
              </p>

              {/* Device grid */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 mb-8">
                {TECH_DEVICES.map(device => {
                  const isSelected = techHistory.some(d => d.id === device.id);
                  return (
                    <button
                      key={device.id}
                      onClick={() => toggleDevice(device.id)}
                      className={`relative p-4 rounded-xl border-2 transition-all text-left ${
                        isSelected
                          ? 'border-accent bg-accent/10 shadow-lg shadow-accent/5'
                          : 'border-white/10 bg-white/5 hover:border-white/30'
                      }`}
                    >
                      {isSelected && (
                        <div className="absolute top-2 right-2">
                          <Check className="w-4 h-4 text-accent" />
                        </div>
                      )}
                      <div className="text-2xl mb-2">{device.icon}</div>
                      <div className="text-sm font-medium text-white">{device.name}</div>
                      <div className="text-xs text-gray-500">{device.era}</div>
                    </button>
                  );
                })}
              </div>

              {/* Selected devices timeline */}
              {techHistory.length > 0 && (
                <div>
                  <h3 className="text-lg font-semibold mb-4 text-accent">Your Timeline</h3>
                  <div className="relative">
                    <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-accent/30" />
                    <div className="space-y-4">
                      {techHistory
                        .map(h => ({ ...h, device: TECH_DEVICES.find(d => d.id === h.id) }))
                        .filter(h => h.device)
                        .sort((a, b) => (a.year || '9999').localeCompare(b.year || '9999'))
                        .map(item => (
                          <div key={item.id} className="relative flex gap-4 pl-8">
                            <div className="absolute left-2 top-3 w-4 h-4 rounded-full bg-accent/20 border-2 border-accent" />
                            <div className="flex-1 bg-white/5 border border-white/10 rounded-lg p-4">
                              <div className="flex items-center gap-3 mb-2">
                                <span className="text-xl">{item.device.icon}</span>
                                <div className="flex-1">
                                  <span className="font-medium text-white">{item.device.name}</span>
                                  <span className="text-gray-500 text-sm ml-2">({item.device.era})</span>
                                </div>
                                <input
                                  type="text"
                                  value={item.year || ''}
                                  onChange={(e) => updateDeviceDetail(item.id, 'year', e.target.value)}
                                  placeholder="Year"
                                  className="w-20 text-center bg-white/10 border border-white/20 rounded px-2 py-1 text-sm text-gray-300 focus:outline-none focus:border-accent"
                                />
                              </div>
                              <input
                                type="text"
                                value={item.memory || ''}
                                onChange={(e) => updateDeviceDetail(item.id, 'memory', e.target.value)}
                                placeholder="Attach a memory... (e.g., 'Got my first Walkman for Christmas 1988')"
                                className="w-full bg-transparent border-b border-white/10 text-sm text-gray-300 py-1 focus:outline-none focus:border-accent placeholder-gray-600"
                              />
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============ CURRENT SETUP TAB ============ */}
        {activeTab === 'setup' && (
        <>
        <div className="bg-white/5 border border-white/10 rounded-lg p-6 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Speaker className="w-5 h-5 text-accent" />
            <h2 className="text-2xl font-semibold">Listening Setup</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input type="text" placeholder="Turntable" value={gearProfile.setup.turntable} onChange={(e) => handleSetupChange('turntable', e.target.value)} className="bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500" />
            <input type="text" placeholder="Speakers" value={gearProfile.setup.speakers} onChange={(e) => handleSetupChange('speakers', e.target.value)} className="bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500" />
            <input type="text" placeholder="Amplifier/Receiver" value={gearProfile.setup.amplifier} onChange={(e) => handleSetupChange('amplifier', e.target.value)} className="bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500" />
            <input type="text" placeholder="Headphones" value={gearProfile.setup.headphones} onChange={(e) => handleSetupChange('headphones', e.target.value)} className="bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500" />
          </div>

          <textarea placeholder="Room/Space description" value={gearProfile.setup.roomDescription} onChange={(e) => handleSetupChange('roomDescription', e.target.value)} className="w-full mt-4 bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500" rows="3" />
          <textarea placeholder="Notes about the setup" value={gearProfile.setup.setupNotes} onChange={(e) => handleSetupChange('setupNotes', e.target.value)} className="w-full mt-4 bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500" rows="3" />
        </div>
        </>
        )}

        {/* ============ RITUALS & WISHLIST TAB ============ */}
        {activeTab === 'rituals' && (
        <>
        <div className="bg-white/5 border border-white/10 rounded-lg p-6 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="w-5 h-5 text-accent" />
            <h2 className="text-2xl font-semibold">Listening Rituals</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-400 mb-2">Favorite time to listen</label>
              <select value={gearProfile.rituals.favoriteTime} onChange={(e) => handleRitualChange('favoriteTime', e.target.value)} className="w-full bg-white/10 border border-white/20 rounded px-3 py-2 text-white">
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="evening">Evening</option>
                <option value="late-night">Late Night</option>
              </select>
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-2">Preferred format</label>
              <select value={gearProfile.rituals.preferredFormat} onChange={(e) => handleRitualChange('preferredFormat', e.target.value)} className="w-full bg-white/10 border border-white/20 rounded px-3 py-2 text-white">
                <option value="vinyl">Vinyl</option>
                <option value="cd">CD</option>
                <option value="cassette">Cassette</option>
                <option value="digital">Digital</option>
                <option value="mixed">Mixed</option>
              </select>
            </div>
          </div>

          <textarea placeholder="Cleaning routine notes" value={gearProfile.rituals.cleaningRoutine} onChange={(e) => handleRitualChange('cleaningRoutine', e.target.value)} className="w-full mt-4 bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500" rows="2" />
          <textarea placeholder="Any listening rules or habits" value={gearProfile.rituals.listeningHabits} onChange={(e) => handleRitualChange('listeningHabits', e.target.value)} className="w-full mt-4 bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500" rows="3" />
        </div>

        <div className="bg-white/5 border border-white/10 rounded-lg p-6 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Disc3 className="w-5 h-5 text-accent" />
            <h2 className="text-2xl font-semibold">Wishlist</h2>
          </div>

          <div className="space-y-3 mb-4">
            <input type="text" placeholder="Item name (record, gear, etc.)" value={wishlistInput} onChange={(e) => setWishlistInput(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && handleAddWishlistItem()} className="w-full bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500" />
            <textarea placeholder="Optional notes" value={wishlistNotes} onChange={(e) => setWishlistNotes(e.target.value)} className="w-full bg-white/10 border border-white/20 rounded px-3 py-2 text-white placeholder-gray-500" rows="2" />
            <button onClick={handleAddWishlistItem} className="flex items-center gap-2 bg-accent hover:bg-blue-600 text-white px-4 py-2 rounded font-medium transition">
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
                  <button onClick={() => handleRemoveWishlistItem(item.id)} className="text-gray-400 hover:text-red-400 ml-2">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
        </>
        )}

        {/* Save Section */}
        <div className="flex items-center justify-between mt-6">
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 bg-accent hover:bg-blue-600 disabled:opacity-50 text-white px-6 py-3 rounded-lg font-medium transition"
          >
            {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
            {saving ? 'Saving...' : 'Save Profile'}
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

import React, { useState, useEffect } from 'react';
import { Settings, LogOut, Eye, EyeOff, Check } from 'lucide-react';
import { get, put } from '../utils/api.js';

function PasswordChangeForm() {
  const [form, setForm] = useState({ current: '', newPass: '', confirm: '' });
  const [showPass, setShowPass] = useState(false);
  const [status, setStatus] = useState(null); // 'saving' | 'success' | 'error'
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (form.newPass.length < 6) {
      setErrorMsg('New password must be at least 6 characters');
      return;
    }
    if (form.newPass !== form.confirm) {
      setErrorMsg('Passwords do not match');
      return;
    }
    setStatus('saving');
    try {
      await put('/profile/password', {
        current_password: form.current,
        new_password: form.newPass,
      });
      setStatus('success');
      setForm({ current: '', newPass: '', confirm: '' });
      setTimeout(() => setStatus(null), 3000);
    } catch (err) {
      setStatus('error');
      setErrorMsg(err.message || 'Failed to change password. Check your current password.');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {status === 'success' && (
        <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-3 text-green-200 text-sm flex items-center gap-2">
          <Check className="w-4 h-4" /> Password updated successfully
        </div>
      )}
      {errorMsg && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-200 text-sm">
          {errorMsg}
        </div>
      )}
      <div>
        <label className="block text-sm font-medium text-gray-300 mb-1">Current Password</label>
        <div className="relative">
          <input
            type={showPass ? 'text' : 'password'}
            value={form.current}
            onChange={e => setForm(f => ({ ...f, current: e.target.value }))}
            className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:border-accent focus:outline-none pr-10"
            placeholder="Enter current password"
            required
          />
          <button type="button" onClick={() => setShowPass(!showPass)} className="absolute right-3 top-2.5 text-gray-500 hover:text-white">
            {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-300 mb-1">New Password</label>
        <input
          type={showPass ? 'text' : 'password'}
          value={form.newPass}
          onChange={e => setForm(f => ({ ...f, newPass: e.target.value }))}
          className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:border-accent focus:outline-none"
          placeholder="At least 6 characters"
          required
          minLength={6}
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-300 mb-1">Confirm New Password</label>
        <input
          type={showPass ? 'text' : 'password'}
          value={form.confirm}
          onChange={e => setForm(f => ({ ...f, confirm: e.target.value }))}
          className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:border-accent focus:outline-none"
          placeholder="Confirm new password"
          required
        />
      </div>
      <button
        type="submit"
        disabled={status === 'saving'}
        className="px-4 py-2 bg-accent hover:bg-accent-dark disabled:bg-gray-600 text-white font-medium rounded transition-colors"
      >
        {status === 'saving' ? 'Updating...' : 'Change Password'}
      </button>
    </form>
  );
}

function Profile({ user }) {
  const [activeTab, setActiveTab] = useState('account');
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [error, setError] = useState('');

  // Account tab state
  const [profileData, setProfileData] = useState({
    username: '',
    name: '',
    email: '',
    bio: '',
    favorite_genres: '',
    created_at: '',
  });

  const [editData, setEditData] = useState({
    name: '',
    email: '',
    bio: '',
    favorite_genres: '',
  });

  // Preferences state
  const [prefs, setPrefs] = useState(() =>
    JSON.parse(localStorage.getItem('oml_prefs') || '{"compactView":false,"showAlbumArt":true,"connectionRequests":true,"sharedStories":true}')
  );

  // Fetch user profile on mount
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const [profileRes, settingsRes] = await Promise.all([
          get('/auth/me'),
          get('/settings/preferences').catch(() => null),
        ]);
        const response = profileRes.data || profileRes;
        setProfileData({
          username: response.username || '',
          name: response.name || '',
          email: response.email || '',
          bio: response.bio || '',
          favorite_genres: response.favoriteGenres || response.favorite_genres || '',
          created_at: response.createdAt || response.created_at || '',
        });
        setEditData({
          name: response.name || '',
          email: response.email || '',
          bio: response.bio || '',
          favorite_genres: response.favoriteGenres || response.favorite_genres || '',
        });

        // Load server-side preferences if available
        const serverPrefs = settingsRes?.data?.preferences || settingsRes?.preferences;
        if (serverPrefs && Object.keys(serverPrefs).length > 0) {
          setPrefs(serverPrefs);
          localStorage.setItem('oml_prefs', JSON.stringify(serverPrefs));
        }
      } catch (err) {
        console.error('Failed to fetch profile:', err);
        setError('Failed to load profile');
      }
    };

    fetchProfile();
  }, []);

  const updatePref = (key, value) => {
    const updated = { ...prefs, [key]: value };
    setPrefs(updated);
    localStorage.setItem('oml_prefs', JSON.stringify(updated));
    // Persist to server (fire-and-forget)
    put('/settings/preferences', { value: updated }).catch(() => {});
  };

  const handleEditChange = (field, value) => {
    setEditData(prev => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSaveChanges = async () => {
    setLoading(true);
    setError('');
    setSuccessMessage('');

    try {
      const res = await put('/profile', editData);
      const response = res.data || res;

      setProfileData({
        ...profileData,
        name: response.name || '',
        email: response.email || '',
        bio: response.bio || '',
        favorite_genres: response.favoriteGenres || response.favorite_genres || '',
      });

      setSuccessMessage('Profile updated successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (err) {
      console.error('Failed to save profile:', err);
      setError('Failed to save changes. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-4xl font-bold text-white">Profile Settings</h1>
        <p className="text-gray-400 mt-1">Manage your account and preferences</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-white/10">
        <button
          onClick={() => setActiveTab('account')}
          className={`py-3 px-4 font-medium border-b-2 transition-colors ${
            activeTab === 'account'
              ? 'text-accent border-accent'
              : 'text-gray-400 border-transparent hover:text-white'
          }`}
        >
          Account
        </button>
        <button
          onClick={() => setActiveTab('preferences')}
          className={`py-3 px-4 font-medium border-b-2 transition-colors ${
            activeTab === 'preferences'
              ? 'text-accent border-accent'
              : 'text-gray-400 border-transparent hover:text-white'
          }`}
        >
          Preferences
        </button>
        <button
          onClick={() => setActiveTab('about')}
          className={`py-3 px-4 font-medium border-b-2 transition-colors ${
            activeTab === 'about'
              ? 'text-accent border-accent'
              : 'text-gray-400 border-transparent hover:text-white'
          }`}
        >
          About
        </button>
      </div>

      {/* Account Tab - Editable */}
      {activeTab === 'account' && (
        <div className="space-y-6">
          {error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 text-red-200">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-4 text-green-200">
              {successMessage}
            </div>
          )}

          <div className="bg-white/5 border border-white/10 rounded-lg p-6">
            <h2 className="text-xl font-bold text-white mb-4">Account Information</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  value={profileData.username}
                  readOnly
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-gray-500 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Name
                </label>
                <input
                  type="text"
                  value={editData.name}
                  onChange={(e) => handleEditChange('name', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:border-accent focus:outline-none transition-colors"
                  placeholder="Enter your name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={editData.email}
                  onChange={(e) => handleEditChange('email', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:border-accent focus:outline-none transition-colors"
                  placeholder="Enter your email"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Bio
                </label>
                <textarea
                  value={editData.bio}
                  onChange={(e) => handleEditChange('bio', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:border-accent focus:outline-none transition-colors resize-none"
                  placeholder="Tell us about yourself"
                  rows="4"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Favorite Genres
                </label>
                <input
                  type="text"
                  value={editData.favorite_genres}
                  onChange={(e) => handleEditChange('favorite_genres', e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:border-accent focus:outline-none transition-colors"
                  placeholder="e.g., Rock, Jazz, Classical"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Member Since
                </label>
                <input
                  type="text"
                  value={profileData.created_at ? new Date(profileData.created_at).toLocaleDateString() : 'Unknown'}
                  readOnly
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-gray-500 cursor-not-allowed"
                />
              </div>

              <button
                onClick={handleSaveChanges}
                disabled={loading}
                className="w-full px-4 py-2 bg-accent hover:bg-accent-dark disabled:bg-gray-600 text-white font-medium rounded transition-colors"
              >
                {loading ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-lg p-6">
            <h2 className="text-xl font-bold text-white mb-4">Security</h2>
            <PasswordChangeForm />
          </div>
        </div>
      )}

      {/* Preferences Tab */}
      {activeTab === 'preferences' && (
        <div className="space-y-6">
          <div className="bg-white/5 border border-white/10 rounded-lg p-6">
            <h2 className="text-xl font-bold text-white mb-4">Display & Theme</h2>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-sm font-medium text-gray-300">
                    Dark Mode
                  </label>
                  <p className="text-xs text-gray-500 mt-1">Always enabled</p>
                </div>
                <div className="w-12 h-6 bg-accent rounded-full"></div>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-sm font-medium text-gray-300">
                    Compact View
                  </label>
                  <p className="text-xs text-gray-500 mt-1">Reduce spacing and padding</p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.compactView}
                  onChange={(e) => updatePref('compactView', e.target.checked)}
                  className="w-5 h-5"
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-sm font-medium text-gray-300">
                    Show Album Art
                  </label>
                  <p className="text-xs text-gray-500 mt-1">Display cover images in collections</p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.showAlbumArt}
                  onChange={(e) => updatePref('showAlbumArt', e.target.checked)}
                  className="w-5 h-5"
                />
              </div>
            </div>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-lg p-6">
            <h2 className="text-xl font-bold text-white mb-4">Notifications</h2>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-sm font-medium text-gray-300">
                    Connection Requests
                  </label>
                  <p className="text-xs text-gray-500 mt-1">Notify when invited to circles</p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.connectionRequests}
                  onChange={(e) => updatePref('connectionRequests', e.target.checked)}
                  className="w-5 h-5"
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-sm font-medium text-gray-300">
                    Shared Stories
                  </label>
                  <p className="text-xs text-gray-500 mt-1">Notify when connections share stories</p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.sharedStories}
                  onChange={(e) => updatePref('sharedStories', e.target.checked)}
                  className="w-5 h-5"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* About Tab */}
      {activeTab === 'about' && (
        <div className="space-y-6">
          <div className="bg-white/5 border border-white/10 rounded-lg p-6">
            <h2 className="text-xl font-bold text-white mb-4">About Open Music Lover</h2>

            <div className="space-y-4 text-gray-300">
              <div>
                <h3 className="font-semibold text-white mb-1">Version</h3>
                <p className="text-sm">0.1.0</p>
              </div>

              <div>
                <h3 className="font-semibold text-white mb-1">Built with</h3>
                <p className="text-sm">
                  React 19, Vite 5, Tailwind CSS
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-white mb-2">Philosophy</h3>
                <p className="text-sm leading-relaxed">
                  Open Music Lover is a place to document your relationship with music. It's not about
                  streaming counts or algorithms — it's about the stories, the concerts, the people, and
                  the moments that make your music collection personal.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-white mb-2">Built on</h3>
                <p className="text-sm">
                  The <span className="text-accent">Open Scaffold</span> genetic architecture pattern
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-lg p-6">
            <h2 className="text-xl font-bold text-white mb-4">Resources</h2>

            <div className="space-y-2">
              <button
                onClick={() => window.open('https://github.com/open-scaffold/docs', '_blank')}
                className="w-full text-left px-3 py-2 text-gray-300 hover:text-accent hover:bg-white/5 rounded transition-colors"
              >
                Documentation
              </button>
              <button
                onClick={() => window.open('https://github.com/open-scaffold/open-music-lover', '_blank')}
                className="w-full text-left px-3 py-2 text-gray-300 hover:text-accent hover:bg-white/5 rounded transition-colors"
              >
                Source Code
              </button>
              <button
                onClick={() => window.open('https://github.com/open-scaffold/open-music-lover/issues', '_blank')}
                className="w-full text-left px-3 py-2 text-gray-300 hover:text-accent hover:bg-white/5 rounded transition-colors"
              >
                Report an Issue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Profile;

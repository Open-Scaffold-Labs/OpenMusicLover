import React, { useState } from 'react';
import { Settings, LogOut } from 'lucide-react';

function Profile({ user }) {
  const [activeTab, setActiveTab] = useState('account');
  const [prefs, setPrefs] = useState(() =>
    JSON.parse(localStorage.getItem('oml_prefs') || '{"compactView":false,"showAlbumArt":true,"connectionRequests":true,"sharedStories":true}')
  );

  const updatePref = (key, value) => {
    const updated = { ...prefs, [key]: value };
    setPrefs(updated);
    localStorage.setItem('oml_prefs', JSON.stringify(updated));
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
        </button>        <button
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

      {/* Account Tab */}
      {activeTab === 'account' && (
        <div className="space-y-6">
          <div className="bg-white/5 border border-white/10 rounded-lg p-6">
            <h2 className="text-xl font-bold text-white mb-4">Account Information</h2>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  value={user?.username || ''}
                  readOnly
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-gray-500 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={user?.email || 'Not set'}
                  readOnly
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-gray-500 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Member Since
                </label>
                <input
                  type="text"
                  value={user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Unknown'}
                  readOnly
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-gray-500 cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-lg p-6">
            <h2 className="text-xl font-bold text-white mb-4">Security</h2>
            <button
              onClick={() => alert('Password change coming in a future update.')}
              className="px-4 py-2 bg-accent hover:bg-accent-dark text-white font-medium rounded transition-colors"
            >
              Change Password
            </button>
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
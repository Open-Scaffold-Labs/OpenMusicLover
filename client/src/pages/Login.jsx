import React, { useState } from 'react';
import { post, setToken } from '../utils/api';

function Login({ onLoginSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await post('/auth/login', { username, password });
      setToken(response.token);
      onLoginSuccess(response.user);
    } catch (err) {
      setError(err.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-primary flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Card */}
        <div className="bg-primary-light border border-white/10 rounded-lg p-8 backdrop-blur-sm">
          {/* Logo — Waveform arc */}
          <div className="flex justify-center mb-6">
            <svg viewBox="0 0 120 60" className="w-24 h-12">
              <defs>
                <linearGradient id="login-wave" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#3b82f6" />
                  <stop offset="100%" stopColor="#ec4899" />
                </linearGradient>
              </defs>
              <path d="M10 50 Q10 10 60 10 Q110 10 110 50" fill="none" stroke="url(#login-wave)" strokeWidth="5" strokeLinecap="round" />
              <circle cx="10" cy="50" r="4" fill="#3b82f6" />
              <circle cx="110" cy="50" r="4" fill="#ec4899" />
            </svg>
          </div>

          {/* Title */}
          <h1 className="text-3xl font-display font-bold text-white text-center mb-1 tracking-tight">
            rizzona
          </h1>
          <p className="text-gray-400 text-center mb-8 text-sm font-body">
            A music world, reimagined
          </p>

          {/* Error Message */}
          {error && (
            <div className="mb-4 p-3 bg-rose-500/20 border border-rose-400/30 rounded text-rose-300 text-sm">
              {error}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter your username"
                className="w-full px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2 bg-accent hover:bg-accent-dark text-white font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-6"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          {/* Demo Credentials Hint — only in development */}
          {import.meta.env.DEV && (
            <div className="mt-6 p-3 bg-accent/10 border border-accent/30 rounded">
              <p className="text-xs text-blue-200">
                <span className="font-semibold">Demo credentials:</span> username: <code className="bg-black/30 px-1 rounded">joe</code>, password: <code className="bg-black/30 px-1 rounded">music2024</code>
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="text-center mt-6 text-gray-500 text-xs">
          <p>Powered by Rizzona</p>
        </div>
      </div>
    </div>
  );
}

export default Login;

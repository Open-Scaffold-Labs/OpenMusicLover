import React, { useState, useEffect } from 'react';
import { Plus, CheckCircle, XCircle, Clock, Trash2, UserMinus, Music, Sparkles, MapPin } from 'lucide-react';
import { get, post, put, del } from '../utils/api';
import Modal from '../components/Modal';

function Connections() {
  const [connections, setConnections] = useState([]);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [sentInvites, setSentInvites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    username: '',
    message: '',
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [connectionsRes, pendingRes, sentRes] = await Promise.all([
        get('/connections'),
        get('/connections/pending'),
        get('/connections/sent'),
      ]);

      setConnections(connectionsRes.data || []);
      setPendingInvites(pendingRes.data || []);
      setSentInvites(sentRes.data || []);
    } catch (error) {
      console.error('Failed to fetch connections:', error);
    } finally {
      setLoading(false);
    }
  };
  const handleSendInvite = async () => {
    if (!inviteForm.username.trim()) return;

    try {
      await post('/connections/invite', {
        recipientUsername: inviteForm.username,
        message: inviteForm.message,
      });
      await fetchData();
      setShowModal(false);
      setInviteForm({ username: '', message: '' });
    } catch (error) {
      console.error('Failed to send invite:', error);
    }
  };

  const handleAcceptInvite = async (inviteId) => {
    try {
      await put(`/connections/${inviteId}/accept`, {});
      await fetchData();
    } catch (error) {
      console.error('Failed to accept invite:', error);
    }
  };

  const handleDeclineInvite = async (inviteId) => {
    try {
      await del(`/connections/${inviteId}`);
      await fetchData();
    } catch (error) {
      console.error('Failed to decline invite:', error);
    }
  };

  const handleRemoveConnection = async (id) => {
    if (!window.confirm('Remove this connection from your circle?')) return;
    try {
      await del(`/connections/${id}`);
      await fetchData();
    } catch (error) {
      console.error('Failed to remove connection:', error);
    }
  };

  const handleCancelInvite = async (id) => {
    try {
      await del(`/connections/${id}`);
      await fetchData();
    } catch (error) {
      console.error('Failed to cancel invite:', error);
    }
  };
  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-4xl font-bold text-white">Your Circle</h1>
          <p className="text-gray-400 mt-1 italic">
            You don't accept friend requests — you issue invitations
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="bg-accent hover:bg-accent-dark text-white font-medium py-2 px-4 rounded-lg transition-colors flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          Invite
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading connections...</div>
      ) : (
        <div className="space-y-6">
          {/* Your Circle */}
          <div>
            <h2 className="text-xl font-bold text-white mb-4">
              Trusted Circle ({connections.length})
            </h2>
            {connections.length === 0 ? (
              <div className="bg-white/5 border border-white/10 rounded-lg p-8 text-center text-gray-400">
                <p>No connections yet. Invite someone to start building your circle.</p>
              </div>
            ) : (              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {connections.map((conn) => (
                  <div
                    key={conn.id}
                    className="bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 transition-colors"
                  >
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 bg-accent/20 rounded-full flex items-center justify-center">
                        <span className="text-accent font-semibold text-sm">
                          {conn.connectedUser?.username?.[0]?.toUpperCase()}
                        </span>
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold text-white">
                          {conn.connectedUser?.username}
                        </h3>
                        <p className="text-xs text-gray-500">Connected</p>
                      </div>
                      <button
                        onClick={() => handleRemoveConnection(conn.id)}
                        className="p-1.5 text-gray-500 hover:text-warm hover:bg-white/10 rounded transition-colors"
                        title="Remove connection"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-sm text-gray-400">
                      {conn.createdAt ? `Friends since ${new Date(conn.createdAt).getFullYear()}` : 'Connected'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
          {/* Genre Journey Matches */}
          <div>
            <h2 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-accent" />
              Genre Journey Matches
            </h2>
            <p className="text-gray-400 text-sm mb-4">
              People whose musical journey overlaps with yours — not just shared artists, but shared paths
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* These would come from a matching API — showing demo matches */}
              {[
                {
                  username: 'sarah_vinyl',
                  overlap: ['indie rock', 'post-punk', 'shoegaze'],
                  sharedEra: '2000s Brooklyn scene',
                  matchScore: 87,
                  sharedArtists: 8,
                  bio: 'Death by Audio regular. Went from punk to ambient.',
                },
                {
                  username: 'mike_analog',
                  overlap: ['lo-fi', 'garage rock', 'psych rock'],
                  sharedEra: '90s Bay Area',
                  matchScore: 74,
                  sharedArtists: 5,
                  bio: 'Gilman Street kid turned record store owner.',
                },
                {
                  username: 'rj_frequencies',
                  overlap: ['electronic', 'dance-punk', 'art rock'],
                  sharedEra: 'DFA Records era',
                  matchScore: 69,
                  sharedArtists: 4,
                  bio: 'LCD Soundsystem changed everything. Still chasing that feeling.',
                },
              ].map((match) => (
                <div
                  key={match.username}
                  className="bg-gradient-to-br from-accent/5 to-secondary/5 border border-accent/20 rounded-xl p-5 hover:border-accent/40 transition-colors"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-accent/20 rounded-full flex items-center justify-center">
                        <span className="text-accent font-bold text-sm">
                          {match.username[0].toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <h3 className="font-semibold text-white">{match.username}</h3>
                        <p className="text-xs text-gray-500">{match.bio}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold text-accent">{match.matchScore}%</div>
                      <div className="text-xs text-gray-500">match</div>
                    </div>
                  </div>

                  <div className="mb-3">
                    <div className="flex items-center gap-1 text-xs text-gray-400 mb-1">
                      <MapPin className="w-3 h-3" />
                      Shared era: <span className="text-accent">{match.sharedEra}</span>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-gray-400">
                      <Music className="w-3 h-3" />
                      {match.sharedArtists} shared artists
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1 mb-3">
                    {match.overlap.map((g) => (
                      <span
                        key={g}
                        className="px-2 py-0.5 bg-accent/10 border border-accent/20 rounded-full text-xs text-accent"
                      >
                        {g}
                      </span>
                    ))}
                  </div>

                  <button
                    onClick={() => {
                      setInviteForm({ username: match.username, message: `Our ${match.sharedEra} genre paths overlap — let's connect!` });
                      setShowModal(true);
                    }}
                    className="w-full py-2 bg-accent/10 hover:bg-accent/20 border border-accent/30 text-accent text-sm rounded-lg transition-colors"
                  >
                    Invite to Circle
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Pending Invitations */}
          {pendingInvites.length > 0 && (
            <div>
              <h2 className="text-xl font-bold text-white mb-4">
                Pending Invitations ({pendingInvites.length})
              </h2>
              <div className="space-y-3">
                {pendingInvites.map((invite) => (
                  <div
                    key={invite.id}
                    className="bg-blue-500/10 border border-blue-400/30 rounded-lg p-4"
                  >
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div>
                        <h3 className="font-semibold text-white">
                          {invite.invitingUser?.username}
                        </h3>
                        <p className="text-sm text-gray-400">
                          {invite.message || 'Wants to add you to their circle'}
                        </p>
                      </div>
                      <span className="flex items-center gap-1 text-xs text-blue-300 flex-shrink-0">
                        <Clock className="w-3 h-3" />
                        Pending
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleAcceptInvite(invite.id)}
                        className="flex-1 flex items-center justify-center gap-2 bg-accent hover:bg-accent-dark text-white font-medium py-2 px-3 rounded transition-colors"
                      >
                        <CheckCircle className="w-4 h-4" />
                        Accept
                      </button>
                      <button
                        onClick={() => handleDeclineInvite(invite.id)}
                        className="flex-1 flex items-center justify-center gap-2 bg-gray-600/30 hover:bg-gray-600/50 text-gray-300 font-medium py-2 px-3 rounded transition-colors"
                      >
                        <XCircle className="w-4 h-4" />
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* Sent Invitations */}
          {sentInvites.length > 0 && (
            <div>
              <h2 className="text-xl font-bold text-white mb-4">
                Sent Invitations ({sentInvites.length})
              </h2>
              <div className="space-y-3">
                {sentInvites.map((invite) => (
                  <div
                    key={invite.id}
                    className="bg-amber-500/10 border border-amber-400/30 rounded-lg p-4"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="font-semibold text-white">
                          {invite.invitedUser?.username}
                        </h3>
                        <p className="text-sm text-gray-400">
                          {invite.message || 'Invitation to join your circle'}
                        </p>
                      </div>
                      <span className="flex items-center gap-1 text-xs text-amber-300 flex-shrink-0">
                        <Clock className="w-3 h-3" />
                        Waiting
                      </span>
                    </div>
                    <div className="mt-3 pt-3 border-t border-amber-400/20">
                      <button
                        onClick={() => handleCancelInvite(invite.id)}
                        className="text-sm text-gray-400 hover:text-warm transition-colors"
                      >
                        Cancel Invitation
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {/* Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)}>
        <div className="space-y-4">
          <h2 className="text-2xl font-bold text-white">Invite to Your Circle</h2>
          <p className="text-gray-400 text-sm">
            Carefully choose who you let into your music world
          </p>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Username
            </label>
            <input
              type="text"
              value={inviteForm.username}
              onChange={(e) => setInviteForm({ ...inviteForm, username: e.target.value })}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
              placeholder="Enter username"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Personal Message (optional)
            </label>
            <textarea
              value={inviteForm.message}
              onChange={(e) => setInviteForm({ ...inviteForm, message: e.target.value })}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded text-white placeholder-gray-500 focus:outline-none focus:border-accent transition-colors"
              placeholder="Why you'd like them in your circle..."
              rows="3"
            />
          </div>

          <div className="bg-accent/10 border border-accent/30 rounded p-3">
            <p className="text-sm text-gray-300">
              They'll receive an invitation to join your trusted circle and can share their musical memories with you.
            </p>
          </div>

          <button
            onClick={handleSendInvite}
            disabled={!inviteForm.username.trim()}
            className="w-full bg-accent hover:bg-accent-dark text-white font-medium py-2 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Send Invitation
          </button>
        </div>
      </Modal>
    </div>
  );
}

export default Connections;
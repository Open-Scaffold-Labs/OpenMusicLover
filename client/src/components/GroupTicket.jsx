import React, { useState, useEffect, useCallback } from 'react';
import {
  Users, UserPlus, Copy, Check, X, Crown, ChevronRight,
  Armchair, Loader2, Share2, ShoppingCart, Sparkles, Link2,
  ArrowLeft, RefreshCw, Trash2, Clock
} from 'lucide-react';
import { get, post, put, del } from '../utils/api';
import SeatGrid from './SeatGrid';

/**
 * GroupTicket — Coordinate group seat purchases with friends.
 *
 * Flow:
 * 1. Organizer creates a group for a specific event/section
 * 2. Shares a code or invites connections
 * 3. Each member picks their seats (max 2 per person)
 * 4. Organizer reviews all picks and checks out for everyone
 *
 * Props:
 *  - eventId, eventSectionId, venueSectionId, sectionName, sectionColor, pricePerSeat, maxSeats
 *  - event: { artist_name, title, venue_name, event_date }
 *  - onClose: exit group mode
 *  - onCheckoutComplete: callback after successful group checkout
 */
export default function GroupTicket({
  eventId,
  eventSectionId,
  venueSectionId,
  sectionName,
  sectionColor = '#3B82F6',
  pricePerSeat = 0,
  maxSeats = 6,
  event = {},
  onClose,
  onCheckoutComplete,
}) {
  const [step, setStep] = useState('lobby'); // lobby | pick-seats | review | confirmation
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Group state
  const [group, setGroup] = useState(null);
  const [myGroups, setMyGroups] = useState([]);
  const [members, setMembers] = useState([]);
  const [shareCodeCopied, setShareCodeCopied] = useState(false);

  // Invite state
  const [showInvite, setShowInvite] = useState(false);
  const [inviteUsername, setInviteUsername] = useState('');
  const [inviteLoading, setInviteLoading] = useState(false);
  const [connections, setConnections] = useState([]);

  // Join by code
  const [joinCode, setJoinCode] = useState('');
  const [joinLoading, setJoinLoading] = useState(false);

  // Seat picking for current user
  const [pickingSeats, setPickingSeats] = useState(false);
  const [mySeats, setMySeats] = useState([]);

  // Checkout
  const [checkoutResult, setCheckoutResult] = useState(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  // Load existing groups for this event
  useEffect(() => {
    loadMyGroups();
    loadConnections();
  }, []);

  const loadMyGroups = async () => {
    try {
      const res = await get('/groups/my');
      const groups = Array.isArray(res) ? res : res.data || [];
      setMyGroups(groups);

      // If there's an active group for this event/section, load it
      const existing = groups.find(
        g => g.event_id === eventId && g.event_section_id === eventSectionId && g.status === 'open'
      );
      if (existing) {
        await loadGroup(existing.id);
      }
    } catch (err) {
      console.error('Error loading groups:', err);
    }
  };

  const loadConnections = async () => {
    try {
      const res = await get('/connections');
      const conns = Array.isArray(res) ? res : res.data || [];
      setConnections(conns.filter(c => c.status === 'accepted'));
    } catch (err) {
      console.error('Error loading connections:', err);
    }
  };

  const loadGroup = async (groupId) => {
    try {
      setLoading(true);
      const res = await get(`/groups/${groupId}`);
      const data = res.data || res;
      setGroup(data);
      setMembers(data.members || []);

      // Find my seats
      const me = (data.members || []).find(m => m.role === 'organizer' || m.user_id === data.organizer_id);
      if (me) {
        setMySeats(me.selected_seats || []);
      }
    } catch (err) {
      console.error('Error loading group:', err);
      setError('Failed to load group');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateGroup = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await post('/groups', {
        event_id: eventId,
        event_section_id: eventSectionId,
        name: `${event.artist_name || event.title || 'Show'} Group`,
      });
      const data = res.data || res;
      setGroup(data);
      setMembers(data.members || []);
      setStep('lobby');
    } catch (err) {
      console.error('Error creating group:', err);
      setError(err.message || 'Failed to create group');
    } finally {
      setLoading(false);
    }
  };

  const handleInvite = async (userId) => {
    try {
      setInviteLoading(true);
      await post(`/groups/${group.id}/invite`, { user_id: userId });
      await loadGroup(group.id);
      setInviteUsername('');
    } catch (err) {
      setError(err.message || 'Failed to invite');
    } finally {
      setInviteLoading(false);
    }
  };

  const handleInviteByUsername = async () => {
    if (!inviteUsername.trim()) return;
    try {
      setInviteLoading(true);
      await post(`/groups/${group.id}/invite`, { username: inviteUsername.trim() });
      await loadGroup(group.id);
      setInviteUsername('');
    } catch (err) {
      setError(err.message || 'User not found');
    } finally {
      setInviteLoading(false);
    }
  };

  const handleJoinByCode = async () => {
    if (!joinCode.trim()) return;
    try {
      setJoinLoading(true);
      const res = await post('/groups/join-by-code', { share_code: joinCode.trim() });
      const data = res.data || res;
      if (data.group_id) {
        await loadGroup(data.group_id);
        setStep('lobby');
      }
      setJoinCode('');
    } catch (err) {
      setError(err.message || 'Invalid code');
    } finally {
      setJoinLoading(false);
    }
  };

  const handleCopyCode = () => {
    if (group?.share_code) {
      navigator.clipboard?.writeText(group.share_code);
      setShareCodeCopied(true);
      setTimeout(() => setShareCodeCopied(false), 2000);
    }
  };

  const handleSeatConfirm = async ({ seat_ids, seatLabels }) => {
    try {
      setLoading(true);
      await put(`/groups/${group.id}/seats`, { seat_ids });
      setMySeats(seat_ids);
      setPickingSeats(false);
      await loadGroup(group.id);
    } catch (err) {
      setError(err.message || 'Failed to save seats');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckout = async () => {
    try {
      setCheckoutLoading(true);
      setError(null);
      const res = await post(`/groups/${group.id}/checkout`);
      const data = res.data || res;
      setCheckoutResult(data);
      setStep('confirmation');
      if (onCheckoutComplete) onCheckoutComplete(data);
    } catch (err) {
      setError(err.message || 'Checkout failed');
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleLeave = async () => {
    try {
      await del(`/groups/${group.id}/leave`);
      setGroup(null);
      setMembers([]);
      setStep('lobby');
    } catch (err) {
      setError(err.message || 'Failed to leave group');
    }
  };

  const isOrganizer = group && members.find(m => m.role === 'organizer')?.user_id === (group.organizer_id);
  const totalGroupSeats = members.reduce((sum, m) => sum + (m.selected_seats || []).length, 0);
  const allMembersReady = members.filter(m => m.status === 'joined').every(m => (m.selected_seats || []).length > 0);

  // ─── Seat picking mode ───
  if (pickingSeats && group) {
    // Collect seats already picked by other members so we can mark them
    const otherMemberSeats = members
      .filter(m => m.user_id !== group.organizer_id || m.role !== 'organizer')
      .flatMap(m => m.selected_seats || []);

    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3 mb-2">
          <button onClick={() => setPickingSeats(false)} className="text-gray-400 hover:text-white">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h3 className="text-white font-bold">Pick Your Seats</h3>
            <p className="text-xs text-gray-400">Select up to 2 seats for yourself</p>
          </div>
        </div>
        <SeatGrid
          eventId={eventId}
          venueSectionId={venueSectionId}
          sectionName={sectionName}
          sectionColor={sectionColor}
          pricePerSeat={pricePerSeat}
          maxSeats={2}
          onConfirm={handleSeatConfirm}
          onBack={() => setPickingSeats(false)}
        />
      </div>
    );
  }

  // ─── Confirmation ───
  if (step === 'confirmation' && checkoutResult) {
    return (
      <div className="space-y-5">
        <div className="text-center py-6">
          <div className="w-16 h-16 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <Check className="w-8 h-8 text-green-400" />
          </div>
          <h3 className="text-2xl font-bold text-white mb-1">Group Tickets Confirmed!</h3>
          <p className="text-gray-400">
            {checkoutResult.total_seats} seats for {checkoutResult.orders?.length || 0} people
          </p>
        </div>

        {/* Per-member confirmation */}
        <div className="space-y-3">
          {(checkoutResult.orders || []).map((o, i) => (
            <div key={i} className="bg-white/5 border border-white/10 rounded-lg p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-accent/20 rounded-full flex items-center justify-center">
                  <Users className="w-4 h-4 text-accent" />
                </div>
                <div>
                  <p className="text-white font-medium">{o.member.name || o.member.username}</p>
                  <p className="text-xs text-gray-400">{o.quantity} seat{o.quantity !== 1 ? 's' : ''} · {o.confirmation_code}</p>
                </div>
              </div>
              <span className="text-accent font-bold">${o.total}</span>
            </div>
          ))}
        </div>

        <div className="bg-accent/10 border border-accent/20 rounded-lg p-4 text-center">
          <p className="text-lg font-bold text-white">Grand Total: ${checkoutResult.grand_total}</p>
          <p className="text-xs text-gray-400 mt-1">Each person's ticket is in their account</p>
        </div>

        <button
          onClick={onClose}
          className="w-full py-3 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors"
        >
          Done
        </button>
      </div>
    );
  }

  // ─── No group yet: create or join ───
  if (!group) {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-purple-500/20 rounded-full flex items-center justify-center">
              <Users className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <h3 className="text-white font-bold text-lg">Group Tickets</h3>
              <p className="text-sm text-gray-400">Pick seats together with friends</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-lg px-4 py-2 text-sm text-red-400">
            {error}
          </div>
        )}

        {/* Create a group */}
        <button
          onClick={handleCreateGroup}
          disabled={loading}
          className="w-full bg-gradient-to-r from-purple-600 to-accent hover:from-purple-500 hover:to-accent/80 text-white py-4 rounded-xl font-bold flex items-center justify-center gap-3 transition-all shadow-lg shadow-purple-500/20"
        >
          {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Crown className="w-5 h-5" />}
          Start a Group
        </button>

        <div className="flex items-center gap-3 text-gray-500 text-sm">
          <div className="flex-1 border-t border-white/10" />
          <span>or join an existing group</span>
          <div className="flex-1 border-t border-white/10" />
        </div>

        {/* Join by code */}
        <div className="flex gap-2">
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="Enter group code (e.g. GRP-A1B2C3)"
            className="flex-1 bg-white/5 border border-white/10 rounded-lg px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-accent/50"
          />
          <button
            onClick={handleJoinByCode}
            disabled={joinLoading || !joinCode.trim()}
            className="px-5 py-3 bg-accent/20 text-accent rounded-lg font-medium hover:bg-accent/30 transition-colors disabled:opacity-50"
          >
            {joinLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Join'}
          </button>
        </div>

        {/* Feature highlights */}
        <div className="grid grid-cols-3 gap-3 pt-2">
          {[
            { icon: Users, label: 'Up to 6 friends', desc: 'Coordinate together' },
            { icon: Armchair, label: 'Pick seats', desc: '2 per person' },
            { icon: ShoppingCart, label: 'One checkout', desc: 'Organizer pays' },
          ].map(({ icon: Icon, label, desc }, i) => (
            <div key={i} className="bg-white/5 rounded-lg p-3 text-center">
              <Icon className="w-5 h-5 text-purple-400 mx-auto mb-1" />
              <p className="text-xs font-medium text-white">{label}</p>
              <p className="text-xs text-gray-500">{desc}</p>
            </div>
          ))}
        </div>

        {/* Bottom back button — always reachable at the end of scroll */}
        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-lg font-medium text-gray-300 text-sm bg-white/10 hover:bg-white/20 transition-all flex items-center justify-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
      </div>
    );
  }

  // ─── Group lobby ───
  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-purple-500/20 rounded-full flex items-center justify-center">
            <Users className="w-5 h-5 text-purple-400" />
          </div>
          <div>
            <h3 className="text-white font-bold">{group.name || 'Group'}</h3>
            <p className="text-xs text-gray-400">
              {members.filter(m => m.status === 'joined').length} member{members.filter(m => m.status === 'joined').length !== 1 ? 's' : ''} ·{' '}
              {totalGroupSeats} seat{totalGroupSeats !== 1 ? 's' : ''} picked
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => loadGroup(group.id)}
            className="p-2 text-gray-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button onClick={onClose} className="text-gray-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-lg px-4 py-2 text-sm text-red-400 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-400 hover:text-red-300"><X className="w-3 h-3" /></button>
        </div>
      )}

      {/* Share code */}
      <div className="bg-gradient-to-r from-purple-500/10 to-accent/10 border border-purple-500/20 rounded-xl p-4">
        <p className="text-xs text-gray-400 uppercase tracking-wider mb-2">Share code — invite friends to join</p>
        <div className="flex items-center gap-3">
          <code className="flex-1 bg-black/30 text-purple-300 font-mono text-lg font-bold tracking-widest px-4 py-2.5 rounded-lg text-center">
            {group.share_code}
          </code>
          <button
            onClick={handleCopyCode}
            className="p-2.5 bg-purple-500/20 text-purple-400 rounded-lg hover:bg-purple-500/30 transition-colors"
          >
            {shareCodeCopied ? <Check className="w-5 h-5 text-green-400" /> : <Copy className="w-5 h-5" />}
          </button>
          <button
            onClick={() => {
              const text = `Join my group for ${event.artist_name || event.title}! Code: ${group.share_code}`;
              if (navigator.share) navigator.share({ text });
              else navigator.clipboard?.writeText(text);
            }}
            className="p-2.5 bg-accent/20 text-accent rounded-lg hover:bg-accent/30 transition-colors"
          >
            <Share2 className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Members list */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-gray-300">Members</h4>
          <button
            onClick={() => setShowInvite(!showInvite)}
            className="text-xs text-accent hover:text-accent/80 flex items-center gap-1"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Invite
          </button>
        </div>

        {members.map((m, i) => {
          const seatCount = (m.selected_seats || []).length;
          const isMe = i === 0; // First member is typically the current view context
          return (
            <div
              key={m.user_id}
              className={`flex items-center justify-between p-3 rounded-lg border transition-colors ${
                m.status === 'invited'
                  ? 'bg-yellow-500/5 border-yellow-500/20'
                  : seatCount > 0
                    ? 'bg-green-500/5 border-green-500/20'
                    : 'bg-white/5 border-white/10'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                  m.role === 'organizer' ? 'bg-purple-500/30 text-purple-300' : 'bg-accent/20 text-accent'
                }`}>
                  {m.role === 'organizer' ? <Crown className="w-4 h-4" /> : (m.name || m.username || '?')[0].toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-white text-sm font-medium">{m.name || m.username}</span>
                    {m.role === 'organizer' && <span className="text-xs text-purple-400 bg-purple-500/10 px-1.5 py-0.5 rounded">Organizer</span>}
                  </div>
                  <p className="text-xs text-gray-500">
                    {m.status === 'invited' ? (
                      <span className="text-yellow-400 flex items-center gap-1"><Clock className="w-3 h-3" /> Invited</span>
                    ) : seatCount > 0 ? (
                      <span className="text-green-400">
                        {seatCount} seat{seatCount !== 1 ? 's' : ''}: {(m.seat_labels || []).join(', ')}
                      </span>
                    ) : (
                      <span className="text-gray-500">No seats picked yet</span>
                    )}
                  </p>
                </div>
              </div>
              {seatCount > 0 && (
                <span className="text-xs font-medium text-green-400 bg-green-500/10 px-2 py-1 rounded">
                  <Check className="w-3 h-3 inline mr-1" />Ready
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Invite panel */}
      {showInvite && (
        <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-3">
          <h4 className="text-sm font-semibold text-white">Invite a Friend</h4>

          {/* By username */}
          <div className="flex gap-2">
            <input
              type="text"
              value={inviteUsername}
              onChange={(e) => setInviteUsername(e.target.value)}
              placeholder="Enter username"
              className="flex-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-accent/50"
            />
            <button
              onClick={handleInviteByUsername}
              disabled={inviteLoading || !inviteUsername.trim()}
              className="px-4 py-2 bg-accent rounded-lg text-white text-sm font-medium hover:bg-accent/80 transition-colors disabled:opacity-50"
            >
              {inviteLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Send'}
            </button>
          </div>

          {/* Quick-invite from connections */}
          {connections.length > 0 && (
            <div>
              <p className="text-xs text-gray-400 mb-2">Your connections</p>
              <div className="flex flex-wrap gap-2">
                {connections.slice(0, 8).map(c => {
                  const friendId = c.friend_id || c.invitee_id || c.inviter_id;
                  const friendName = c.friend_name || c.name || c.username;
                  const alreadyInGroup = members.some(m => m.user_id === friendId);
                  return (
                    <button
                      key={friendId}
                      onClick={() => !alreadyInGroup && handleInvite(friendId)}
                      disabled={alreadyInGroup || inviteLoading}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                        alreadyInGroup
                          ? 'bg-green-500/10 text-green-400 cursor-default'
                          : 'bg-white/10 text-white hover:bg-accent/20 hover:text-accent'
                      }`}
                    >
                      {alreadyInGroup ? <><Check className="w-3 h-3 inline mr-1" />{friendName}</> : <><UserPlus className="w-3 h-3 inline mr-1" />{friendName}</>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pick my seats button */}
      <button
        onClick={() => setPickingSeats(true)}
        className={`w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all ${
          mySeats.length > 0
            ? 'bg-white/10 text-white hover:bg-white/20 border border-white/10'
            : 'bg-gradient-to-r from-accent to-purple-500 text-white shadow-lg shadow-accent/20 hover:shadow-accent/30'
        }`}
      >
        <Armchair className="w-5 h-5" />
        {mySeats.length > 0 ? 'Change My Seats' : 'Pick My Seats'}
      </button>

      {/* Group summary + checkout (organizer only) */}
      {totalGroupSeats > 0 && (
        <div className="bg-gradient-to-br from-purple-500/5 to-accent/5 border border-purple-500/20 rounded-xl p-4 space-y-3">
          <h4 className="text-sm font-semibold text-white flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-purple-400" />
            Group Summary
          </h4>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-gray-400">
              <span>{totalGroupSeats} seats × ${pricePerSeat.toFixed(0)}</span>
              <span>${(totalGroupSeats * pricePerSeat).toFixed(0)}</span>
            </div>
            <div className="flex justify-between text-green-400 text-xs">
              <span>Hidden fees</span>
              <span>$0</span>
            </div>
            <div className="flex justify-between text-white font-bold text-lg pt-2 border-t border-white/10">
              <span>Group Total</span>
              <span>${(totalGroupSeats * pricePerSeat).toFixed(0)}</span>
            </div>
          </div>

          {isOrganizer ? (
            <button
              onClick={handleCheckout}
              disabled={checkoutLoading || !allMembersReady}
              className="w-full py-3 bg-gradient-to-r from-purple-600 to-accent hover:from-purple-500 hover:to-accent/80 text-white font-bold rounded-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg"
            >
              {checkoutLoading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <>
                  <ShoppingCart className="w-5 h-5" />
                  Checkout Group — ${(totalGroupSeats * pricePerSeat).toFixed(0)}
                </>
              )}
            </button>
          ) : (
            <div className="text-center text-sm text-gray-400 py-2">
              <Clock className="w-4 h-4 inline mr-1" />
              Waiting for organizer to checkout...
            </div>
          )}

          {isOrganizer && !allMembersReady && (
            <p className="text-xs text-yellow-400 text-center">
              Waiting for all members to pick their seats
            </p>
          )}
        </div>
      )}

      {/* Leave / Delete group */}
      <button
        onClick={handleLeave}
        className="w-full py-2 text-sm text-red-400 hover:text-red-300 hover:bg-red-500/5 rounded-lg transition-colors flex items-center justify-center gap-2"
      >
        <Trash2 className="w-3.5 h-3.5" />
        {isOrganizer ? 'Cancel Group' : 'Leave Group'}
      </button>

      {/* Bottom back button — always reachable at the end of scroll */}
      <button
        onClick={onClose}
        className="w-full py-2.5 rounded-lg font-medium text-gray-300 text-sm bg-white/10 hover:bg-white/20 transition-all flex items-center justify-center gap-1.5"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Tickets
      </button>
    </div>
  );
}

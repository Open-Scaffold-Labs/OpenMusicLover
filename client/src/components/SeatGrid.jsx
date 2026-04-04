import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Accessibility, Loader2, ArrowLeft, Sparkles, ZoomIn, ZoomOut, Eye, X, Users, ChevronDown, Brain, Settings2, Save, Wand2, Star, MapPin, ArrowUpDown } from 'lucide-react';
import { get, post, put } from '../utils/api';

/**
 * SeatGrid v3 — AI-Powered Seat Selection
 *
 * Unique features beyond Ticketmaster:
 *  - "Pick for Me" AI: one-tap auto-select using persistent user profile
 *  - Seat Score heatmap: every seat scored 1-10 based on your preferences
 *  - Persistent seat preferences (saved to profile, works across all events)
 *  - Friend proximity: sit near friends who already bought for this event
 *  - Purchase history learning: AI learns your habits over time
 *  - Preference quick-editor: set proximity/position/accessibility inline
 *  - Score overlay toggle: see the AI's rating on every seat
 *  - All Ticketmaster features: tooltips, zoom, best-available, legends
 */
export default function SeatGrid({
  eventId,
  venueSectionId,
  sectionName,
  sectionColor = '#3B82F6',
  pricePerSeat = 0,
  maxSeats = 6,
  onConfirm,
  onBack,
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [seatData, setSeatData] = useState(null);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [hoveredSeat, setHoveredSeat] = useState(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [desiredCount, setDesiredCount] = useState(2);
  const [showAccessibleOnly, setShowAccessibleOnly] = useState(false);
  const [justSelected, setJustSelected] = useState(null);
  const [showScores, setShowScores] = useState(false);
  const [aiScores, setAiScores] = useState({}); // seatId -> score data
  const [aiLoading, setAiLoading] = useState(false);
  const [aiReason, setAiReason] = useState('');
  const [showPrefs, setShowPrefs] = useState(false);
  const [prefs, setPrefs] = useState({
    proximity: 'close',
    position: 'center',
    accessible: false,
    prefer_aisle_access: false,
    avoid_edge: true,
    companions: [],
  });
  const [prefsSaved, setPrefsSaved] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const gridRef = useRef(null);
  const containerRef = useRef(null);

  // Load seat data
  useEffect(() => {
    if (!eventId || !venueSectionId) return;
    setLoading(true);
    setError(null);
    setSelectedSeats([]);
    setAiScores({});

    get(`/seats/available/${eventId}/${venueSectionId}`)
      .then(data => {
        const payload = data?.data || data;
        setSeatData(payload);
        setLoading(false);
      })
      .catch(err => {
        console.error('Failed to load seats:', err);
        setError('Could not load seats for this section.');
        setLoading(false);
      });
  }, [eventId, venueSectionId]);

  // Load user's saved seat preferences on mount
  useEffect(() => {
    if (prefsLoaded) return;
    get('/settings/seat_preferences')
      .then(data => {
        const saved = data?.data || data;
        if (saved && typeof saved === 'object' && Object.keys(saved).length > 0) {
          setPrefs(prev => ({ ...prev, ...saved }));
        }
        setPrefsLoaded(true);
      })
      .catch(() => setPrefsLoaded(true));
  }, [prefsLoaded]);

  // Save preferences
  const savePrefs = useCallback(async () => {
    try {
      await put('/settings/seat_preferences', prefs);
      setPrefsSaved(true);
      setTimeout(() => setPrefsSaved(false), 2000);
    } catch (e) {
      console.error('Failed to save prefs:', e);
    }
  }, [prefs]);

  // AI Pick for Me: calls the recommendation endpoint
  const aiPickForMe = useCallback(async () => {
    if (!eventId || !venueSectionId) return;
    setAiLoading(true);
    try {
      // Save prefs first so the backend uses the latest
      await put('/settings/seat_preferences', prefs).catch(() => {});

      const res = await get(`/seats/ai-recommend/${eventId}/${venueSectionId}?count=${desiredCount}`);
      const data = res?.data || res;

      if (data.recommendations && data.recommendations.length > 0) {
        // Map recommendations to the seat format SeatGrid uses
        const recommended = data.recommendations.map(r => ({
          id: r.id,
          seat_number: r.seat_number,
          row: r.row,
          status: 'available',
          is_accessible: r.is_accessible,
          is_aisle: r.is_aisle,
          seat_score: r.seat_score,
        }));
        setSelectedSeats(recommended);
        setAiReason(data.reason || '');

        // Build score map for heatmap
        const scoreMap = {};
        data.recommendations.forEach(r => {
          scoreMap[r.id] = { score: r.seat_score, factors: r.factors };
        });
        setAiScores(prev => ({ ...prev, ...scoreMap }));
        setShowScores(true);

        // Scroll to recommended row
        if (gridRef.current && data.recommendations[0]) {
          const rowIndex = seatData?.row_order?.indexOf(data.recommendations[0].row) ?? 0;
          const rowEl = gridRef.current.children[rowIndex];
          rowEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    } catch (err) {
      console.error('AI recommendation failed:', err);
    } finally {
      setAiLoading(false);
    }
  }, [eventId, venueSectionId, desiredCount, prefs, seatData]);

  // Fetch AI scores for all seats (heatmap mode)
  const fetchAllScores = useCallback(async () => {
    if (!eventId || !venueSectionId || !seatData) return;
    setAiLoading(true);
    try {
      await put('/settings/seat_preferences', prefs).catch(() => {});
      // Request max seats to get a broad scoring
      const res = await get(`/seats/ai-recommend/${eventId}/${venueSectionId}?count=${Math.min(seatData.available, 50)}`);
      const data = res?.data || res;
      if (data.recommendations) {
        const scoreMap = {};
        data.recommendations.forEach(r => {
          scoreMap[r.id] = { score: r.seat_score, factors: r.factors };
        });
        setAiScores(scoreMap);
      }
    } catch (e) { /* silent */ }
    finally { setAiLoading(false); }
  }, [eventId, venueSectionId, seatData, prefs]);

  const toggleSeat = useCallback((seat) => {
    if (seat.status === 'taken') return;
    setSelectedSeats(prev => {
      const exists = prev.find(s => s.id === seat.id);
      if (exists) return prev.filter(s => s.id !== seat.id);
      if (prev.length >= maxSeats) return prev;
      return [...prev, seat];
    });
    setJustSelected(seat.id);
    setTimeout(() => setJustSelected(null), 400);
  }, [maxSeats]);

  const isSelected = useCallback((seatId) => selectedSeats.some(s => s.id === seatId), [selectedSeats]);

  // Best Available (client-side fallback when AI isn't used)
  const findBestAvailable = useCallback((count) => {
    if (!seatData?.rows || !seatData?.row_order) return;
    const targetCount = Math.min(count, maxSeats);
    let bestCluster = null;
    let bestScore = -Infinity;

    for (const rowLabel of seatData.row_order) {
      const rowSeats = seatData.rows[rowLabel];
      const avail = rowSeats.filter(s => s.status === 'available');
      if (showAccessibleOnly && !avail.some(s => s.is_accessible)) continue;

      for (let i = 0; i <= avail.length - targetCount; i++) {
        const cluster = avail.slice(i, i + targetCount);
        let adjacent = true;
        for (let j = 1; j < cluster.length; j++) {
          if (cluster[j].seat_number - cluster[j - 1].seat_number > 2) { adjacent = false; break; }
        }
        if (!adjacent) continue;
        const rowIndex = seatData.row_order.indexOf(rowLabel);
        const rowScore = (seatData.row_order.length - rowIndex) * 10;
        const centerSeat = rowSeats.length / 2;
        const avgSeat = cluster.reduce((sum, s) => sum + s.seat_number, 0) / cluster.length;
        const score = rowScore - Math.abs(avgSeat - centerSeat) * 2;
        if (score > bestScore) { bestScore = score; bestCluster = cluster; }
      }
    }
    if (bestCluster) {
      setSelectedSeats(bestCluster);
      if (gridRef.current) {
        const rowIndex = seatData.row_order.indexOf(bestCluster[0].row);
        gridRef.current.children[rowIndex]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [seatData, maxSeats, showAccessibleOnly]);

  const zoomIn = () => setZoom(z => Math.min(z + 0.25, 2));
  const zoomOut = () => setZoom(z => Math.max(z - 0.25, 0.75));

  const handleSeatHover = useCallback((seat, e) => {
    setHoveredSeat(seat || null);
    if (e && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setTooltipPos({ x: e.clientX - rect.left, y: e.clientY - rect.top - 8 });
    }
  }, []);

  const runningTotal = useMemo(() => (selectedSeats.length * pricePerSeat).toFixed(0), [selectedSeats, pricePerSeat]);

  // Score color: 1-3 = red, 4-6 = yellow, 7-8 = green, 9-10 = bright green
  const scoreColor = (score) => {
    if (score >= 9) return '#22c55e';
    if (score >= 7) return '#4ade80';
    if (score >= 5) return '#facc15';
    if (score >= 3) return '#fb923c';
    return '#ef4444';
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3">
        <Loader2 className="w-8 h-8 text-accent animate-spin" />
        <p className="text-gray-400 text-sm">Loading seat map...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-red-400 text-sm">{error}</p>
        <button onClick={onBack} className="mt-4 text-accent text-sm underline">Go back</button>
      </div>
    );
  }

  if (seatData?.mode === 'quantity') {
    return (
      <div className="text-center py-12">
        <Users className="w-10 h-10 text-gray-500 mx-auto mb-3" />
        <p className="text-gray-400 text-sm">This section uses general admission — no assigned seats.</p>
        <button onClick={onBack} className="mt-4 text-accent text-sm underline">Go back</button>
      </div>
    );
  }

  const { rows, row_order, available, total } = seatData;
  const totalRows = row_order.length;

  return (
    <div className="flex flex-col gap-3 relative" ref={containerRef}>
      <style>{`
        @keyframes seat-pop { 0%{transform:scale(1)} 50%{transform:scale(1.3)} 100%{transform:scale(1)} }
        .seat-pulse { animation: seat-pop 0.3s ease-out; }
        @keyframes tooltip-in { 0%{opacity:0;transform:translateX(-50%) translateY(4px)} 100%{opacity:1;transform:translateX(-50%) translateY(0)} }
        .tooltip-anim { animation: tooltip-in 0.15s ease-out; }
        @keyframes shimmer { 0%{background-position:-200% 0} 100%{background-position:200% 0} }
        .ai-shimmer { background: linear-gradient(90deg, transparent, rgba(139,92,246,0.15), transparent); background-size: 200% 100%; animation: shimmer 1.5s ease-in-out infinite; }
        @keyframes glow-ring { 0%,100%{box-shadow:0 0 4px rgba(139,92,246,0.3)} 50%{box-shadow:0 0 12px rgba(139,92,246,0.6)} }
        .ai-glow { animation: glow-ring 2s ease-in-out infinite; }
      `}</style>

      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="flex items-center gap-1.5 text-gray-400 hover:text-white transition text-sm">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="text-right">
          <p className="text-white font-semibold text-sm">{sectionName}</p>
          <p className="text-gray-500 text-xs">{available} of {total} available</p>
        </div>
      </div>

      {/* ── AI Pick For Me — the hero feature ── */}
      <div className="bg-gradient-to-r from-purple-500/10 via-accent/10 to-purple-500/10 border border-purple-500/20 rounded-xl p-3 relative overflow-hidden">
        <div className="absolute inset-0 ai-shimmer" />
        <div className="relative flex items-center gap-3">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <Brain className="w-4 h-4 text-purple-400" />
              <span className="text-sm font-semibold text-white">AI Seat Picker</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">Rizzona Exclusive</span>
            </div>
            <p className="text-xs text-gray-400">
              {prefsLoaded && prefs.proximity !== 'close' || prefs.position !== 'center'
                ? `${prefs.proximity === 'close' ? 'Close to stage' : prefs.proximity === 'far' ? 'Further back' : 'Mid-section'} · ${prefs.position === 'center' ? 'Center' : prefs.position === 'aisle' ? 'Aisle' : 'Flexible'}`
                : 'Picks the best seats based on your saved preferences'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={desiredCount}
              onChange={(e) => setDesiredCount(Number(e.target.value))}
              className="appearance-none bg-white/10 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-gray-300 cursor-pointer"
            >
              {[1,2,3,4,5,6].filter(n => n <= maxSeats).map(n => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
            <button
              onClick={aiPickForMe}
              disabled={aiLoading}
              className="flex items-center gap-1.5 px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:bg-purple-800 text-white rounded-lg text-sm font-semibold transition-all shadow-lg shadow-purple-500/20"
            >
              {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
              Pick for Me
            </button>
          </div>
        </div>
        {/* Preferences toggle */}
        <button
          onClick={() => setShowPrefs(!showPrefs)}
          className="mt-2 flex items-center gap-1 text-[10px] text-purple-300/70 hover:text-purple-300 transition"
        >
          <Settings2 className="w-3 h-3" />
          {showPrefs ? 'Hide preferences' : 'Edit my seat preferences'}
        </button>

        {/* AI reason callout */}
        {aiReason && selectedSeats.length > 0 && (
          <div className="mt-2 flex items-center gap-2 text-xs text-purple-300 bg-purple-500/10 rounded-lg px-3 py-1.5">
            <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
            {aiReason}
          </div>
        )}
      </div>

      {/* ── Inline Preference Editor ── */}
      {showPrefs && (
        <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between mb-1">
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-gray-400" />
              My Seat Preferences
            </h4>
            <span className="text-[10px] text-gray-500">Saved to your profile forever</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Proximity */}
            <div>
              <label className="text-xs text-gray-400 mb-1 block flex items-center gap-1">
                <ArrowUpDown className="w-3 h-3" /> Distance from Stage
              </label>
              <div className="flex gap-1">
                {[['close', 'Close'], ['mid', 'Mid'], ['far', 'Far']].map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => setPrefs(p => ({...p, proximity: val}))}
                    className={`flex-1 py-1.5 rounded text-xs font-medium transition ${
                      prefs.proximity === val
                        ? 'bg-purple-500/30 text-purple-300 border border-purple-500/40'
                        : 'bg-white/5 text-gray-500 border border-white/10 hover:bg-white/10'
                    }`}
                  >{label}</button>
                ))}
              </div>
            </div>

            {/* Position */}
            <div>
              <label className="text-xs text-gray-400 mb-1 block flex items-center gap-1">
                <MapPin className="w-3 h-3" /> Seat Position
              </label>
              <div className="flex gap-1">
                {[['center', 'Center'], ['aisle', 'Aisle'], ['any', 'Any']].map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => setPrefs(p => ({...p, position: val}))}
                    className={`flex-1 py-1.5 rounded text-xs font-medium transition ${
                      prefs.position === val
                        ? 'bg-purple-500/30 text-purple-300 border border-purple-500/40'
                        : 'bg-white/5 text-gray-500 border border-white/10 hover:bg-white/10'
                    }`}
                  >{label}</button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer">
              <input type="checkbox" checked={prefs.accessible} onChange={e => setPrefs(p => ({...p, accessible: e.target.checked}))}
                className="accent-purple-500 w-3.5 h-3.5" />
              <Accessibility className="w-3.5 h-3.5" /> Accessible seating
            </label>
            <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer">
              <input type="checkbox" checked={prefs.prefer_aisle_access} onChange={e => setPrefs(p => ({...p, prefer_aisle_access: e.target.checked}))}
                className="accent-purple-500 w-3.5 h-3.5" />
              Quick aisle access
            </label>
            <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer">
              <input type="checkbox" checked={prefs.avoid_edge} onChange={e => setPrefs(p => ({...p, avoid_edge: e.target.checked}))}
                className="accent-purple-500 w-3.5 h-3.5" />
              Avoid edge seats
            </label>
          </div>

          <button
            onClick={savePrefs}
            className="w-full py-2 bg-purple-600/30 hover:bg-purple-600/50 border border-purple-500/30 rounded-lg text-xs font-medium text-purple-300 transition flex items-center justify-center gap-1.5"
          >
            {prefsSaved ? <><Star className="w-3.5 h-3.5" /> Saved!</> : <><Save className="w-3.5 h-3.5" /> Save to My Profile</>}
          </button>
        </div>
      )}

      {/* ── Controls bar ── */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          onClick={() => findBestAvailable(desiredCount)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-accent/20 hover:bg-accent/30 border border-accent/30 text-accent rounded-lg text-xs font-medium transition-all"
        >
          <Sparkles className="w-3.5 h-3.5" /> Best Available
        </button>

        {/* Score heatmap toggle */}
        <button
          onClick={() => {
            if (!showScores && Object.keys(aiScores).length === 0) fetchAllScores();
            setShowScores(!showScores);
          }}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all border ${
            showScores
              ? 'bg-purple-500/20 border-purple-500/40 text-purple-300'
              : 'bg-white/5 border-white/10 text-gray-500 hover:bg-white/10'
          }`}
        >
          <Brain className="w-3.5 h-3.5" /> {showScores ? 'Scores On' : 'Seat Scores'}
        </button>

        <div className="flex items-center gap-0.5 ml-auto">
          <button onClick={zoomOut} disabled={zoom <= 0.75} className="p-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg disabled:opacity-30 transition">
            <ZoomOut className="w-3.5 h-3.5 text-gray-400" />
          </button>
          <span className="text-xs text-gray-500 w-10 text-center">{Math.round(zoom * 100)}%</span>
          <button onClick={zoomIn} disabled={zoom >= 2} className="p-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg disabled:opacity-30 transition">
            <ZoomIn className="w-3.5 h-3.5 text-gray-400" />
          </button>
        </div>

        <button
          onClick={() => setShowAccessibleOnly(!showAccessibleOnly)}
          className={`p-1.5 rounded-lg border transition ${
            showAccessibleOnly ? 'bg-blue-500/20 border-blue-500/40 text-blue-400' : 'bg-white/5 border-white/10 text-gray-500 hover:bg-white/10'
          }`}
          title="Show accessible seats only"
        >
          <Accessibility className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* ── Stage ── */}
      <div className="flex justify-center">
        <div className="bg-gradient-to-r from-transparent via-white/8 to-transparent w-full max-w-xs py-1.5 rounded-full text-center relative">
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-accent/10 to-transparent rounded-full" />
          <span className="text-gray-400 text-xs tracking-[0.25em] uppercase relative z-10">Stage</span>
        </div>
      </div>

      {/* ── Seat Grid ── */}
      <div className="overflow-auto pb-2 rounded-lg" style={{ maxHeight: '340px' }}>
        <div
          ref={gridRef}
          className="flex flex-col gap-0.5 min-w-fit mx-auto transition-transform duration-200 origin-top"
          style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
        >
          {row_order.map((rowLabel, rowIndex) => {
            const rowSeats = rows[rowLabel];
            const isEvenRow = rowIndex % 2 === 0;
            const proximity = 1 - (rowIndex / Math.max(totalRows - 1, 1));
            // Row tint: use section color with proximity-based opacity (inline style, not Tailwind)
            const rowBgAlpha = proximity > 0.7 ? 0.08 : proximity > 0.4 ? 0.04 : 0;
            const hasAccessible = rowSeats.some(s => s.is_accessible);
            if (showAccessibleOnly && !hasAccessible) return null;

            return (
              <div
                key={rowLabel}
                className={`flex items-center gap-0.5 py-0.5 px-1 rounded`}
                style={{ backgroundColor: rowBgAlpha > 0 ? `${sectionColor}${Math.round(rowBgAlpha * 255).toString(16).padStart(2, '0')}` : (isEvenRow ? 'rgba(255,255,255,0.02)' : 'transparent') }}
              >
                <span
                  className="text-xs font-mono w-5 text-right mr-1 flex-shrink-0"
                  style={{ color: proximity > 0.7 ? sectionColor : '#4b5563' }}
                >
                  {rowLabel}
                </span>

                <div className="flex gap-px">
                  {rowSeats.map(seat => {
                    const taken = seat.status === 'taken';
                    const selected = isSelected(seat.id);
                    const accessible = seat.is_accessible;
                    const pulsing = justSelected === seat.id;
                    const hovered = hoveredSeat?.id === seat.id;
                    const dimmed = showAccessibleOnly && !accessible && !taken;
                    const seatScoreData = aiScores[seat.id];
                    const hasScore = showScores && seatScoreData;

                    let bg, border, text;

                    if (taken) {
                      bg = '#1f2937'; border = '#374151'; text = '#4b5563';
                    } else if (selected) {
                      bg = sectionColor; border = sectionColor; text = '#ffffff';
                    } else if (hasScore) {
                      const sc = seatScoreData.score;
                      const c = scoreColor(sc);
                      bg = `${c}20`; border = `${c}50`; text = c;
                    } else if (accessible) {
                      bg = 'rgba(59,130,246,0.15)'; border = 'rgba(59,130,246,0.4)'; text = '#60a5fa';
                    } else {
                      // Proximity-based coloring: front rows get the section color tint, back rows are neutral
                      const tintAlpha = 0.06 + proximity * 0.14; // 6% to 20%
                      const borderAlpha = 0.10 + proximity * 0.15; // 10% to 25%
                      bg = `${sectionColor}${Math.round(tintAlpha * 255).toString(16).padStart(2, '0')}`;
                      border = `${sectionColor}${Math.round(borderAlpha * 255).toString(16).padStart(2, '0')}`;
                      text = proximity > 0.6 ? '#d1d5db' : '#9ca3af';
                    }

                    return (
                      <button
                        key={seat.id}
                        onClick={() => toggleSeat(seat)}
                        onMouseEnter={(e) => handleSeatHover(seat, e)}
                        onMouseLeave={() => setHoveredSeat(null)}
                        disabled={taken}
                        className={`
                          relative flex items-center justify-center text-[10px] font-mono rounded-sm
                          transition-all duration-100
                          ${taken ? 'cursor-not-allowed' : 'cursor-pointer'}
                          ${selected ? 'shadow-md z-10' : ''}
                          ${pulsing ? 'seat-pulse' : ''}
                          ${hovered && !taken ? 'ring-1 ring-white/40 z-10' : ''}
                          ${dimmed ? 'opacity-30' : ''}
                          ${seat.is_aisle ? 'mr-2' : ''}
                        `}
                        style={{
                          width: `${Math.max(24, 28 * zoom)}px`,
                          height: `${Math.max(24, 28 * zoom)}px`,
                          backgroundColor: bg,
                          borderWidth: '1px', borderStyle: 'solid', borderColor: border,
                          color: text,
                          fontSize: zoom >= 1.25 ? '11px' : '10px',
                          ...(selected ? { boxShadow: `0 4px 12px ${sectionColor}40` } : {}),
                        }}
                      >
                        {hasScore && !selected ? seatScoreData.score : (
                          accessible && !taken && !selected ? (
                            <Accessibility style={{ width: '12px', height: '12px' }} />
                          ) : seat.seat_number
                        )}
                        {selected && (
                          <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-white shadow-sm" style={{ borderWidth: '1px', borderColor: sectionColor }} />
                        )}
                      </button>
                    );
                  })}
                </div>

                <span
                  className="text-xs font-mono w-5 ml-1 flex-shrink-0"
                  style={{ color: proximity > 0.7 ? sectionColor : '#4b5563' }}
                >
                  {rowLabel}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Tooltip ── */}
      {hoveredSeat && (
        <div
          className="tooltip-anim absolute pointer-events-none z-50 bg-gray-900/95 backdrop-blur border border-white/15 rounded-lg px-3 py-2 shadow-xl"
          style={{
            left: `${Math.min(Math.max(tooltipPos.x, 80), (containerRef.current?.offsetWidth || 400) - 80)}px`,
            top: `${tooltipPos.y}px`,
            transform: 'translateX(-50%) translateY(-100%)',
          }}
        >
          <div className="flex items-center gap-3">
            <div>
              <p className="text-white text-xs font-semibold">
                Row {hoveredSeat.row}, Seat {hoveredSeat.seat_number}
              </p>
              <p className="text-gray-400 text-[10px]">
                {hoveredSeat.status === 'taken' ? 'Unavailable' : sectionName}
                {hoveredSeat.is_accessible ? ' · Accessible' : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {aiScores[hoveredSeat.id] && (
                <span className="flex items-center gap-0.5 text-xs font-bold" style={{ color: scoreColor(aiScores[hoveredSeat.id].score) }}>
                  <Star className="w-3 h-3" />{aiScores[hoveredSeat.id].score}
                </span>
              )}
              {hoveredSeat.status !== 'taken' && pricePerSeat > 0 && (
                <span className="text-accent font-bold text-sm">${pricePerSeat}</span>
              )}
            </div>
          </div>
          <div className="absolute left-1/2 -translate-x-1/2 -bottom-1 w-2 h-2 rotate-45 bg-gray-900/95 border-r border-b border-white/15" />
        </div>
      )}

      {/* ── Legend ── */}
      <div className="flex items-center justify-center gap-3 text-[10px] text-gray-500 flex-wrap">
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: `${sectionColor}30`, border: `1px solid ${sectionColor}40` }} />
          Available
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: sectionColor }} />
          Selected
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded-sm bg-gray-700 border border-gray-600" />
          Taken
        </span>
        <span className="flex items-center gap-1">
          <Accessibility className="w-2.5 h-2.5 text-blue-400" />
          Accessible
        </span>
        {showScores && (
          <>
            <span className="flex items-center gap-1">
              <span className="w-8 h-3 rounded-sm" style={{ background: 'linear-gradient(to right, #ef444430, #facc1530, #22c55e30)' }} />
              Seat Score
            </span>
          </>
        )}
        {totalRows > 3 && (
          <span className="flex items-center gap-1">
            <span className="w-6 h-3 rounded-sm" style={{ background: `linear-gradient(to right, ${sectionColor}40, rgba(255,255,255,0.04))` }} />
            Closer → Far
          </span>
        )}
      </div>

      {/* ── Selection Summary ── */}
      <div className="bg-white/5 rounded-xl p-4 border border-white/10">
        {selectedSeats.length === 0 ? (
          <div className="text-center space-y-2">
            <p className="text-gray-400 text-sm">
              Tap seats, use <span className="text-accent font-medium">Best Available</span>, or let <span className="text-purple-400 font-medium">AI Pick for Me</span>
            </p>
            <p className="text-gray-600 text-xs">Up to {maxSeats} seats per order</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-1.5">
              {selectedSeats
                .sort((a, b) => (a.row || '').localeCompare(b.row || '') || a.seat_number - b.seat_number)
                .map(s => (
                  <button
                    key={s.id}
                    onClick={() => toggleSeat(s)}
                    className="group flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium text-white transition-all hover:opacity-80"
                    style={{ backgroundColor: `${sectionColor}CC` }}
                    title="Click to deselect"
                  >
                    Row {s.row}, Seat {s.seat_number}
                    {s.seat_score && <span className="text-[9px] opacity-70">({s.seat_score})</span>}
                    <X className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </button>
                ))}
            </div>

            {pricePerSeat > 0 && (
              <div className="flex items-center justify-between text-sm border-t border-white/10 pt-2">
                <span className="text-gray-400">{selectedSeats.length} × ${pricePerSeat}</span>
                <span className="text-white font-bold text-lg">${runningTotal}</span>
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={onBack}
                className="flex-shrink-0 px-4 py-2.5 rounded-lg font-medium text-gray-300 text-sm bg-white/10 hover:bg-white/20 transition-all flex items-center justify-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
              <button
                onClick={() => {
                  const sorted = [...selectedSeats].sort((a, b) => (a.row || '').localeCompare(b.row || '') || a.seat_number - b.seat_number);
                  onConfirm?.({
                    seat_ids: sorted.map(s => s.id),
                    seatLabels: sorted.map(s => `Row ${s.row}, Seat ${s.seat_number}`),
                    quantity: sorted.length,
                  });
                }}
                className="flex-1 py-2.5 rounded-lg font-semibold text-white text-sm transition-all hover:brightness-110 flex items-center justify-center gap-2"
                style={{ backgroundColor: sectionColor }}
              >
                <Eye className="w-4 h-4" />
                Confirm {selectedSeats.length} Seat{selectedSeats.length !== 1 ? 's' : ''}
                {pricePerSeat > 0 && ` — $${runningTotal}`}
              </button>
            </div>
          </div>
        )}

        {/* Bottom back button when no seats selected */}
        {selectedSeats.length === 0 && (
          <button
            onClick={onBack}
            className="w-full py-2.5 rounded-lg font-medium text-gray-300 text-sm bg-white/10 hover:bg-white/20 transition-all flex items-center justify-center gap-1.5 mt-2"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Sections
          </button>
        )}
      </div>
    </div>
  );
}

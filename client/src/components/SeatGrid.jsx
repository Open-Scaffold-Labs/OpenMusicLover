import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Accessibility, Loader2, ArrowLeft, Sparkles, ZoomIn, ZoomOut, Eye, X, Users, DollarSign, ChevronDown } from 'lucide-react';
import { get } from '../utils/api';

/**
 * SeatGrid — Premium interactive individual seat picker.
 * Inspired by Ticketmaster's interactive map but with OML's transparent pricing ethos.
 *
 * Features:
 *  - Hover tooltips with seat info + price
 *  - "Best Available" auto-selection
 *  - Zoom controls (pinch on mobile)
 *  - Row proximity gradient (closer to stage = warmer color)
 *  - Live running total
 *  - Animated selection feedback
 *  - Accessibility filter
 *  - Alternating row backgrounds
 *  - Seat count quick-select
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
  const [justSelected, setJustSelected] = useState(null); // for pulse animation
  const gridRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!eventId || !venueSectionId) return;
    setLoading(true);
    setError(null);
    setSelectedSeats([]);

    get(`/seats/available/${eventId}/${venueSectionId}`)
      .then(data => {
        // Handle API wrapper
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

  const toggleSeat = useCallback((seat) => {
    if (seat.status === 'taken') return;

    setSelectedSeats(prev => {
      const exists = prev.find(s => s.id === seat.id);
      if (exists) return prev.filter(s => s.id !== seat.id);
      if (prev.length >= maxSeats) return prev;
      return [...prev, seat];
    });

    // Pulse animation
    setJustSelected(seat.id);
    setTimeout(() => setJustSelected(null), 400);
  }, [maxSeats]);

  const isSelected = useCallback((seatId) => selectedSeats.some(s => s.id === seatId), [selectedSeats]);

  // Best Available algorithm: find the best cluster of N adjacent seats
  const findBestAvailable = useCallback((count) => {
    if (!seatData?.rows || !seatData?.row_order) return;

    const targetCount = Math.min(count, maxSeats);
    let bestCluster = null;
    let bestScore = -Infinity;

    for (const rowLabel of seatData.row_order) {
      const rowSeats = seatData.rows[rowLabel];
      const available = rowSeats.filter(s => s.status === 'available');

      if (showAccessibleOnly) {
        const accessibleAvail = available.filter(s => s.is_accessible);
        if (accessibleAvail.length < targetCount) continue;
      }

      // Sliding window for adjacent seats
      for (let i = 0; i <= available.length - targetCount; i++) {
        const cluster = available.slice(i, i + targetCount);

        // Check adjacency (consecutive seat numbers)
        let isAdjacent = true;
        for (let j = 1; j < cluster.length; j++) {
          if (cluster[j].seat_number - cluster[j - 1].seat_number > 2) {
            isAdjacent = false;
            break;
          }
        }
        if (!isAdjacent) continue;

        // Score: prefer closer to stage (lower row index), center seats, adjacency
        const rowIndex = seatData.row_order.indexOf(rowLabel);
        const rowScore = (seatData.row_order.length - rowIndex) * 10; // closer = higher
        const centerSeat = rowSeats.length / 2;
        const avgSeat = cluster.reduce((sum, s) => sum + s.seat_number, 0) / cluster.length;
        const centerScore = -Math.abs(avgSeat - centerSeat) * 2; // center = higher

        const score = rowScore + centerScore;
        if (score > bestScore) {
          bestScore = score;
          bestCluster = cluster;
        }
      }
    }

    if (bestCluster) {
      setSelectedSeats(bestCluster);
      // Scroll to the selected row
      if (gridRef.current) {
        const rowIndex = seatData.row_order.indexOf(bestCluster[0].row);
        const rowEl = gridRef.current.children[rowIndex];
        rowEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [seatData, maxSeats, showAccessibleOnly]);

  // Zoom handlers
  const zoomIn = () => setZoom(z => Math.min(z + 0.25, 2));
  const zoomOut = () => setZoom(z => Math.max(z - 0.25, 0.75));

  // Tooltip handler
  const handleSeatHover = useCallback((seat, e) => {
    if (!seat || seat.status === 'taken') {
      setHoveredSeat(seat);
      if (e) {
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) {
          setTooltipPos({
            x: e.clientX - rect.left,
            y: e.clientY - rect.top - 8,
          });
        }
      }
      return;
    }
    setHoveredSeat(seat);
    if (e) {
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        setTooltipPos({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top - 8,
        });
      }
    }
  }, []);

  // Running total
  const runningTotal = useMemo(() => {
    return (selectedSeats.length * pricePerSeat).toFixed(0);
  }, [selectedSeats, pricePerSeat]);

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
      {/* Pulse animation style */}
      <style>{`
        @keyframes seat-pop {
          0% { transform: scale(1); }
          50% { transform: scale(1.3); }
          100% { transform: scale(1); }
        }
        .seat-pulse { animation: seat-pop 0.3s ease-out; }
        @keyframes tooltip-in {
          0% { opacity: 0; transform: translateX(-50%) translateY(4px); }
          100% { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
        .tooltip-anim { animation: tooltip-in 0.15s ease-out; }
      `}</style>

      {/* ── Header bar ── */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-gray-400 hover:text-white transition text-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <div className="text-right">
          <p className="text-white font-semibold text-sm">{sectionName}</p>
          <p className="text-gray-500 text-xs">{available} of {total} available</p>
        </div>
      </div>

      {/* ── Controls bar: Best Available + Zoom + Accessibility ── */}
      <div className="flex items-center gap-2 flex-wrap">
        {/* Best Available */}
        <button
          onClick={() => findBestAvailable(desiredCount)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-accent/20 hover:bg-accent/30 border border-accent/30 text-accent rounded-lg text-xs font-medium transition-all"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Best Available
        </button>

        {/* Seat count quick-select */}
        <div className="relative">
          <select
            value={desiredCount}
            onChange={(e) => setDesiredCount(Number(e.target.value))}
            className="appearance-none bg-white/5 border border-white/15 rounded-lg px-3 py-1.5 pr-7 text-xs text-gray-300 cursor-pointer hover:bg-white/10 transition"
          >
            {[1, 2, 3, 4, 5, 6].filter(n => n <= maxSeats).map(n => (
              <option key={n} value={n}>{n} seat{n > 1 ? 's' : ''}</option>
            ))}
          </select>
          <ChevronDown className="w-3 h-3 text-gray-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        {/* Zoom controls */}
        <div className="flex items-center gap-0.5 ml-auto">
          <button
            onClick={zoomOut}
            disabled={zoom <= 0.75}
            className="p-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg disabled:opacity-30 transition"
          >
            <ZoomOut className="w-3.5 h-3.5 text-gray-400" />
          </button>
          <span className="text-xs text-gray-500 w-10 text-center">{Math.round(zoom * 100)}%</span>
          <button
            onClick={zoomIn}
            disabled={zoom >= 2}
            className="p-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg disabled:opacity-30 transition"
          >
            <ZoomIn className="w-3.5 h-3.5 text-gray-400" />
          </button>
        </div>

        {/* Accessibility filter */}
        <button
          onClick={() => setShowAccessibleOnly(!showAccessibleOnly)}
          className={`p-1.5 rounded-lg border transition ${
            showAccessibleOnly
              ? 'bg-blue-500/20 border-blue-500/40 text-blue-400'
              : 'bg-white/5 border-white/10 text-gray-500 hover:bg-white/10'
          }`}
          title="Show accessible seats only"
        >
          <Accessibility className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* ── Stage indicator ── */}
      <div className="flex justify-center">
        <div className="bg-gradient-to-r from-transparent via-white/8 to-transparent w-full max-w-xs py-1.5 rounded-full text-center relative">
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-accent/10 to-transparent rounded-full" />
          <span className="text-gray-400 text-xs tracking-[0.25em] uppercase relative z-10">Stage</span>
        </div>
      </div>

      {/* ── Seat grid with zoom ── */}
      <div className="overflow-auto pb-2 rounded-lg" style={{ maxHeight: '340px' }}>
        <div
          ref={gridRef}
          className="flex flex-col gap-0.5 min-w-fit mx-auto transition-transform duration-200 origin-top"
          style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
        >
          {row_order.map((rowLabel, rowIndex) => {
            const rowSeats = rows[rowLabel];
            const isEvenRow = rowIndex % 2 === 0;
            // Proximity gradient: rows closer to stage get warmer tint
            const proximity = 1 - (rowIndex / Math.max(totalRows - 1, 1));
            const rowTint = proximity > 0.7 ? 'bg-amber-500/[0.03]' : proximity > 0.4 ? 'bg-blue-500/[0.02]' : 'bg-transparent';

            // Filter for accessibility mode
            const hasAccessible = rowSeats.some(s => s.is_accessible);
            if (showAccessibleOnly && !hasAccessible) return null;

            return (
              <div
                key={rowLabel}
                className={`flex items-center gap-0.5 py-0.5 px-1 rounded ${isEvenRow ? 'bg-white/[0.02]' : ''} ${rowTint}`}
              >
                {/* Row label left */}
                <span className={`text-xs font-mono w-5 text-right mr-1 flex-shrink-0 ${
                  proximity > 0.7 ? 'text-amber-500/60' : 'text-gray-600'
                }`}>
                  {rowLabel}
                </span>

                {/* Seats */}
                <div className="flex gap-px">
                  {rowSeats.map(seat => {
                    const taken = seat.status === 'taken';
                    const selected = isSelected(seat.id);
                    const accessible = seat.is_accessible;
                    const pulsing = justSelected === seat.id;
                    const hovered = hoveredSeat?.id === seat.id;

                    // In accessible-only mode, dim non-accessible available seats
                    const dimmed = showAccessibleOnly && !accessible && !taken;

                    let bg, border, text;

                    if (taken) {
                      bg = '#1f2937'; border = '#374151'; text = '#4b5563';
                    } else if (selected) {
                      bg = sectionColor; border = sectionColor; text = '#ffffff';
                    } else if (accessible) {
                      bg = 'rgba(59,130,246,0.15)'; border = 'rgba(59,130,246,0.4)'; text = '#60a5fa';
                    } else {
                      // Proximity-based coloring for available seats
                      const alpha = 0.06 + proximity * 0.08;
                      bg = `rgba(255,255,255,${alpha})`; border = `rgba(255,255,255,${0.08 + proximity * 0.08})`; text = '#9ca3af';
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
                          ${selected ? 'shadow-md shadow-accent/30 z-10' : ''}
                          ${pulsing ? 'seat-pulse' : ''}
                          ${hovered && !taken ? 'ring-1 ring-white/40 z-10' : ''}
                          ${dimmed ? 'opacity-30' : ''}
                          ${seat.is_aisle ? 'mr-2' : ''}
                        `}
                        style={{
                          width: `${Math.max(24, 28 * zoom)}px`,
                          height: `${Math.max(24, 28 * zoom)}px`,
                          backgroundColor: bg,
                          borderWidth: '1px',
                          borderStyle: 'solid',
                          borderColor: border,
                          color: text,
                          fontSize: zoom >= 1.25 ? '11px' : '10px',
                        }}
                      >
                        {accessible && !taken && !selected ? (
                          <Accessibility style={{ width: '12px', height: '12px' }} />
                        ) : (
                          seat.seat_number
                        )}
                        {/* Selection checkmark dot */}
                        {selected && (
                          <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-white border border-accent shadow-sm" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Row label right */}
                <span className={`text-xs font-mono w-5 ml-1 flex-shrink-0 ${
                  proximity > 0.7 ? 'text-amber-500/60' : 'text-gray-600'
                }`}>
                  {rowLabel}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Hover Tooltip ── */}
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
                {hoveredSeat.is_accessible ? ' • Accessible' : ''}
              </p>
            </div>
            {hoveredSeat.status !== 'taken' && pricePerSeat > 0 && (
              <span className="text-accent font-bold text-sm">${pricePerSeat}</span>
            )}
          </div>
          {/* Tooltip arrow */}
          <div className="absolute left-1/2 -translate-x-1/2 -bottom-1 w-2 h-2 rotate-45 bg-gray-900/95 border-r border-b border-white/15" />
        </div>
      )}

      {/* ── Legend ── */}
      <div className="flex items-center justify-center gap-3 text-[10px] text-gray-500 flex-wrap">
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded-sm border border-white/15" style={{ backgroundColor: 'rgba(255,255,255,0.1)' }} />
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
          <span className="w-3 h-3 rounded-sm border border-blue-500/40 bg-blue-500/15 flex items-center justify-center">
            <Accessibility className="w-2 h-2 text-blue-400" />
          </span>
          Accessible
        </span>
        {totalRows > 3 && (
          <span className="flex items-center gap-1">
            <span className="w-6 h-3 rounded-sm" style={{ background: 'linear-gradient(to right, rgba(245,158,11,0.15), rgba(59,130,246,0.08), rgba(255,255,255,0.04))' }} />
            Closer → Further
          </span>
        )}
      </div>

      {/* ── Selection Summary + Running Total + Confirm ── */}
      <div className="bg-white/5 rounded-xl p-4 border border-white/10">
        {selectedSeats.length === 0 ? (
          <div className="text-center space-y-2">
            <p className="text-gray-400 text-sm">
              Tap seats to select, or use <span className="text-accent font-medium">Best Available</span>
            </p>
            <p className="text-gray-600 text-xs">Up to {maxSeats} seats per order</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {/* Selected seat chips — clickable to deselect */}
            <div className="flex flex-wrap gap-1.5">
              {selectedSeats
                .sort((a, b) => a.row.localeCompare(b.row) || a.seat_number - b.seat_number)
                .map(s => (
                  <button
                    key={s.id}
                    onClick={() => toggleSeat(s)}
                    className="group flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium text-white transition-all hover:opacity-80"
                    style={{ backgroundColor: `${sectionColor}CC` }}
                    title="Click to deselect"
                  >
                    Row {s.row}, Seat {s.seat_number}
                    <X className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </button>
                ))}
            </div>

            {/* Running total */}
            {pricePerSeat > 0 && (
              <div className="flex items-center justify-between text-sm border-t border-white/10 pt-2">
                <span className="text-gray-400">
                  {selectedSeats.length} × ${pricePerSeat}
                </span>
                <span className="text-white font-bold text-lg">${runningTotal}</span>
              </div>
            )}

            {/* Confirm button */}
            <button
              onClick={() => {
                const sorted = [...selectedSeats].sort((a, b) => a.row.localeCompare(b.row) || a.seat_number - b.seat_number);
                const seatLabels = sorted.map(s => `Row ${s.row}, Seat ${s.seat_number}`);
                onConfirm?.({
                  seat_ids: sorted.map(s => s.id),
                  seatLabels,
                  quantity: sorted.length,
                });
              }}
              className="w-full py-2.5 rounded-lg font-semibold text-white text-sm transition-all hover:brightness-110 flex items-center justify-center gap-2"
              style={{ backgroundColor: sectionColor }}
            >
              <Eye className="w-4 h-4" />
              Confirm {selectedSeats.length} Seat{selectedSeats.length !== 1 ? 's' : ''}
              {pricePerSeat > 0 && ` — $${runningTotal}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

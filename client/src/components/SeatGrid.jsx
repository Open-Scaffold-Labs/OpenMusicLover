import React, { useState, useEffect } from 'react';
import { Armchair, Accessibility, Loader2, ArrowLeft } from 'lucide-react';
import { get } from '../utils/api';

/**
 * SeatGrid — Interactive individual seat picker.
 * Fetches seat availability for an event+section and lets users click to select seats.
 *
 * Props:
 *   eventId          - the event ID
 *   venueSectionId   - the venue section ID to show seats for
 *   sectionName      - display name of the section
 *   sectionColor     - hex color for the section accent
 *   maxSeats         - max seats user can select (default 6)
 *   onConfirm        - callback({ seat_ids, seatLabels }) when user confirms selection
 *   onBack           - callback to go back to section selection
 */
export default function SeatGrid({
  eventId,
  venueSectionId,
  sectionName,
  sectionColor = '#3B82F6',
  maxSeats = 6,
  onConfirm,
  onBack,
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [seatData, setSeatData] = useState(null);
  const [selectedSeats, setSelectedSeats] = useState([]);

  useEffect(() => {
    if (!eventId || !venueSectionId) return;
    setLoading(true);
    setError(null);
    setSelectedSeats([]);

    get(`/seats/available/${eventId}/${venueSectionId}`)
      .then(data => {
        setSeatData(data);
        setLoading(false);
      })
      .catch(err => {
        console.error('Failed to load seats:', err);
        setError('Could not load seats for this section.');
        setLoading(false);
      });
  }, [eventId, venueSectionId]);

  const toggleSeat = (seat) => {
    if (seat.status === 'taken') return;

    setSelectedSeats(prev => {
      const exists = prev.find(s => s.id === seat.id);
      if (exists) return prev.filter(s => s.id !== seat.id);
      if (prev.length >= maxSeats) return prev; // at max
      return [...prev, seat];
    });
  };

  const isSelected = (seatId) => selectedSeats.some(s => s.id === seatId);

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

  // Quantity-only mode — no individual seats
  if (seatData?.mode === 'quantity') {
    return (
      <div className="text-center py-12">
        <Armchair className="w-10 h-10 text-gray-500 mx-auto mb-3" />
        <p className="text-gray-400 text-sm">This section uses general admission — no assigned seats.</p>
        <button onClick={onBack} className="mt-4 text-accent text-sm underline">Go back</button>
      </div>
    );
  }

  const { rows, row_order, available, total } = seatData;

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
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

      {/* Stage indicator */}
      <div className="flex justify-center">
        <div className="bg-white/5 border border-white/10 rounded-full px-10 py-1.5">
          <span className="text-gray-500 text-xs tracking-widest uppercase">Stage</span>
        </div>
      </div>

      {/* Seat grid */}
      <div className="overflow-x-auto pb-2">
        <div className="flex flex-col gap-1 min-w-fit mx-auto" style={{ maxWidth: '100%' }}>
          {row_order.map(rowLabel => {
            const rowSeats = rows[rowLabel];
            return (
              <div key={rowLabel} className="flex items-center gap-0.5">
                {/* Row label */}
                <span className="text-gray-500 text-xs font-mono w-6 text-right mr-1.5 flex-shrink-0">
                  {rowLabel}
                </span>

                {/* Seats */}
                <div className="flex gap-0.5">
                  {rowSeats.map(seat => {
                    const taken = seat.status === 'taken';
                    const selected = isSelected(seat.id);
                    const accessible = seat.is_accessible;

                    let bgColor, borderColor, textColor, cursor;

                    if (taken) {
                      bgColor = 'bg-gray-700/50';
                      borderColor = 'border-gray-600/30';
                      textColor = 'text-gray-600';
                      cursor = 'cursor-not-allowed';
                    } else if (selected) {
                      bgColor = '';
                      borderColor = '';
                      textColor = 'text-white';
                      cursor = 'cursor-pointer';
                    } else {
                      bgColor = 'bg-white/5';
                      borderColor = 'border-white/10';
                      textColor = 'text-gray-400';
                      cursor = 'cursor-pointer hover:bg-white/10';
                    }

                    return (
                      <button
                        key={seat.id}
                        onClick={() => toggleSeat(seat)}
                        disabled={taken}
                        title={
                          taken
                            ? `Row ${seat.row}, Seat ${seat.seat_number} — Taken`
                            : `Row ${seat.row}, Seat ${seat.seat_number}${accessible ? ' (Accessible)' : ''}`
                        }
                        className={`
                          relative w-7 h-7 rounded text-xs font-mono border flex items-center justify-center
                          transition-all duration-150 ${bgColor} ${borderColor} ${textColor} ${cursor}
                          ${seat.is_aisle ? 'mr-1.5' : ''}
                        `}
                        style={
                          selected
                            ? { backgroundColor: sectionColor, borderColor: sectionColor }
                            : undefined
                        }
                      >
                        {accessible && !taken ? (
                          <Accessibility className="w-3.5 h-3.5" />
                        ) : (
                          seat.seat_number
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Row label (right side) */}
                <span className="text-gray-500 text-xs font-mono w-6 ml-1.5 flex-shrink-0">
                  {rowLabel}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center justify-center gap-4 text-xs text-gray-500">
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded bg-white/5 border border-white/10 inline-block" />
          Available
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded inline-block" style={{ backgroundColor: sectionColor }} />
          Selected
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded bg-gray-700/50 border border-gray-600/30 inline-block" />
          Taken
        </span>
        <span className="flex items-center gap-1.5">
          <Accessibility className="w-3.5 h-3.5" />
          Accessible
        </span>
      </div>

      {/* Selection summary + confirm */}
      <div className="bg-white/5 rounded-xl p-4 border border-white/10">
        {selectedSeats.length === 0 ? (
          <p className="text-gray-500 text-sm text-center">
            Tap seats to select (max {maxSeats})
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-1.5">
              {selectedSeats
                .sort((a, b) => a.row.localeCompare(b.row) || a.seat_number - b.seat_number)
                .map(s => (
                  <span
                    key={s.id}
                    className="px-2 py-0.5 rounded-full text-xs font-medium text-white"
                    style={{ backgroundColor: `${sectionColor}CC` }}
                  >
                    Row {s.row}, Seat {s.seat_number}
                  </span>
                ))}
            </div>

            <button
              onClick={() => {
                const seatLabels = selectedSeats
                  .sort((a, b) => a.row.localeCompare(b.row) || a.seat_number - b.seat_number)
                  .map(s => `Row ${s.row}, Seat ${s.seat_number}`);
                onConfirm?.({
                  seat_ids: selectedSeats.map(s => s.id),
                  seatLabels,
                  quantity: selectedSeats.length,
                });
              }}
              className="w-full py-2.5 rounded-lg font-semibold text-white text-sm transition-all hover:brightness-110"
              style={{ backgroundColor: sectionColor }}
            >
              Select {selectedSeats.length} Seat{selectedSeats.length !== 1 ? 's' : ''}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

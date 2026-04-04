/**
 * Generate a Google Calendar "Add to Calendar" URL for an event.
 * @param {Object} event - Event details
 * @param {string} event.title - Event title (e.g. "Taylor Swift — The Eras Tour")
 * @param {string} event.artist_name - Artist name
 * @param {string} event.event_date - ISO date string
 * @param {string} event.start_time - HH:MM time string (optional)
 * @param {string} event.doors_time - HH:MM doors open time (optional)
 * @param {string} event.venue_name - Venue name
 * @param {string} event.venue_city - City
 * @param {string} event.venue_state - State
 * @param {string} event.venue_address - Street address (optional)
 * @param {string} event.section_name - Ticket section (optional)
 * @param {string} event.confirmation_code - Ticket confirmation code (optional)
 * @returns {string} Google Calendar URL
 */
export function googleCalendarUrl(event) {
  const title = event.artist_name
    ? `${event.artist_name} at ${event.venue_name || 'TBD'}`
    : event.title || 'Concert';

  // Build date string in Google Calendar format: YYYYMMDDTHHMMSS
  const dateObj = new Date(event.event_date);
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');

  let startTime = '190000'; // default 7pm
  if (event.start_time) {
    const [h, m] = event.start_time.split(':');
    startTime = `${h.padStart(2, '0')}${m.padStart(2, '0')}00`;
  }

  // End time = start + 3 hours (reasonable concert duration)
  const startHour = parseInt(startTime.slice(0, 2));
  const endHour = String(Math.min(startHour + 3, 23)).padStart(2, '0');
  const endTime = `${endHour}${startTime.slice(2)}`;

  const dateStart = `${year}${month}${day}T${startTime}`;
  const dateEnd = `${year}${month}${day}T${endTime}`;

  // Location
  const parts = [event.venue_name, event.venue_address, event.venue_city, event.venue_state].filter(Boolean);
  const location = parts.join(', ');

  // Description
  let details = [];
  if (event.doors_time) details.push(`Doors: ${event.doors_time}`);
  if (event.start_time) details.push(`Show: ${event.start_time}`);
  if (event.section_name) details.push(`Section: ${event.section_name}`);
  if (event.confirmation_code) details.push(`Confirmation: ${event.confirmation_code}`);
  details.push('');
  details.push('Tickets via Rizzona — open-music-lover.vercel.app');
  const description = details.join('\n');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${dateStart}/${dateEnd}`,
    location: location,
    details: description,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Generate an iCal (.ics) data URI for broader calendar support
 */
export function icsDownloadUrl(event) {
  const title = event.artist_name
    ? `${event.artist_name} at ${event.venue_name || 'TBD'}`
    : event.title || 'Concert';

  const dateObj = new Date(event.event_date);
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');

  let startTime = '190000';
  if (event.start_time) {
    const [h, m] = event.start_time.split(':');
    startTime = `${h.padStart(2, '0')}${m.padStart(2, '0')}00`;
  }
  const startHour = parseInt(startTime.slice(0, 2));
  const endHour = String(Math.min(startHour + 3, 23)).padStart(2, '0');
  const endTime = `${endHour}${startTime.slice(2)}`;

  const parts = [event.venue_name, event.venue_city, event.venue_state].filter(Boolean);

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Rizzona//EN',
    'BEGIN:VEVENT',
    `DTSTART:${year}${month}${day}T${startTime}`,
    `DTEND:${year}${month}${day}T${endTime}`,
    `SUMMARY:${title}`,
    `LOCATION:${parts.join(', ')}`,
    `DESCRIPTION:Tickets via Rizzona`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
}

import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

// GET /api/widgets — returns all widget data for the current user
router.get('/', async (req, res) => {
  try {
    const userId = req.user.id;
    const today = new Date();
    const monthDay = `${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    // Run all queries in parallel
    const [
      announcedWeekRes,
      announcedMonthRes,
      hotTicketsRes,
      userArtistsRes,
      onThisDayRes,
      trendingRes,
      newReleasesRes,
      friendActivityRes,
      ticketDropRes,
      storiesRes,
      albumsRes,
    ] = await Promise.all([
      // ANNOUNCED LAST 7 DAYS: listings created in last 7 days
      query(
        `SELECT artist_name, venue, city, event_date, created_at
         FROM oml_ticket_listings
         WHERE status = 'active' AND listing_type = 'available'
           AND event_date >= NOW()
           AND created_at >= CURRENT_DATE - INTERVAL '7 days'
         ORDER BY created_at DESC
         LIMIT 8`
      ),

      // ANNOUNCED LAST 30 DAYS: listings created in last 30 days
      query(
        `SELECT artist_name, venue, city, event_date, created_at
         FROM oml_ticket_listings
         WHERE status = 'active' AND listing_type = 'available'
           AND event_date >= NOW()
           AND created_at >= CURRENT_DATE - INTERVAL '30 days'
         ORDER BY created_at DESC
         LIMIT 8`
      ),

      // HOT TICKETS: cheap available listings with face value, sorted by best deal
      query(
        `SELECT tl.artist_name, tl.venue, tl.city, tl.event_date,
                tl.face_value, tl.asking_price, tl.quantity,
                u.username as seller_username,
                CASE WHEN tl.face_value > 0
                  THEN ROUND(((tl.face_value - tl.asking_price) / tl.face_value * 100)::numeric, 0)
                  ELSE 0
                END as discount_pct
         FROM oml_ticket_listings tl
         JOIN oml_users u ON u.id = tl.user_id
         WHERE tl.status = 'active' AND tl.listing_type = 'available'
           AND tl.event_date >= NOW()
           AND tl.user_id != $1
         ORDER BY tl.asking_price ASC, tl.event_date ASC
         LIMIT 10`,
        [userId]
      ),

      // User's artists — for matching hot tickets to their taste
      query(
        `SELECT LOWER(name) as name FROM oml_artists WHERE user_id = $1`,
        [userId]
      ),

      // ON THIS DAY: concerts the user attended on this calendar date in past years
      query(
        `SELECT c.concert_date, c.venue, c.city, a.name as artist_name
         FROM oml_concerts c
         JOIN oml_artists a ON a.id = c.artist_id
         WHERE c.user_id = $1
           AND EXTRACT(MONTH FROM c.concert_date) = $2
           AND EXTRACT(DAY FROM c.concert_date) = $3
           AND EXTRACT(YEAR FROM c.concert_date) < $4
         ORDER BY c.concert_date ASC
         LIMIT 5`,
        [userId, today.getMonth() + 1, today.getDate(), today.getFullYear()]
      ),

      // TRENDING: most-collected artists across all users (community buzz)
      query(
        `SELECT a.name as artist_name, COUNT(DISTINCT al.id) as album_count,
                COUNT(DISTINCT c.id) as concert_count,
                COUNT(DISTINCT s.id) as story_count
         FROM oml_artists a
         LEFT JOIN oml_albums al ON al.artist_id = a.id
         LEFT JOIN oml_concerts c ON c.artist_id = a.id
         LEFT JOIN oml_stories s ON s.artist_id = a.id
         GROUP BY a.id, a.name
         ORDER BY (COUNT(DISTINCT al.id) + COUNT(DISTINCT c.id) + COUNT(DISTINCT s.id)) DESC
         LIMIT 6`
      ),

      // NEW RELEASES: most recently added albums by the user
      query(
        `SELECT al.title, al.release_year, al.cover_url, a.name as artist_name, al.created_at
         FROM oml_albums al
         JOIN oml_artists a ON a.id = al.artist_id
         WHERE al.user_id = $1
         ORDER BY al.created_at DESC
         LIMIT 5`,
        [userId]
      ),

      // FRIEND ACTIVITY: recent stories/concerts/albums from connected users
      query(
        `SELECT u.username, s.title as item_title, 'story' as item_type, s.created_at
         FROM oml_stories s
         JOIN oml_users u ON u.id = s.user_id
         JOIN oml_connections conn ON (
           (conn.inviter_id = $1 AND conn.invitee_id = s.user_id)
           OR (conn.invitee_id = $1 AND conn.inviter_id = s.user_id)
         )
         WHERE conn.status = 'accepted' AND s.user_id != $1
         ORDER BY s.created_at DESC
         LIMIT 5`,
        [userId]
      ),

      // TICKET DROPS: wanted listings (demand signals) and soon-expiring available ones
      query(
        `SELECT artist_name, venue, city, event_date, listing_type,
                CASE WHEN event_date <= NOW() + INTERVAL '7 days' THEN true ELSE false END as urgent
         FROM oml_ticket_listings
         WHERE status = 'active'
           AND (listing_type = 'wanted' OR event_date <= NOW() + INTERVAL '14 days')
         ORDER BY event_date ASC
         LIMIT 6`
      ),

      // WRITING PROMPTS: pull from user's own artists/concerts for personalized prompts
      query(
        `SELECT a.name as artist_name, c.venue, EXTRACT(YEAR FROM c.concert_date) as year
         FROM oml_concerts c
         JOIN oml_artists a ON a.id = c.artist_id
         WHERE c.user_id = $1
         ORDER BY RANDOM()
         LIMIT 3`,
        [userId]
      ),

      // VINYL DROPS: recently added albums with vinyl/LP format
      query(
        `SELECT al.title, al.cover_url, a.name as artist_name, al.format
         FROM oml_albums al
         JOIN oml_artists a ON a.id = al.artist_id
         WHERE al.user_id = $1
           AND (al.format ILIKE '%vinyl%' OR al.format ILIKE '%lp%' OR al.format ILIKE '%record%')
         ORDER BY al.created_at DESC
         LIMIT 5`,
        [userId]
      ),
    ]);

    // Format announced — two tiers: last 7 days and last 30 days
    const formatListing = (r) => ({
      artist: r.artist_name,
      venue: r.venue,
      date: new Date(r.event_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    });
    const announcedWeek = announcedWeekRes.rows.map(formatListing);
    const announcedMonth = announcedMonthRes.rows.map(formatListing);

    // Default "announced" picks week first, then month
    const announced = announcedWeek.length > 0 ? announcedWeek : announcedMonth;

    // HOT TICKETS: match against user's artist collection for personalized recommendations
    const userArtistNames = new Set(userArtistsRes.rows.map(r => r.name));
    const allHotTickets = hotTicketsRes.rows.map(r => {
      const artistLower = r.artist_name.toLowerCase();
      const inCollection = userArtistNames.has(artistLower);
      const discount = parseInt(r.discount_pct) || 0;
      // Score: collection match is huge, then discount, then cheapness
      const askingPrice = parseFloat(r.asking_price) || 0;
      const faceValue = parseFloat(r.face_value) || 0;
      const score = (inCollection ? 1000 : 0) + discount + (100 - askingPrice);
      return {
        artist: r.artist_name,
        venue: r.venue,
        price: `$${askingPrice.toFixed(0)}`,
        faceValue: `$${faceValue.toFixed(0)}`,
        discount: discount > 0 ? `${discount}% off` : 'face value',
        inCollection,
        reason: inCollection ? 'In your collection' : (discount > 0 ? `${discount}% below face` : 'Face value deal'),
        date: new Date(r.event_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        score,
      };
    });
    // Sort by score descending — best matches first
    allHotTickets.sort((a, b) => b.score - a.score);
    const hotTickets = allHotTickets.slice(0, 5);

    // Format onThisDay
    const onThisDay = onThisDayRes.rows.map(r => ({
      year: new Date(r.concert_date).getFullYear(),
      text: `${r.artist_name} at ${r.venue}`,
    }));

    // If no "on this day" concerts, generate from stories/concerts with interesting personal data
    if (onThisDay.length === 0 && storiesRes.rows.length > 0) {
      const concert = storiesRes.rows[0];
      onThisDay.push({
        year: parseInt(concert.year) || 2010,
        text: `You saw ${concert.artist_name} at ${concert.venue}`,
      });
    }

    // Format trending
    const trending = trendingRes.rows.map(r => ({
      text: `${r.artist_name} — ${parseInt(r.album_count) + parseInt(r.concert_count) + parseInt(r.story_count)} entries across the community`,
      hot: (parseInt(r.concert_count) + parseInt(r.story_count)) > 3,
    }));

    // Format newReleases
    const newReleases = newReleasesRes.rows.map(r => ({
      artist: r.artist_name,
      title: r.title,
      note: r.release_year ? `${r.release_year}` : 'In your collection',
      coverUrl: r.cover_url || null,
    }));

    // Format friendActivity
    const friendActivity = friendActivityRes.rows.map(r => ({
      user: r.username.charAt(0).toUpperCase() + r.username.slice(1),
      text: `wrote "${r.item_title}"`,
    }));

    // If no friend activity, show connection count
    if (friendActivity.length === 0) {
      friendActivity.push({ user: 'Community', text: 'Connect with others to see activity here' });
    }

    // Format ticketDrop
    const ticketDrop = ticketDropRes.rows.map(r => ({
      text: r.listing_type === 'wanted'
        ? `Wanted: ${r.artist_name} @ ${r.venue}`
        : `${r.artist_name} @ ${r.venue} — ${new Date(r.event_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
      urgent: r.urgent,
    }));

    // Format writingPrompt — personalized from their own concert history
    const prompts = [
      (s) => `What was it like seeing ${s.artist_name} at ${s.venue}?`,
      (s) => `Write about the ${s.year} ${s.artist_name} show.`,
      (s) => `Describe the energy at ${s.venue} when ${s.artist_name} played.`,
    ];
    const writingPrompt = storiesRes.rows.map((r, i) => ({
      text: prompts[i % prompts.length](r),
    }));

    // Format vinylDrop
    let vinylDrop = albumsRes.rows.map(r => ({
      text: `${r.artist_name} — ${r.title} (${r.format || 'vinyl'})`,
      coverUrl: r.cover_url || null,
    }));
    // Fallback: show recent albums if no vinyl-specific ones
    if (vinylDrop.length === 0) {
      vinylDrop = newReleasesRes.rows.slice(0, 3).map(r => ({
        text: `${r.artist_name} — ${r.title}`,
        coverUrl: r.cover_url || null,
      }));
    }

    res.json({
      announced,
      announcedWeek,
      announcedMonth,
      hotTickets,
      onThisDay,
      trending,
      newReleases,
      friendActivity,
      ticketDrop,
      writingPrompt,
      vinylDrop,
    });
  } catch (err) {
    console.error('Error fetching widget data:', err);
    res.status(500).json({ error: 'Failed to load widget data' });
  }
});

export default router;

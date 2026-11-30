import { todayIsoDate } from './instrumentService.js';

export function getAnalyticsSummary(db, user) {
  const today = todayIsoDate();

  const instrumentCounts = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'operational' THEN 1 ELSE 0 END) AS operational,
         SUM(CASE WHEN status = 'maintenance' THEN 1 ELSE 0 END) AS maintenance,
         SUM(CASE WHEN status = 'offline' THEN 1 ELSE 0 END) AS offline
       FROM instruments`
    )
    .get();

  const faultCounts = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS openCount,
         SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS inProgressCount,
         SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolvedCount
       FROM fault_reports`
    )
    .get();

  const upcomingCount = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM bookings
       WHERE booking_date >= ? AND status IN ('confirmed', 'checked_in')`
    )
    .get(today).count;

  const myUpcomingCount = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM bookings
       WHERE user_id = ? AND booking_date >= ? AND status IN ('confirmed', 'checked_in')`
    )
    .get(user.id, today).count;

  const byCategory = db
    .prepare(
      `SELECT i.category, COUNT(b.id) AS bookingCount
       FROM instruments i
       LEFT JOIN bookings b ON b.instrument_id = i.id AND b.status != 'cancelled'
       GROUP BY i.category
       ORDER BY bookingCount DESC, i.category ASC`
    )
    .all();

  const dailyTrend = db
    .prepare(
      `SELECT booking_date AS date, COUNT(*) AS bookings
       FROM bookings
       WHERE status != 'cancelled'
       GROUP BY booking_date
       ORDER BY booking_date ASC
       LIMIT 10`
    )
    .all();

  const topInstruments = db
    .prepare(
      `SELECT i.code, i.name, COUNT(b.id) AS bookings
       FROM instruments i
       LEFT JOIN bookings b ON b.instrument_id = i.id AND b.status != 'cancelled'
       GROUP BY i.id
       ORDER BY bookings DESC, i.code ASC
       LIMIT 5`
    )
    .all();

  return {
    today,
    instruments: instrumentCounts,
    faults: faultCounts,
    upcomingBookings: upcomingCount,
    myUpcomingBookings: myUpcomingCount,
    byCategory,
    dailyTrend,
    topInstruments,
  };
}

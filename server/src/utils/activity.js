import { query } from '../db.js';

/**
 * Log activity to oml_activity table for audit trail
 * @param {string} userId - User ID (req.user.id)
 * @param {string} entityType - Type of entity (artists, albums, stories, etc.)
 * @param {string|number} entityId - ID of the entity
 * @param {string} action - Action performed (create, update, delete)
 * @param {object} details - Optional additional details to log
 */
export async function logActivity(userId, entityType, entityId, action, details = null) {
  try {
    await query(
      `INSERT INTO oml_activity (user_id, entity_type, entity_id, action, details, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      [userId, entityType, entityId, action, details ? JSON.stringify(details) : null]
    );
  } catch (error) {
    // Log error but don't throw - activity logging shouldn't break main operations
    console.error('Activity logging error:', error);
  }
}

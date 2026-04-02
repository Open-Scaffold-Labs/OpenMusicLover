import bcrypt from 'bcryptjs';
import { query } from '../db.js';

const defaultUsers = [
  {
    username: 'admin',
    password: 'admin123',
    name: 'Admin User',
    role: 'admin',
  },
  {
    username: 'joe',
    password: 'music2024',
    name: 'Joe',
    role: 'user',
  },
  {
    username: 'demo',
    password: 'demo123',
    name: 'Demo User',
    role: 'user',
  },
];

export async function seedUsers() {
  try {
    for (const user of defaultUsers) {
      // Check if user already exists
      const existing = await query(
        'SELECT id FROM oml_users WHERE username = $1',
        [user.username]
      );

      if (existing.rows.length === 0) {
        const hashedPassword = await bcrypt.hash(user.password, 10);
        await query(
          'INSERT INTO oml_users (username, password, name, role) VALUES ($1, $2, $3, $4)',
          [user.username, hashedPassword, user.name, user.role]
        );
        console.log(`Seeded user: ${user.username}`);
      }
    }
  } catch (err) {
    console.error('Error seeding users:', err);
    throw err;
  }
}

import bcrypt from 'bcrypt';

// bcrypt cost 12 (T009).
const COST = 12;

export function hash(password: string): Promise<string> {
  return bcrypt.hash(password, COST);
}

export function verify(password: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

/** Same values as the `user_role` enum in the database (ADR 0006). */
export const Role = {
  ADMIN: 'ADMIN',
  COORDINATOR: 'COORDINATOR',
  DRIVER: 'DRIVER',
} as const;

export type Role = (typeof Role)[keyof typeof Role];

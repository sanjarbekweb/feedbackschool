/** The five built-in staff roles (id → Uzbek name). Synced to `staff_roles` on every start. */
export const STAFF_ROLES = {
  principal: 'Direktor',
  psychologist: 'Psixolog',
  counselor: 'Maktab maslahatchi',
  mmibdo: "MMIBDO'",
  otibdo: "O'TIBDO'",
} as const;

export type StaffRoleId = keyof typeof STAFF_ROLES;
export const VALID_ROLE_IDS = Object.keys(STAFF_ROLES) as StaffRoleId[];

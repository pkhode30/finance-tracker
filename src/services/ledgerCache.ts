import { Member, MEMBERS } from '../core/models';
import { SheetSnapshot } from '../core/sheetCodec';

const KEY_PREFIX = 'sp_home_snapshot_v1_';

/**
 * Stores account-specific offline snapshots in localStorage.
 * Tokens are NEVER stored here. Cleared on sign-out.
 */
export const LedgerCache = {
  read(member: Member): SheetSnapshot | null {
    try {
      const raw = window.localStorage.getItem(`${KEY_PREFIX}${member}`);
      if (!raw) return null;
      return JSON.parse(raw) as SheetSnapshot;
    } catch {
      return null;
    }
  },

  write(snapshot: SheetSnapshot, member: Member): void {
    window.localStorage.setItem(`${KEY_PREFIX}${member}`, JSON.stringify(snapshot));
  },

  clear(): void {
    try {
      for (const member of MEMBERS) {
        window.localStorage.removeItem(`${KEY_PREFIX}${member}`);
      }
    } catch {
      // Ignore storage failures during sign-out cleanup.
    }
  },
};

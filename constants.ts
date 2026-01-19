
import { ShiftType, ShiftConfig } from './types';

export const DEFAULT_SHIFT_CONFIG: ShiftConfig = {
  [ShiftType.M]: { start: '05:05', end: '13:15' },
  [ShiftType.M1]: { start: '07:00', end: '15:15' },
  [ShiftType.A]: { start: '13:16', end: '21:30' },
  [ShiftType.A1]: { start: '15:16', end: '23:30' },
  [ShiftType.N]: { start: '21:11', end: '05:04' }
};

export const ZC_CAPACITY_LIMITS: Record<ShiftType, number> = {
  [ShiftType.M]: 12,
  [ShiftType.M1]: 12,
  [ShiftType.A]: 12,
  [ShiftType.A1]: 12,
  [ShiftType.N]: 10
};

export const ZONE_CONTROLLER_COUNT: Record<ShiftType, number> = {
  [ShiftType.M]: 4,
  [ShiftType.M1]: 1,
  [ShiftType.A]: 4,
  [ShiftType.A1]: 1,
  [ShiftType.N]: 1
};

// Windows where Zone Controllers are restricted from taking tasks
export const ZC_RESTRICTED_WINDOWS = [
  { start: '07:00', end: '07:59' },
  { start: '11:30', end: '12:30' },
  { start: '14:30', end: '15:30' },
  { start: '19:30', end: '21:00' },
  { start: '21:00', end: '22:00' }
];


import { Staff, Task, ShiftType, ShiftConfig, AllocationResult, TimeWindow } from '../types';

/**
 * Robustly converts HH:mm or HH.mm to minutes from midnight.
 */
function timeToMinutes(time: string): number {
  if (!time) return 0;
  const cleanTime = time.trim().replace('.', ':'); 
  const [h, m] = cleanTime.split(':').map(Number);
  return (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);
}

/**
 * Checks if a specific time string falls within any restricted windows.
 */
function isTimeRestrictedForZC(timeStr: string, restrictedWindows: TimeWindow[]): boolean {
  const t = timeToMinutes(timeStr);
  return restrictedWindows.some(window => {
    const start = timeToMinutes(window.start);
    const end = timeToMinutes(window.end);
    return t >= start && t <= end;
  });
}

/**
 * Logic-mapped Time Bands derived from the analyzed CSV pattern.
 */
export function getTimeBand(timeStr: string): string {
  const t = timeToMinutes(timeStr);
  
  if (t >= timeToMinutes('05:05') && t <= timeToMinutes('06:59')) return "M";
  if (t >= timeToMinutes('07:00') && t <= timeToMinutes('13:15')) return "M+M1";
  if (t >= timeToMinutes('13:16') && t <= timeToMinutes('15:15')) return "A+M1";
  if (t >= timeToMinutes('15:16') && t <= timeToMinutes('21:10')) return "A+A1";
  if (t >= timeToMinutes('21:11') && t <= timeToMinutes('23:10')) return "A1+N";
  
  return "N";
}

/**
 * Creates a stable interleaved sequence of staff from multiple shifts.
 * Result: [Staff1_ShiftA, Staff1_ShiftB, Staff2_ShiftA, Staff2_ShiftB, ...]
 */
function getInterleavedSequence(staffList: Staff[], activeShifts: ShiftType[]): Staff[] {
  const grouped: Record<string, Staff[]> = {};
  activeShifts.forEach(s => {
    grouped[s] = staffList.filter(st => st.shift === s);
  });

  const interleaved: Staff[] = [];
  const maxLen = Math.max(...activeShifts.map(s => grouped[s].length), 0);

  for (let i = 0; i < maxLen; i++) {
    activeShifts.forEach(s => {
      if (grouped[s][i]) {
        interleaved.push(grouped[s][i]);
      }
    });
  }
  return interleaved;
}

export function allocateTasks(
  staffList: Staff[],
  tasks: Task[],
  config: ShiftConfig,
  zcRestrictedWindows: TimeWindow[],
  zcCapacity: Record<ShiftType, number>
): AllocationResult {
  const assignments: Record<string, Task[]> = {};
  staffList.forEach(s => assignments[s.id] = []);
  
  const unassignedTasks: Task[] = [];

  // Track the last assigned index globally per unique shift-band combination to ensure strict rotation
  const lastIndexByBand: Record<string, number> = {};

  // Sort tasks chronologically to ensure the rotation follows the timeline
  const sortedTasks = [...tasks].sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));

  sortedTasks.forEach(task => {
    const band = getTimeBand(task.time);
    
    // Determine pool composition for this band
    const activeShifts: ShiftType[] = [];
    if (band === "M") activeShifts.push(ShiftType.M);
    if (band === "M+M1") activeShifts.push(ShiftType.M, ShiftType.M1);
    if (band === "A+M1") activeShifts.push(ShiftType.A, ShiftType.M1);
    if (band === "A+A1") activeShifts.push(ShiftType.A, ShiftType.A1);
    if (band === "A1+N") activeShifts.push(ShiftType.A1, ShiftType.N);
    if (band === "N") activeShifts.push(ShiftType.N);

    // Build the rotation manifest for these shifts
    const masterSequence = getInterleavedSequence(staffList, activeShifts);
    
    if (masterSequence.length === 0) {
      unassignedTasks.push(task);
      return;
    }

    // Start looking from the next person after the last assignment in this band
    let searchIdx = (lastIndexByBand[band] !== undefined) ? (lastIndexByBand[band] + 1) % masterSequence.length : 0;
    let chosenStaff: Staff | null = null;
    let attempts = 0;

    // Search for the next valid staff in the rotation
    while (attempts < masterSequence.length) {
      const candidate = masterSequence[searchIdx];
      const isZC = candidate.isZoneController;
      
      let isAvailable = true;

      // Rule: ZC Capacity Check
      if (isZC && assignments[candidate.id].length >= zcCapacity[candidate.shift]) {
        isAvailable = false;
      }

      // Rule: ZC Restricted Time Check
      if (isZC && isTimeRestrictedForZC(task.time, zcRestrictedWindows)) {
        isAvailable = false;
      }

      if (isAvailable) {
        chosenStaff = candidate;
        lastIndexByBand[band] = searchIdx;
        break;
      }

      // Move to next in rotation if candidate is restricted
      searchIdx = (searchIdx + 1) % masterSequence.length;
      attempts++;
    }

    if (chosenStaff) {
      assignments[chosenStaff.id].push({ ...task, assignedTo: chosenStaff.id });
    } else {
      unassignedTasks.push(task);
    }
  });

  return { assignments, unassignedTasks };
}

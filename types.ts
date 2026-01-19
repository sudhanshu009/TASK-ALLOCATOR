
export enum ShiftType {
  M = 'M',
  M1 = 'M1',
  A = 'A',
  A1 = 'A1',
  N = 'N'
}

export interface TimeWindow {
  id: string;
  start: string;
  end: string;
}

export interface ShiftTime {
  start: string; // HH:mm
  end: string;   // HH:mm
}

export interface Staff {
  id: string;
  name: string;
  shift: ShiftType;
  isZoneController: boolean;
  assignedTasksCount: number;
}

export interface Task {
  id: string;
  taskId: string;   // Flight/Task Number (Column C)
  city?: string;    // Column A
  pair?: string;    // Column B
  date?: string;    // Column D
  time: string;     // HH:mm (Column E)
  equipment?: string; // Column F
  pax?: string;     // Column G
  targetShift?: ShiftType;
  assignedTo?: string; 
  assignedStaffName?: string;
  assignedStaffShift?: string;
}

export interface AllocationResult {
  assignments: Record<string, Task[]>;
  unassignedTasks: Task[];
}

export interface ShiftConfig {
  [ShiftType.M]: ShiftTime;
  [ShiftType.M1]: ShiftTime;
  [ShiftType.A]: ShiftTime;
  [ShiftType.A1]: ShiftTime;
  [ShiftType.N]: ShiftTime;
}

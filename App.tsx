
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  Users, 
  ClipboardList, 
  Settings2, 
  Play, 
  BarChart3, 
  Clock, 
  CheckCircle2, 
  Database, 
  Layers, 
  ArrowLeft, 
  Search, 
  LayoutDashboard, 
  TrendingUp, 
  ShieldCheck, 
  User, 
  Activity, 
  X, 
  ChevronRight, 
  ListOrdered, 
  Download, 
  Save, 
  Plane, 
  MapPin, 
  Users2, 
  ShieldOff, 
  Plus, 
  Trash2, 
  GripVertical,
  RotateCcw,
  MessageSquare,
  Send,
  Bot,
  Loader2,
  Lock,
  UserPlus,
  LogIn,
  Sun,
  Moon,
  LogOut
} from 'lucide-react';
import { Staff, Task, ShiftType, ShiftConfig, AllocationResult, TimeWindow } from './types';
import { DEFAULT_SHIFT_CONFIG, ZONE_CONTROLLER_COUNT, ZC_CAPACITY_LIMITS, ZC_RESTRICTED_WINDOWS } from './constants';
import { allocateTasks, getTimeBand } from './services/allocator';
import { chatWithGemini } from './services/gemini';
import FileUpload from './components/FileUpload';

// Secure Access Configuration
const AUTH_SECRET = {
  id: "90593",
  pass: "CLC1" 
};

/**
 * Robustly splits a CSV line, handling quoted values correctly.
 * Removes surrounding quotes and hidden BOM/control characters.
 */
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuote = false;
  // Basic cleaning of non-printable characters often found in Excel exports
  const cleanLine = line.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/g, "");
  
  for (let i = 0; i < cleanLine.length; i++) {
    const char = cleanLine[i];
    if (char === '"') inQuote = !inQuote;
    else if (char === ',' && !inQuote) {
      result.push(cur.trim().replace(/^"|"$/g, '').trim());
      cur = '';
    } else cur += char;
  }
  result.push(cur.trim().replace(/^"|"$/g, '').trim());
  return result;
}

const App: React.FC = () => {
  // Theme State
  const [isDark, setIsDark] = useState(() => localStorage.getItem('theme') === 'dark');

  // Auth State
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loginId, setLoginId] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');

  // App Core State
  const [view, setView] = useState<'setup' | 'dashboard'>('setup');
  const [staff, setStaff] = useState<Staff[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  
  const [shiftTimes, setShiftTimes] = useState<ShiftConfig>(DEFAULT_SHIFT_CONFIG);
  const [zcCounts, setZcCounts] = useState<Record<ShiftType, number>>(ZONE_CONTROLLER_COUNT);
  const [capacityLimits, setCapacityLimits] = useState<Record<ShiftType, number>>(ZC_CAPACITY_LIMITS);
  const [restrictedWindows, setRestrictedWindows] = useState<TimeWindow[]>(
    ZC_RESTRICTED_WINDOWS.map((w, i) => ({ id: `w-${i}`, ...w }))
  );
  
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [allocation, setAllocation] = useState<AllocationResult | null>(null);
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [draggedStaffId, setDraggedStaffId] = useState<string | null>(null);
  const [newStaffNames, setNewStaffNames] = useState<Record<string, string>>({});

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'model'; content: string }[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isBotLoading, setIsBotLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Theme effect
  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDark]);

  useEffect(() => {
    if (chatEndRef.current) chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (loginId === AUTH_SECRET.id && loginPass === AUTH_SECRET.pass) {
      setIsLoggedIn(true);
      setLoginError('');
    } else {
      setLoginError('Authentication failed. Check your Access ID and Passkey.');
    }
  };

  const handleLogout = () => {
    if (window.confirm("Are you sure you want to log out?")) {
      setIsLoggedIn(false);
      setLoginId('');
      setLoginPass('');
    }
  };

  const handleSendMessage = async () => {
    if (!chatInput.trim() || isBotLoading) return;
    const userMsg = chatInput;
    setChatInput('');
    setChatMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    setIsBotLoading(true);
    const history = chatMessages.map(m => ({ role: m.role, parts: [{ text: m.content }] }));
    history.push({ role: 'user', parts: [{ text: userMsg }] });
    const response = await chatWithGemini(history, { 
      staffCount: staff.length, 
      taskCount: tasks.length, 
      unassignedCount: allocation?.unassignedTasks.length || 0, 
      shifts: Object.values(ShiftType) 
    });
    setChatMessages(prev => [...prev, { role: 'model', content: response }]);
    setIsBotLoading(false);
  };

  const handleStaffUpload = (csv: string) => {
    try {
      const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 1);
      if (lines.length === 0) return;
      
      const newStaff: Staff[] = [];
      const validShifts = [ShiftType.M, ShiftType.M1, ShiftType.A, ShiftType.A1, ShiftType.N];
      const shiftCounters: Record<string, number> = { M: 0, M1: 0, A: 0, A1: 0, N: 0 };

      const firstLineParts = parseCSVLine(lines[0]);
      const hasShiftHeader = firstLineParts.some(p => validShifts.includes(p as ShiftType));
      const startIdx = hasShiftHeader ? 1 : 0;

      for (let i = startIdx; i < lines.length; i++) {
        const parts = parseCSVLine(lines[i]);
        validShifts.forEach((shift, idx) => {
          const name = parts[idx];
          if (name && name.length >= 2 && !validShifts.includes(name as ShiftType)) {
            shiftCounters[shift]++;
            newStaff.push({
              id: `staff-${shift}-${shiftCounters[shift]}-${Date.now()}-${idx}`,
              name,
              shift,
              isZoneController: shiftCounters[shift] <= (zcCounts[shift] || 0),
              assignedTasksCount: 0
            });
          }
        });
      }

      if (newStaff.length === 0) {
        alert("No valid staff names found. Check your file columns (M, M1, A, A1, N).");
      } else {
        setStaff(newStaff);
        setAllocation(null);
      }
    } catch (err: any) { alert(`Staff Upload Failed: ${err.message}`); }
  };

  const handleTasksUpload = (csv: string) => {
    try {
      const rawLines = csv.replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.trim());
      const lines = rawLines.filter(l => l.length > 2); 

      if (lines.length <= 1) {
        alert("Operation log is empty or missing data.");
        return;
      }

      const newTasks: Task[] = lines.map((line, idx): Task | null => {
        if (idx === 0) return null; 
        const parts = parseCSVLine(line);
        const flightNo = parts[2];
        const timeVal = parts[4];

        if (!flightNo || flightNo.length === 0) return null; 

        return { 
          id: `task-${idx}-${Date.now()}`,
          taskId: flightNo, 
          city: parts[0] || 'Unknown', 
          pair: parts[1] || '---',     
          date: parts[3] || 'N/A',     
          time: timeVal || '00:00',    
          equipment: parts[5] || '---', 
          pax: parts[6] || '0'         
        };
      }).filter((t): t is Task => t !== null);

      if (newTasks.length === 0) {
        alert("No tasks processed. Ensure Flight ID is in Column C and Time is in Column E.");
      } else {
        setTasks(newTasks);
        setAllocation(null);
        setView('setup');
      }
    } catch (err: any) { alert(`Task Upload Failed: ${err.message}`); }
  };

  const addStaffManually = (shift: ShiftType) => {
    const name = newStaffNames[shift];
    if (!name?.trim()) return;
    setStaff(prev => [...prev, { id: `man-${Date.now()}`, name: name.trim(), shift, isZoneController: false, assignedTasksCount: 0 }]);
    setNewStaffNames(prev => ({ ...prev, [shift]: '' }));
  };

  const removeStaffManually = (id: string) => setStaff(prev => prev.filter(s => s.id !== id));
  const toggleZC = (id: string) => setStaff(prev => prev.map(s => s.id === id ? { ...s, isZoneController: !s.isZoneController } : s));

  const onDragStart = (e: React.DragEvent, id: string) => {
    setDraggedStaffId(id);
    e.dataTransfer.effectAllowed = "move";
  };
  const onDragOver = (e: React.DragEvent) => e.preventDefault();
  const onDrop = (e: React.DragEvent, shift: ShiftType) => {
    e.preventDefault();
    if (draggedStaffId) {
      setStaff(prev => prev.map(s => s.id === draggedStaffId ? { ...s, shift } : s));
      setDraggedStaffId(null);
    }
  };

  const handleRunAllocation = () => {
    if (staff.length === 0 || tasks.length === 0) return;
    const result = allocateTasks(staff, tasks, shiftTimes, restrictedWindows, capacityLimits);
    setAllocation(result);
    setView('dashboard');
  };

  const handleDownloadResults = () => {
    if (!allocation) return;
    let csvContent = "City,Pair,FlightNumber,Date,Time,EquipmentType,RevPax,ASSIGNED_STAFF,SHIFT\n";
    const allAssignments = Object.entries(allocation.assignments).flatMap(([staffId, taskList]) => {
      const s = staff.find(st => st.id === staffId);
      return (taskList as Task[]).map(t => ({ ...t, assignedStaffName: s?.name, assignedStaffShift: s?.shift }));
    });
    const unassigned = allocation.unassignedTasks.map(t => ({ ...t, assignedStaffName: "UNASSIGNED", assignedStaffShift: "NONE" }));
    [...allAssignments, ...unassigned].forEach(t => {
      const row = [t.city||'', t.pair||'', t.taskId||'', t.date||'', t.time||'', t.equipment||'', t.pax||'', t.assignedStaffName||'', t.assignedStaffShift||''].map(f => `"${f}"`).join(',');
      csvContent += row + "\n";
    });
    const url = URL.createObjectURL(new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `Rotation_Results.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const isReady = staff.length > 0 && tasks.length > 0;

  const analytics = useMemo(() => {
    if (!allocation) return null;
    const staffPerShift = Object.values(ShiftType).reduce((acc, s) => ({ ...acc, [s]: staff.filter(st => st.shift === s).length }), {} as Record<ShiftType, number>);
    const tasksPerShift = Object.values(ShiftType).reduce((acc, s) => ({ ...acc, [s]: staff.filter(st => st.shift === s).reduce((sum, st) => sum + (allocation.assignments[st.id]?.length || 0), 0) }), {} as Record<ShiftType, number>);
    const hourlyData = Array(24).fill(0);
    tasks.forEach(t => { const h = parseInt(t.time.split(':')[0]); if (!isNaN(h)) hourlyData[h]++; });
    return { staffPerShift, tasksPerShift, hourlyData, totalTasks: tasks.length, totalStaff: staff.length };
  }, [allocation, staff, tasks]);

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6 transition-colors duration-300">
        <div className="w-full max-w-md bg-white dark:bg-slate-800 rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in duration-300">
          <div className="bg-indigo-600 p-10 text-center">
            <BarChart3 className="w-12 h-12 text-white mx-auto mb-4" />
            <h1 className="text-white text-3xl font-black uppercase tracking-tight">ShiftAssign <span className="opacity-60">PRO</span></h1>
            <p className="text-indigo-100 text-[10px] font-bold uppercase tracking-widest mt-2">Authorized Access Only</p>
          </div>
          <form onSubmit={handleLogin} className="p-10 space-y-6">
            {loginError && <div className="bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 p-4 rounded-xl text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-2"><ShieldOff className="w-4 h-4" /> {loginError}</div>}
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Access ID</label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 dark:text-slate-600" />
                <input type="text" value={loginId} onChange={(e) => setLoginId(e.target.value)} className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-12 py-4 text-sm font-bold focus:ring-2 focus:ring-indigo-500 dark:text-white outline-none" placeholder="90593" required />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Passkey</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 dark:text-slate-600" />
                <input type="password" value={loginPass} onChange={(e) => setLoginPass(e.target.value)} className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-12 py-4 text-sm font-bold focus:ring-2 focus:ring-indigo-500 dark:text-white outline-none" placeholder="••••••••" required />
              </div>
            </div>
            <button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase tracking-widest py-5 rounded-2xl shadow-xl transition-all">Sign In</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col font-sans transition-colors duration-300">
      <nav className="sticky top-0 z-[100] bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 flex justify-between items-center shadow-sm">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-600 p-2 rounded-xl shadow-lg"><BarChart3 className="text-white w-6 h-6" /></div>
          <h1 className="text-xl font-bold tracking-tight text-slate-800 dark:text-white">ShiftAssign <span className="text-indigo-600 font-black">PRO</span></h1>
        </div>
        <div className="flex items-center gap-3">
          {/* Theme Toggle */}
          <button 
            onClick={() => setIsDark(!isDark)} 
            className="p-2.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
            title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
          >
            {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>

          <button onClick={() => setIsConfigOpen(true)} className="hidden sm:flex items-center gap-2 px-4 py-2 text-sm font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-all">
            <Settings2 className="w-4 h-4" /> ENGINE CONFIG
          </button>
          
          <button disabled={!isReady} onClick={handleRunAllocation} className="flex items-center gap-2 px-6 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-black rounded-lg shadow-xl uppercase transition-all">
            <Play className="w-4 h-4" /> Run Allocation
          </button>

          <button 
            onClick={handleLogout} 
            className="flex items-center gap-2 px-4 py-2 text-sm font-bold text-rose-600 bg-rose-50 dark:bg-rose-900/20 hover:bg-rose-100 dark:hover:bg-rose-900/40 rounded-lg transition-all"
          >
            <LogOut className="w-4 h-4" /> <span className="hidden md:inline">LOGOUT</span>
          </button>
        </div>
      </nav>

      {isConfigOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 bg-slate-900/60 dark:bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white dark:bg-slate-900 w-full max-w-4xl p-8 rounded-[2.5rem] shadow-2xl space-y-8 max-h-[90vh] overflow-y-auto border dark:border-slate-800">
            <div className="flex items-center justify-between border-b dark:border-slate-800 pb-6">
              <div>
                <h3 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight uppercase">System Logic Controller</h3>
                <p className="text-sm font-medium text-slate-500 italic">Adjust shift windows and ZC constraints.</p>
              </div>
              <button onClick={() => setIsConfigOpen(false)} className="p-3 bg-emerald-50 dark:bg-emerald-900/30 rounded-2xl hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 transition-colors"><Save className="w-6 h-6" /></button>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              {Object.values(ShiftType).map(s => (
                <div key={s} className="space-y-4 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700">
                  <span className="font-black text-indigo-600 uppercase text-xs">{s} Shift</span>
                  <div className="space-y-3">
                    <div className="flex flex-col gap-1">
                      <span className="text-[9px] font-black uppercase text-slate-400 dark:text-slate-500">Shift Window</span>
                      <input type="text" value={shiftTimes[s].start} onChange={(e) => setShiftTimes({...shiftTimes, [s]: {...shiftTimes[s], start: e.target.value}})} className="p-2 text-[10px] font-mono border dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white" />
                      <input type="text" value={shiftTimes[s].end} onChange={(e) => setShiftTimes({...shiftTimes, [s]: {...shiftTimes[s], end: e.target.value}})} className="p-2 text-[10px] font-mono border dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 dark:text-white" />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-indigo-50/50 dark:bg-indigo-900/10 p-6 rounded-3xl border border-indigo-100 dark:border-indigo-900/30">
              <div className="flex justify-between items-center mb-6">
                <h4 className="font-black text-slate-800 dark:text-white text-xs uppercase flex items-center gap-2"><ShieldOff className="w-4 h-4 text-indigo-600" /> ZC Restricted Zones</h4>
                <button onClick={() => setRestrictedWindows([...restrictedWindows, { id: `w-${Date.now()}`, start: '00:00', end: '00:00' }])} className="p-2 bg-indigo-600 text-white rounded-lg shadow-lg hover:bg-indigo-700 transition-all"><Plus className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {restrictedWindows.map((win) => (
                  <div key={win.id} className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-indigo-200 dark:border-slate-700 flex items-center justify-between group">
                    <div className="flex flex-col">
                      <input type="text" value={win.start} onChange={(e) => setRestrictedWindows(restrictedWindows.map(w => w.id === win.id ? {...w, start: e.target.value} : w))} className="w-16 text-[10px] font-mono border-b dark:border-slate-700 bg-transparent dark:text-white outline-none focus:border-indigo-500" />
                      <input type="text" value={win.end} onChange={(e) => setRestrictedWindows(restrictedWindows.map(w => w.id === win.id ? {...w, end: e.target.value} : w))} className="w-16 text-[10px] font-mono bg-transparent dark:text-white outline-none focus:border-indigo-500" />
                    </div>
                    <button onClick={() => setRestrictedWindows(restrictedWindows.filter(w => w.id !== win.id))} className="text-slate-300 dark:text-slate-600 hover:text-rose-500 p-1 transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {view === 'dashboard' && allocation && analytics ? (
        <main className="flex-1 p-6 md:p-8 max-w-7xl mx-auto w-full space-y-8 animate-in fade-in duration-500">
          <div className="flex items-center gap-4 mb-2">
            <button onClick={() => setView('setup')} className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800"><ArrowLeft className="w-5 h-5 text-slate-600 dark:text-slate-400" /></button>
            <h1 className="text-xl font-black text-slate-800 dark:text-white uppercase tracking-tighter">Allocation Insights</h1>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {[
              { label: 'Tasks', value: analytics.totalTasks, icon: <ClipboardList />, color: 'text-indigo-600' },
              { label: 'Staff Count', value: analytics.totalStaff, icon: <Users />, color: 'text-violet-600' },
              { label: 'Engine', value: 'INTERLEAVED', icon: <RotateCcw />, color: 'text-emerald-600' },
              { label: 'Unassigned', value: allocation.unassignedTasks.length, icon: <Database />, color: 'text-rose-600' },
            ].map((kpi, idx) => (
              <div key={idx} className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-5 hover:border-indigo-200 dark:hover:border-indigo-900 transition-colors">
                <div className={`p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 ${kpi.color}`}>{kpi.icon}</div>
                <div>
                  <p className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider">{kpi.label}</p>
                  <p className="text-2xl font-black text-slate-800 dark:text-white">{kpi.value}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-8 rounded-[2rem] border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex justify-between items-center mb-10">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">Sequential Pool Load</h3>
                <button onClick={handleDownloadResults} className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-black uppercase transition-all hover:bg-emerald-700 shadow-lg shadow-emerald-100 dark:shadow-none">
                  <Download className="w-4 h-4" /> Export Result
                </button>
              </div>
              <div className="grid grid-cols-5 gap-4">
                {Object.values(ShiftType).map(s => (
                  <div key={s} className="p-6 bg-slate-50 dark:bg-slate-800/50 rounded-3xl text-center border border-slate-100 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all">
                    <span className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">{s}</span>
                    <div className="text-4xl font-black text-slate-800 dark:text-white my-2">{analytics.tasksPerShift[s]}</div>
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-tight">Tasks</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col relative h-[600px]">
              <div className="p-6 border-b dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20">
                <h3 className="font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2">Allocated Staff</h3>
                <div className="relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-600" />
                  <input type="text" placeholder="Search name..." className="w-full pl-12 pr-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 scrollbar-thin">
                {staff.filter(s => s.name.toLowerCase().includes(searchQuery.toLowerCase())).map(s => (
                  <button key={s.id} onClick={() => setSelectedStaffId(s.id)} className="w-full text-left p-4 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 transition-all flex justify-between items-center group">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center group-hover:bg-indigo-100 dark:group-hover:bg-indigo-900 transition-colors">
                        {s.isZoneController ? <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> : <User className="w-5 h-5 text-slate-400 dark:text-slate-600" />}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{s.name}</p>
                        <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">{s.shift} Pool &bull; {allocation.assignments[s.id]?.length || 0} Assignments</p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-700" />
                  </button>
                ))}
              </div>
              {selectedStaffId && (
                <div className="absolute inset-0 bg-slate-900 dark:bg-slate-950 z-[110] flex flex-col animate-in slide-in-from-bottom duration-300">
                  <div className="p-6 border-b border-white/10 flex justify-between items-center">
                    <div className="flex items-center gap-3 text-white">
                      <div className="w-8 h-8 bg-indigo-500 rounded-lg flex items-center justify-center"><ListOrdered className="w-4 h-4" /></div>
                      <h4 className="font-bold text-sm tracking-tight">Assignment Manifest</h4>
                    </div>
                    <button onClick={() => setSelectedStaffId(null)} className="p-2 text-white/50 hover:text-white transition-colors"><X className="w-6 h-6" /></button>
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-thin">
                    {allocation.assignments[selectedStaffId]?.map((t, idx) => (
                      <div key={idx} className="bg-white/5 border border-white/10 rounded-xl p-4">
                        <div className="flex justify-between items-start mb-2">
                          <span className="text-xs font-black text-white">{t.taskId}</span>
                          <span className="text-[10px] font-black text-indigo-400">{t.time}</span>
                        </div>
                        <div className="text-[9px] font-bold text-slate-400 uppercase">{t.city}-{t.pair} &bull; {t.equipment}</div>
                      </div>
                    )) || <div className="text-center py-20 text-slate-600 italic">No tasks assigned</div>}
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>
      ) : (
        <main className="flex-1 p-6 md:p-10 max-w-7xl mx-auto w-full space-y-12 animate-in fade-in duration-500">
          <section className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <FileUpload label="Staff Pools (M-M1-A-A1-N)" icon={<Users className="w-8 h-8 text-indigo-600" />} onDataLoaded={handleStaffUpload} isLoaded={staff.length > 0} />
            <FileUpload label="Operation Log (Flight Queue)" icon={<Plane className="w-8 h-8 text-indigo-600" />} onDataLoaded={handleTasksUpload} isLoaded={tasks.length > 0} />
          </section>

          {staff.length > 0 && (
            <section className="space-y-6">
              <div className="flex items-center justify-between px-4">
                <h3 className="font-black text-slate-800 dark:text-white flex items-center gap-3 uppercase tracking-widest text-sm">
                  <Users2 className="w-5 h-5 text-indigo-600" /> Active Roster Pools
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-500 font-black uppercase tracking-tight italic">Drag names to reassign pool &bull; Shield marks Zone Controller</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
                {(Object.values(ShiftType)).map(shift => {
                  const members = staff.filter(s => s.shift === shift);
                  return (
                    <div key={shift} onDragOver={onDragOver} onDrop={(e) => onDrop(e, shift)} className="bg-white dark:bg-slate-900 rounded-[2rem] border-2 border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col group hover:border-indigo-500 dark:hover:border-indigo-600 transition-all duration-300">
                      <div className="bg-slate-50 dark:bg-slate-800/50 px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
                        <span className="font-black text-indigo-600 dark:text-indigo-400 text-sm tracking-widest">{shift}</span>
                        <span className="text-[10px] font-black text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-800 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700 shadow-sm">{members.length}</span>
                      </div>
                      <div className="p-4 space-y-2 flex-1 min-h-[160px] max-h-[400px] overflow-y-auto scrollbar-thin">
                        {members.map((m) => (
                          <div key={m.id} draggable onDragStart={(e) => onDragStart(e, m.id)} className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50/50 dark:bg-slate-800/30 border border-slate-100 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-800 hover:border-indigo-300 dark:hover:border-indigo-800 cursor-grab active:cursor-grabbing transition-all group/staff relative">
                            <GripVertical className="w-4 h-4 text-slate-300 dark:text-slate-700" />
                            <button onClick={() => toggleZC(m.id)} className="shrink-0 transition-transform hover:scale-110">{m.isZoneController ? <ShieldCheck className="w-4 h-4 text-indigo-500 dark:text-indigo-400" /> : <User className="w-4 h-4 text-slate-400 dark:text-slate-600" />}</button>
                            <span className="text-xs font-black text-slate-800 dark:text-slate-200 truncate flex-1">{m.name}</span>
                            <button onClick={() => removeStaffManually(m.id)} className="opacity-0 group-hover/staff:opacity-100 p-1.5 text-slate-300 dark:text-slate-600 hover:text-rose-500 transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        ))}
                      </div>
                      <div className="p-4 bg-slate-50/50 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex gap-2">
                          <input type="text" value={newStaffNames[shift] || ''} onChange={(e) => setNewStaffNames(prev => ({ ...prev, [shift]: e.target.value }))} onKeyDown={(e) => e.key === 'Enter' && addStaffManually(shift)} placeholder="New Staff..." className="flex-1 text-[10px] font-bold p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 dark:text-white rounded-lg outline-none focus:ring-1 ring-indigo-500" />
                          <button onClick={() => addStaffManually(shift)} className="bg-indigo-600 text-white p-2 rounded-lg hover:bg-indigo-700 shadow-sm"><UserPlus className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {isReady && (
            <div className="bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-[2.5rem] overflow-hidden shadow-xl animate-in slide-in-from-bottom-5 duration-500">
              <div className="px-10 py-8 border-b dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 flex justify-between items-center">
                <h3 className="font-black text-slate-800 dark:text-white flex items-center gap-4 uppercase tracking-widest text-sm"><MapPin className="w-6 h-6 text-indigo-500" /> Operation Log View</h3>
                <span className="px-3 py-1.5 bg-indigo-50 dark:bg-indigo-900/30 rounded-lg text-indigo-600 dark:text-indigo-400 text-[10px] font-black uppercase border border-indigo-100 dark:border-indigo-900/50">Data Primed</span>
              </div>
              <div className="overflow-x-auto max-h-[500px] scrollbar-thin">
                <table className="w-full text-left">
                  <thead className="bg-slate-50/50 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 font-black uppercase text-[11px] sticky top-0 border-b dark:border-slate-800">
                    <tr>
                      <th className="px-10 py-6">City</th>
                      <th className="px-10 py-6">Task ID (Col C)</th>
                      <th className="px-10 py-6">Time (Col E)</th>
                      <th className="px-10 py-6">Equip.</th>
                      <th className="px-10 py-6">Pax</th>
                      <th className="px-10 py-6">Shift Band</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {tasks.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors group">
                        <td className="px-10 py-6 font-black text-slate-800 dark:text-slate-200">{t.city}</td>
                        <td className="px-10 py-6 font-black text-indigo-600 dark:text-indigo-400 uppercase group-hover:scale-105 transition-transform origin-left">{t.taskId}</td>
                        <td className="px-10 py-6 font-mono font-black text-slate-600 dark:text-slate-400">{t.time}</td>
                        <td className="px-10 py-6 text-[10px] text-slate-500 dark:text-slate-500 font-black uppercase">{t.equipment}</td>
                        <td className="px-10 py-6 text-[10px] text-slate-500 dark:text-slate-500 font-black uppercase">{t.pax}</td>
                        <td className="px-10 py-6"><span className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-[10px] font-black uppercase border border-slate-200 dark:border-slate-700 dark:text-slate-400">{getTimeBand(t.time)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      )}

      {/* AI Bot Interface */}
      <div className="fixed bottom-6 right-6 z-[250] flex flex-col items-end">
        {isChatOpen && (
          <div className="w-[380px] h-[550px] bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden mb-4 animate-in slide-in-from-bottom-10 fade-in duration-300">
            <div className="bg-indigo-600 p-6 flex justify-between items-center shadow-lg text-white">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/20 rounded-xl"><Bot className="w-6 h-6" /></div>
                <div><h4 className="font-black uppercase tracking-tight text-sm">ShiftAI Assistant</h4><span className="text-[10px] font-bold opacity-60">Operations Logic</span></div>
              </div>
              <button onClick={() => setIsChatOpen(false)} className="p-2 opacity-50 hover:opacity-100 transition-opacity"><X className="w-6 h-6" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin dark:bg-slate-900">
              {chatMessages.map((msg, idx) => (
                <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] p-4 rounded-2xl text-sm ${msg.role === 'user' ? 'bg-indigo-600 text-white rounded-tr-none shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-tl-none border dark:border-slate-700'}`}>{msg.content}</div>
                </div>
              ))}
              {isBotLoading && <div className="flex justify-start"><div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl rounded-tl-none border dark:border-slate-700 flex items-center gap-2"><Loader2 className="w-4 h-4 text-indigo-600 animate-spin" /><span className="text-xs text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest">Processing...</span></div></div>}
              <div ref={chatEndRef} />
            </div>
            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t dark:border-slate-800 flex gap-2">
              <input type="text" value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()} placeholder="Ask about rotation..." className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 dark:text-white rounded-xl px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm" />
              <button onClick={handleSendMessage} disabled={!chatInput.trim() || isBotLoading} className="bg-indigo-600 p-2.5 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 shadow-md transition-all"><Send className="w-5 h-5" /></button>
            </div>
          </div>
        )}
        <button onClick={() => setIsChatOpen(!isChatOpen)} className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-2xl transition-all duration-300 hover:scale-110 active:scale-95 ${isChatOpen ? 'bg-slate-800 dark:bg-slate-200 rotate-90' : 'bg-indigo-600 hover:bg-indigo-700'}`}>
          {isChatOpen ? <X className={`${isDark ? 'text-slate-900' : 'text-white'} w-6 h-6`} /> : <MessageSquare className="text-white w-6 h-6" />}
        </button>
      </div>

      <footer className="p-16 text-center bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-[10px] font-black text-slate-400 dark:text-slate-600 uppercase tracking-[0.2em]">ShiftAssign Pro &bull; Predictive Task Sequencer &bull; 2024</footer>
    </div>
  );
};

export default App;

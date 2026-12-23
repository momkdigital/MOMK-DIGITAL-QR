import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { AttendanceStatus, StaffMember, StaffRole } from '../types';
import {
  computePayslip,
  formatMonthLabel,
  getDaysInMonth,
  shiftMonthKey,
} from '../lib/calculations';
import {
  ALLOWED_ROLES,
  cleanText,
  formatINR,
  formatReadableDate,
  generateId,
  getDateKey,
  getMonthKey,
  openWhatsapp,
} from '../lib/sanitize';
import { useStore } from '../lib/store';
import { TeamNotifyModal } from '../components/TeamNotifyModal';

type StaffSection = 'today' | 'leave' | 'salary' | 'team';

export const StaffPage: React.FC = () => {
  const {
    state,
    saveStaff,
    deleteStaff,
    setAttendance,
    addLeave,
    deleteLeave,
    addAdvance,
    deleteAdvance,
  } = useStore();

  const [section, setSection] = useState<StaffSection>('today');
  const today = getDateKey();
  const [monthKey, setMonthKey] = useState(getMonthKey());

  // Leave modal
  const [leaveDateModal, setLeaveDateModal] = useState<string | null>(null);
  const [leaveStaffId, setLeaveStaffId] = useState('');
  const [leaveCover, setLeaveCover] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [notifyMsg, setNotifyMsg] = useState<string | null>(null);

  // Advance modal
  const [advStaffId, setAdvStaffId] = useState<string | null>(null);
  const [advAmount, setAdvAmount] = useState('');
  const [advNote, setAdvNote] = useState('');

  // Team modal
  const [staffModal, setStaffModal] = useState<StaffMember | null | 'new'>(null);
  const [sName, setSName] = useState('');
  const [sRole, setSRole] = useState<StaffRole>('Waiter');
  const [sSalary, setSSalary] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sActive, setSActive] = useState(true);

  const activeStaff = useMemo(() => state.staff.filter((s) => s.active), [state.staff]);

  const todayStatusMap = useMemo(() => {
    const map = new Map<string, AttendanceStatus>();
    for (const a of state.attendance) {
      if (a.dateKey === today) map.set(a.staffId, a.status);
    }
    return map;
  }, [state.attendance, today]);

  // Calendar grid for Leave tab
  const calendarCells = useMemo(() => {
    const [y, m] = monthKey.split('-').map(Number);
    const firstWeekday = new Date(y, m - 1, 1).getDay(); // 0=Sun
    const days = getDaysInMonth(monthKey);
    const cells: Array<string | null> = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= days; d++) {
      cells.push(`${monthKey}-${String(d).padStart(2, '0')}`);
    }
    return cells;
  }, [monthKey]);

  const leavesByDate = useMemo(() => {
    const map = new Map<string, typeof state.leaves>();
    for (const l of state.leaves) {
      const arr = map.get(l.dateKey) ?? [];
      arr.push(l);
      map.set(l.dateKey, arr);
    }
    return map;
  }, [state.leaves]);

  const payslips = useMemo(
    () =>
      state.staff.map((m) =>
        computePayslip(
          m,
          monthKey,
          state.settings.paidLeavePerMonth,
          state.attendance,
          state.advances,
        ),
      ),
    [state.staff, monthKey, state.settings.paidLeavePerMonth, state.attendance, state.advances],
  );

  const openLeaveModal = (dateKey: string) => {
    setLeaveDateModal(dateKey);
    setLeaveStaffId(activeStaff[0]?.id ?? '');
    setLeaveCover(activeStaff[1]?.name ?? '');
    setLeaveReason('');
  };

  const handleSaveLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveDateModal || !leaveStaffId) return;
    const member = state.staff.find((s) => s.id === leaveStaffId);
    if (!member) return;
    await addLeave({
      dateKey: leaveDateModal,
      staffId: member.id,
      staffName: member.name,
      coverName: cleanText(leaveCover, 80),
      reason: cleanText(leaveReason, 160),
    });
    const readable = formatReadableDate(leaveDateModal);
    const text = leaveCover
      ? `${member.name} is on leave on ${readable}, ${leaveCover} covers the shift.`
      : `${member.name} is on leave on ${readable}.`;
    setLeaveDateModal(null);
    setNotifyMsg(text);
  };

  const handleSaveAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advStaffId) return;
    const amt = Number(advAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    await addAdvance({
      staffId: advStaffId,
      monthKey,
      amount: amt,
      dateKey: getDateKey(),
      note: cleanText(advNote, 120, 'Advance'),
    });
    setAdvStaffId(null);
    setAdvAmount('');
    setAdvNote('');
  };

  const openStaffEditor = (member: StaffMember | 'new') => {
    setStaffModal(member);
    if (member === 'new') {
      setSName('');
      setSRole('Waiter');
      setSSalary('');
      setSPhone('');
      setSActive(true);
    } else {
      setSName(member.name);
      setSRole(member.role);
      setSSalary(String(member.monthlySalary));
      setSPhone(member.whatsapp);
      setSActive(member.active);
    }
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = cleanText(sName, 80);
    if (!name) return;
    await saveStaff({
      id: staffModal && staffModal !== 'new' ? staffModal.id : generateId('st'),
      name,
      role: sRole,
      monthlySalary: Number(sSalary) || 0,
      whatsapp: sPhone,
      active: sActive,
    });
    setStaffModal(null);
  };

  const sendPayslipWhatsapp = (p: ReturnType<typeof computePayslip>) => {
    const lines = [
      `Payslip — ${state.settings.name}`,
      `${p.staff.name} (${p.staff.role})`,
      `Month: ${formatMonthLabel(p.monthKey)}`,
      '',
      `Monthly salary: ${formatINR(p.staff.monthlySalary)}`,
      `Days counted: ${p.daysCounted}/${p.daysInMonth}`,
      `Present: ${p.presentDays} · Half: ${p.halfDays} · Absent: ${p.absentDays} · Leave: ${p.leaveDays} (${p.paidLeavesUsed} paid)`,
      p.absentCut > 0 ? `Absent cut: -${formatINR(p.absentCut)}` : '',
      p.halfDayCut > 0 ? `Half-day cut: -${formatINR(p.halfDayCut)}` : '',
      p.unpaidLeaveCut > 0 ? `Extra leave cut: -${formatINR(p.unpaidLeaveCut)}` : '',
      p.advancesTotal > 0 ? `Advances deducted: -${formatINR(p.advancesTotal)}` : '',
      '',
      `NET PAY: ${formatINR(p.netPay)}`,
    ].filter((l, i, arr) => l !== '' || arr[i - 1] !== '');
    openWhatsapp(p.staff.whatsapp, lines.join('\n'));
  };

  return (
    <div className="space-y-6 animate-page-enter">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-zinc-100">Staff & payroll</h1>
          <p className="text-sm text-zinc-400 mt-1 tabular-nums">
            {activeStaff.length} active · {state.settings.paidLeavePerMonth} paid leaves/month
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl glass-surface overflow-x-auto">
          {(
            [
              { id: 'today', label: 'Today' },
              { id: 'leave', label: 'Leave' },
              { id: 'salary', label: 'Salary' },
              { id: 'team', label: 'Team' },
            ] as Array<{ id: StaffSection; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                section === t.id
                  ? 'bg-lime-400 text-zinc-950'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TODAY ATTENDANCE */}
      {section === 'today' && (
        <section className="space-y-3">
          <p className="text-xs text-zinc-400">{formatReadableDate(today)}</p>
          {activeStaff.length === 0 ? (
            <div className="glass-surface rounded-2xl p-8 text-center text-sm text-zinc-400">
              No active staff members yet. Add your team in the Team tab.
            </div>
          ) : (
            <div className="space-y-3">
              {activeStaff.map((member) => {
                const status = todayStatusMap.get(member.id) ?? 'present';
                const opts: Array<{ id: AttendanceStatus; label: string; activeCls: string }> = [
                  { id: 'present', label: 'Present', activeCls: 'bg-emerald-400 text-zinc-950' },
                  { id: 'half', label: 'Half day', activeCls: 'bg-amber-400 text-zinc-950' },
                  { id: 'absent', label: 'Absent', activeCls: 'bg-rose-500 text-white' },
                  { id: 'leave', label: 'Leave', activeCls: 'bg-violet-400 text-zinc-950' },
                ];
                return (
                  <div
                    key={member.id}
                    className="glass-surface rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-base font-semibold text-zinc-100">{member.name}</p>
                      <p className="text-xs text-zinc-400">{member.role}</p>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {opts.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => void setAttendance(member.id, today, opt.id)}
                          className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                            status === opt.id
                              ? opt.activeCls
                              : 'bg-white/[0.05] text-zinc-300 hover:bg-white/10'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* LEAVE CALENDAR */}
      {section === 'leave' && (
        <section className="glass-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
              aria-label="Previous month"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.05] flex items-center justify-center text-zinc-300 hover:bg-white/10"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h2 className="text-base font-semibold text-zinc-100">
              {formatMonthLabel(monthKey)}
            </h2>
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
              aria-label="Next month"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.05] flex items-center justify-center text-zinc-300 hover:bg-white/10"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] text-zinc-500 font-medium">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((dk, idx) => {
              if (!dk) return <div key={`empty_${idx}`} className="min-h-[64px]" />;
              const dayNum = Number(dk.slice(8));
              const dayLeaves = leavesByDate.get(dk) ?? [];
              const isToday = dk === today;
              return (
                <button
                  key={dk}
                  type="button"
                  onClick={() => openLeaveModal(dk)}
                  className={`min-h-[68px] p-1.5 rounded-xl border text-left flex flex-col transition ${
                    dayLeaves.length > 0
                      ? 'bg-rose-500/10 border-rose-400/35 hover:border-rose-400/60'
                      : isToday
                        ? 'bg-lime-400/10 border-lime-400/40'
                        : 'bg-white/[0.02] border-white/[0.07] hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="font-mono tabular-nums text-[11px] text-zinc-300">
                    {dayNum}
                  </span>
                  <div className="mt-1 space-y-0.5 overflow-hidden">
                    {dayLeaves.map((l) => (
                      <p
                        key={l.id}
                        className="text-[10px] leading-tight text-rose-300 font-medium truncate"
                      >
                        {l.staffName.split(' ')[0]}
                      </p>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-zinc-400">
            Tap any day to mark leave and notify the team on WhatsApp.
          </p>
        </section>
      )}

      {/* SALARY & PAYSLIPS */}
      {section === 'salary' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2 glass-surface rounded-2xl p-3">
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
              aria-label="Previous month"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.05] flex items-center justify-center text-zinc-300 hover:bg-white/10"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h2 className="text-base font-semibold text-zinc-100">
              {formatMonthLabel(monthKey)}
            </h2>
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
              aria-label="Next month"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.05] flex items-center justify-center text-zinc-300 hover:bg-white/10"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {payslips.length === 0 ? (
            <div className="glass-surface rounded-2xl p-8 text-center text-sm text-zinc-400">
              Add team members to generate monthly payslips.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {payslips.map((p) => (
                <article key={p.staff.id} className="glass-surface rounded-2xl p-5 flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-zinc-100">{p.staff.name}</h3>
                      <p className="text-xs text-zinc-400 tabular-nums">
                        {p.staff.role} · {formatINR(p.staff.monthlySalary)}/mo ({formatINR(Math.round(p.perDayPay))}/day)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAdvStaffId(p.staff.id)}
                      className="min-h-[36px] px-3 rounded-lg bg-white/10 text-xs font-medium text-zinc-200 hover:bg-white/15 whitespace-nowrap shrink-0"
                    >
                      + Advance
                    </button>
                  </div>

                  <div className="text-xs text-zinc-300 space-y-1.5 border-t border-white/10 pt-3 tabular-nums">
                    <div className="flex justify-between">
                      <span>Days counted</span>
                      <span>
                        {p.daysCounted} / {p.daysInMonth}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Attendance</span>
                      <span>
                        P:{p.presentDays} · ½:{p.halfDays} · A:{p.absentDays} · L:{p.leaveDays} ({p.paidLeavesUsed} paid)
                      </span>
                    </div>
                    {p.absentCut > 0 && (
                      <div className="flex justify-between text-rose-300">
                        <span>Absent deduction</span>
                        <span className="font-mono">-{formatINR(p.absentCut)}</span>
                      </div>
                    )}
                    {p.halfDayCut > 0 && (
                      <div className="flex justify-between text-rose-300">
                        <span>Half-day deduction</span>
                        <span className="font-mono">-{formatINR(p.halfDayCut)}</span>
                      </div>
                    )}
                    {p.unpaidLeaveCut > 0 && (
                      <div className="flex justify-between text-rose-300">
                        <span>Extra leave deduction ({p.unpaidLeaves}d)</span>
                        <span className="font-mono">-{formatINR(p.unpaidLeaveCut)}</span>
                      </div>
                    )}
                    {p.advances.map((adv) => (
                      <div key={adv.id} className="flex justify-between items-center text-rose-300">
                        <span className="truncate pr-2">
                          Advance ({adv.note || adv.dateKey})
                        </span>
                        <span className="inline-flex items-center gap-2 font-mono shrink-0">
                          -{formatINR(adv.amount)}
                          <button
                            type="button"
                            onClick={() => void deleteAdvance(adv.id)}
                            aria-label="Delete advance"
                            className="text-zinc-500 hover:text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* NET PAY Bar */}
                  <div className="rounded-xl bg-lime-400/15 border border-lime-400/35 px-4 py-3 flex items-center justify-between">
                    <span className="text-xs font-semibold text-lime-200">NET PAY</span>
                    <span className="font-mono tabular-nums text-xl font-bold text-lime-300">
                      {formatINR(p.netPay)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => sendPayslipWhatsapp(p)}
                    className="w-full min-h-[42px] rounded-xl bg-white/10 border border-white/10 text-zinc-100 text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-white/15 transition"
                  >
                    <MessageCircle className="w-4 h-4 text-lime-300" />
                    Send payslip on WhatsApp
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TEAM ROSTER */}
      {section === 'team' && (
        <section className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => openStaffEditor('new')}
              className="min-h-[44px] px-4 rounded-xl bg-lime-400 text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 hover:bg-lime-300 transition"
            >
              <Plus className="w-4 h-4" />
              Add staff
            </button>
          </div>
          {state.staff.length === 0 ? (
            <div className="glass-surface rounded-2xl p-8 text-center text-sm text-zinc-400">
              No team members added yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {state.staff.map((m) => (
                <div key={m.id} className="glass-surface rounded-2xl p-5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-zinc-100 truncate">{m.name}</p>
                    <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                      {m.role} · {formatINR(m.monthlySalary)}/mo · {m.active ? 'Working' : 'Inactive'}
                    </p>
                    <p className="text-xs text-zinc-500 font-mono mt-0.5">{m.whatsapp || 'No WhatsApp'}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openStaffEditor(m)}
                      aria-label={`Edit ${m.name}`}
                      className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteStaff(m.id)}
                      aria-label={`Delete ${m.name}`}
                      className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* LEAVE DAY MODAL */}
      {leaveDateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="glass-surface-strong rounded-3xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-zinc-100">
                Leave · {formatReadableDate(leaveDateModal)}
              </h3>
              <button
                type="button"
                onClick={() => setLeaveDateModal(null)}
                aria-label="Close"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(leavesByDate.get(leaveDateModal) ?? []).length > 0 && (
              <div className="space-y-2 border-b border-white/10 pb-3">
                {(leavesByDate.get(leaveDateModal) ?? []).map((lv) => (
                  <div
                    key={lv.id}
                    className="flex items-center justify-between gap-2 text-xs bg-rose-500/10 border border-rose-400/25 rounded-xl px-3 py-2"
                  >
                    <div>
                      <p className="text-rose-200 font-semibold">{lv.staffName}</p>
                      <p className="text-zinc-400">
                        Cover: {lv.coverName || 'None'} · {lv.reason || 'No reason'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const r = formatReadableDate(lv.dateKey);
                          setNotifyMsg(
                            lv.coverName
                              ? `${lv.staffName} is on leave on ${r}, ${lv.coverName} covers the shift.`
                              : `${lv.staffName} is on leave on ${r}.`,
                          );
                          setLeaveDateModal(null);
                        }}
                        className="text-lime-300 font-medium px-2 py-1"
                      >
                        Notify
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteLeave(lv.id)}
                        aria-label="Remove leave"
                        className="text-zinc-400 hover:text-rose-400 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={(e) => void handleSaveLeave(e)} className="space-y-3">
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Who is on leave</label>
                <select
                  required
                  value={leaveStaffId}
                  onChange={(e) => setLeaveStaffId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-zinc-900 border border-white/10 px-3 text-sm text-zinc-100"
                >
                  {activeStaff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Who covers the shift</label>
                <input
                  maxLength={80}
                  value={leaveCover}
                  onChange={(e) => setLeaveCover(e.target.value)}
                  placeholder="Staff name"
                  className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Reason</label>
                <input
                  maxLength={160}
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Optional reason"
                  className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100"
                />
              </div>
              <button
                type="submit"
                disabled={!leaveStaffId}
                className="w-full min-h-[46px] rounded-xl bg-lime-400 text-zinc-950 font-semibold text-sm hover:bg-lime-300 disabled:opacity-40 transition"
              >
                Save leave & tell team
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ADVANCE MODAL */}
      {advStaffId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleSaveAdvance(e)}
            className="glass-surface-strong rounded-3xl w-full max-w-sm p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-zinc-100">Record advance</h3>
              <button
                type="button"
                onClick={() => setAdvStaffId(null)}
                aria-label="Close"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              required
              type="number"
              min="1"
              value={advAmount}
              onChange={(e) => setAdvAmount(e.target.value)}
              placeholder="Amount (₹)"
              className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100 font-mono tabular-nums"
            />
            <input
              maxLength={120}
              value={advNote}
              onChange={(e) => setAdvNote(e.target.value)}
              placeholder="Note (e.g. Home transfer)"
              className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100"
            />
            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-lime-400 text-zinc-950 font-semibold text-sm hover:bg-lime-300 transition"
            >
              Save advance
            </button>
          </form>
        </div>
      )}

      {/* STAFF EDITOR MODAL */}
      {staffModal !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleSaveStaff(e)}
            className="glass-surface-strong rounded-3xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-zinc-100">
                {staffModal === 'new' ? 'Add team member' : 'Edit team member'}
              </h3>
              <button
                type="button"
                onClick={() => setStaffModal(null)}
                aria-label="Close"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                required
                maxLength={80}
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                placeholder="Full name"
                className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={sRole}
                  onChange={(e) => setSRole(e.target.value as StaffRole)}
                  className="w-full min-h-[44px] rounded-xl bg-zinc-900 border border-white/10 px-3 text-sm text-zinc-100"
                >
                  {ALLOWED_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <input
                  required
                  type="number"
                  min="0"
                  value={sSalary}
                  onChange={(e) => setSSalary(e.target.value)}
                  placeholder="Monthly salary"
                  className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100 font-mono tabular-nums"
                />
              </div>
              <input
                maxLength={20}
                value={sPhone}
                onChange={(e) => setSPhone(e.target.value)}
                placeholder="WhatsApp number (with country code, e.g. 9198...)"
                className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100 font-mono"
              />
              <div className="flex items-center justify-between pt-1">
                <span className="text-sm text-zinc-300">Currently working</span>
                <button
                  type="button"
                  onClick={() => setSActive((v) => !v)}
                  className={`min-h-[36px] px-4 rounded-lg text-xs font-semibold ${
                    sActive ? 'bg-lime-400 text-zinc-950' : 'bg-white/10 text-zinc-400'
                  }`}
                >
                  {sActive ? 'Active' : 'Inactive'}
                </button>
              </div>
            </div>
            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-lime-400 text-zinc-950 font-semibold text-sm hover:bg-lime-300 transition"
            >
              Save member
            </button>
          </form>
        </div>
      )}

      {notifyMsg && (
        <TeamNotifyModal
          title="Tell the team"
          message={notifyMsg}
          members={state.staff}
          onClose={() => setNotifyMsg(null)}
        />
      )}
    </div>
  );
};

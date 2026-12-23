import React, { useState } from 'react';
import { Check, MessageCircle, SkipForward, X } from 'lucide-react';
import type { StaffMember } from '../types';
import { openWhatsapp } from '../lib/sanitize';

interface TeamNotifyModalProps {
  title: string;
  message: string;
  members: StaffMember[];
  onClose: () => void;
}

export const TeamNotifyModal: React.FC<TeamNotifyModalProps> = ({
  title,
  message,
  members,
  onClose,
}) => {
  const [idx, setIdx] = useState(0);
  const [sentIds, setSentIds] = useState<Set<string>>(() => new Set());
  const activeMembers = members.filter((m) => m.active);
  const current = activeMembers[idx];
  const done = idx >= activeMembers.length;

  const handleSendCurrent = () => {
    if (!current) return;
    openWhatsapp(current.whatsapp, message);
    setSentIds((prev) => new Set(prev).add(current.id));
    setIdx((prev) => prev + 1);
  };

  const handleSkip = () => {
    setIdx((prev) => prev + 1);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="glass-surface-strong rounded-3xl w-full max-w-md p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h3 className="text-lg font-semibold text-zinc-100">{title}</h3>
            <p className="text-xs text-zinc-400 mt-1">
              Step through each team member to send this update on WhatsApp.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 mb-5">
          <p className="text-xs text-zinc-400 mb-1.5">Message preview</p>
          <p className="text-sm text-zinc-100 leading-relaxed whitespace-pre-wrap">{message}</p>
        </div>

        {activeMembers.length === 0 ? (
          <p className="text-sm text-zinc-400 mb-4">No active team members added yet.</p>
        ) : done ? (
          <div className="text-center py-4">
            <div className="w-12 h-12 rounded-2xl bg-lime-400/15 text-lime-300 flex items-center justify-center mx-auto mb-3">
              <Check className="w-6 h-6" />
            </div>
            <p className="text-base font-semibold text-zinc-100">All done</p>
            <p className="text-xs text-zinc-400 mt-1 tabular-nums">
              Sent to {sentIds.size} of {activeMembers.length} team members.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-lime-400 text-zinc-950 font-semibold text-sm hover:bg-lime-300 transition"
            >
              Close
            </button>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between text-xs text-zinc-400 mb-2 tabular-nums">
              <span>
                Person {idx + 1} of {activeMembers.length}
              </span>
              <span>Sent: {sentIds.size}</span>
            </div>
            <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-4 flex items-center justify-between gap-3 mb-4">
              <div className="min-w-0">
                <p className="text-base font-semibold text-zinc-100 truncate">{current.name}</p>
                <p className="text-xs text-zinc-400 tabular-nums">
                  {current.role} · {current.whatsapp || 'No number saved'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleSkip}
                className="flex-1 min-h-[44px] rounded-xl bg-white/5 border border-white/10 text-zinc-200 text-sm font-medium hover:bg-white/10 flex items-center justify-center gap-2 transition"
              >
                <SkipForward className="w-4 h-4" />
                Skip
              </button>
              <button
                type="button"
                onClick={handleSendCurrent}
                className="flex-1 min-h-[44px] rounded-xl bg-lime-400 text-zinc-950 text-sm font-semibold hover:bg-lime-300 flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-4 h-4" />
                Send WhatsApp
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

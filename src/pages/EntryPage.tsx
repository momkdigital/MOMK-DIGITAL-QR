import React from 'react';
import { ArrowRight, Lock, QrCode, ReceiptIndianRupee, UtensilsCrossed } from 'lucide-react';
import { IMAGE_MAP } from '../lib/images';

interface EntryPageProps {
  onGoogleSignIn: () => Promise<void>;
  onLocalDemo: () => void;
}

export const EntryPage: React.FC<EntryPageProps> = ({ onGoogleSignIn, onLocalDemo }) => {
  return (
    <div className="aurora-canvas flex flex-col justify-center">
      <div className="max-w-6xl w-full mx-auto px-5 py-10 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-lime-300">Restro Desk</p>
            <h1 className="text-3xl sm:text-5xl font-bold text-zinc-100 tracking-tight leading-tight mt-3">
              Run tables, kitchen, stock, and payroll from one quiet desk.
            </h1>
            <p className="text-base text-zinc-400 mt-4 leading-relaxed max-w-xl">
              Live kitchen tickets deduct recipe stock automatically, warn you before items run low, send leave and salary slips on WhatsApp, print 72mm GST bills, and serve isolated table QR menus.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 mt-8">
              <button
                type="button"
                onClick={() => void onGoogleSignIn()}
                className="min-h-[48px] px-6 rounded-xl bg-lime-400 text-zinc-950 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-lime-300 transition whitespace-nowrap shrink-0"
              >
                Continue with Google
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onLocalDemo}
                className="min-h-[48px] px-6 rounded-xl bg-white/[0.06] border border-white/15 text-zinc-100 font-medium text-sm inline-flex items-center justify-center hover:bg-white/10 transition whitespace-nowrap shrink-0"
              >
                Explore Demo Workspace
              </button>
            </div>
            <p className="text-xs text-zinc-500 mt-4">
              Cloud sync powered by Firebase Firestore with owner-only security rules.
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="relative rounded-3xl overflow-hidden border border-white/10 h-full min-h-[280px] sm:min-h-[380px]">
              <img
                src={IMAGE_MAP.hero}
                alt="Restro Desk modern bistro interior"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#090B0E]/90 via-[#090B0E]/30 to-transparent" />
              <div className="absolute bottom-6 left-6 right-6">
                <p className="text-xs font-medium text-lime-300">Spice Courtyard Preview</p>
                <p className="text-lg font-semibold text-white mt-1">
                  Built for fast dinner rushes and calm closing reports.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-10">
          {[
            {
              icon: UtensilsCrossed,
              title: 'Tables & KOTs',
              desc: 'Tap tables, compose orders, send numbered tickets straight to kitchen.',
            },
            {
              icon: ReceiptIndianRupee,
              title: 'GST & Reports',
              desc: 'Merge KOTs, apply CGST/SGST, print 72mm receipts, send night summary.',
            },
            {
              icon: QrCode,
              title: 'Isolated QR Menu',
              desc: 'Scanning a table QR opens only the public menu — zero private data.',
            },
            {
              icon: Lock,
              title: 'Encrypted Vault',
              desc: 'Optional AES-256-GCM admin lock with PBKDF2 and safe JSON backups.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div key={feat.title} className="glass-surface rounded-2xl p-5">
                <Icon className="w-5 h-5 text-lime-300 mb-3" />
                <h2 className="text-sm font-semibold text-zinc-100">{feat.title}</h2>
                <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

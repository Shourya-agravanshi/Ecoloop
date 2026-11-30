import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  Eye,
  Printer,
  Shield,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import type { CertificateRecord } from '../types';

interface CertificatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  certificates: CertificateRecord[];
  residentName: string;
}

export const CertificatesModal: React.FC<CertificatesModalProps> = ({
  isOpen,
  onClose,
  certificates,
  residentName,
}) => {
  const [selectedCert, setSelectedCert] = useState<CertificateRecord | null>(
    certificates[0] || null
  );

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="eco-modal-panel relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl">
              <Trophy className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Continuous Cleaning & Sustainability Certificates
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Official certificates awarded for sustained cleanliness streaks and verified recycling for {residentName}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 space-y-6">
          {certificates.length === 0 ? (
            <div className="text-center py-12 space-y-3">
              <Award className="h-12 w-12 text-slate-400 mx-auto" />
              <h3 className="text-base font-semibold text-slate-700 dark:text-slate-300">
                No Certificates Yet
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Keep recycling consistently and participating in cleanliness drives to earn monthly
                and yearly certificates of appreciation from the sustainability board!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Certificate Selector List */}
              <div className="lg:col-span-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Earned Awards ({certificates.length})
                </h3>
                <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
                  {certificates.map((cert) => {
                    const isSelected = selectedCert?.id === cert.id;
                    return (
                      <button
                        key={cert.id}
                        onClick={() => setSelectedCert(cert)}
                        className={`w-full text-left p-3.5 rounded-xl border transition-all ${
                          isSelected
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 shadow-sm'
                            : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded-full uppercase ${
                              cert.periodType === 'yearly'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                            }`}
                          >
                            {cert.period}
                          </span>
                          <span className="text-[11px] font-mono text-slate-400">
                            {cert.badgeType.toUpperCase()}
                          </span>
                        </div>
                        <h4 className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-200 line-clamp-1">
                          {cert.title}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                          {cert.society}
                        </p>
                        <div className="mt-2 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-700/60">
                          <span>{cert.totalKgRecycled} kg Recycled</span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            +{cert.totalPointsEarned} pts
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Certificate Preview Card */}
              <div className="lg:col-span-8 flex flex-col items-center">
                {selectedCert ? (
                  <div className="w-full flex flex-col items-center space-y-4">
                    {/* The Visual Printable Certificate */}
                    <div
                      id="printable-certificate"
                      className="w-full relative bg-gradient-to-br from-amber-50/70 via-white to-emerald-50/60 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 p-8 md:p-10 rounded-2xl border-4 border-double border-amber-400/80 dark:border-amber-500/60 shadow-xl text-center space-y-6"
                    >
                      {/* Decorative Corner Ornaments */}
                      <div className="absolute top-3 left-3 text-amber-500 opacity-60 text-lg">✦</div>
                      <div className="absolute top-3 right-3 text-amber-500 opacity-60 text-lg">✦</div>
                      <div className="absolute bottom-3 left-3 text-amber-500 opacity-60 text-lg">✦</div>
                      <div className="absolute bottom-3 right-3 text-amber-500 opacity-60 text-lg">✦</div>

                      {/* Header Logo & Emblem */}
                      <div className="flex flex-col items-center space-y-2">
                        <div className="flex items-center gap-2 px-3 py-1 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 rounded-full text-xs font-semibold uppercase tracking-wider">
                          <Shield className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>EcoLoop Community Environmental Board</span>
                        </div>
                        <h1 className="text-2xl md:text-3xl font-serif font-extrabold tracking-wide text-slate-900 dark:text-white uppercase">
                          Certificate of Appreciation
                        </h1>
                        <p className="text-xs font-medium text-amber-700 dark:text-amber-400 tracking-widest uppercase">
                          Excellence in Sustainable Waste Segregation & Recycling
                        </p>
                      </div>

                      {/* Recipient Details */}
                      <div className="space-y-1.5 py-1">
                        <p className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                          This certificate is proudly conferred upon
                        </p>
                        <h2 className="text-2xl md:text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 font-serif border-b-2 border-dashed border-emerald-400/40 inline-block px-8 pb-1">
                          {selectedCert.recipientName}
                        </h2>
                        <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                          {selectedCert.society}
                        </p>
                      </div>

                      {/* Achievement Citation */}
                      <div className="max-w-xl mx-auto px-4 py-2 bg-white/60 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                        <h3 className="text-base font-bold text-amber-800 dark:text-amber-300 mb-1 flex items-center justify-center gap-1.5">
                          <Sparkles className="h-4 w-4 text-amber-500" />
                          {selectedCert.title}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed italic">
                          "{selectedCert.description}"
                        </p>
                      </div>

                      {/* Contribution Metrics Grid */}
                      <div className="grid grid-cols-2 gap-4 max-w-md mx-auto pt-2">
                        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800/60">
                          <span className="block text-[11px] text-emerald-700 dark:text-emerald-300 font-medium uppercase">
                            Total Waste Recycled
                          </span>
                          <span className="text-lg font-bold text-slate-900 dark:text-white font-mono">
                            {selectedCert.totalKgRecycled} kg
                          </span>
                        </div>
                        <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-800/60">
                          <span className="block text-[11px] text-amber-700 dark:text-amber-300 font-medium uppercase">
                            Recycling Points Earned
                          </span>
                          <span className="text-lg font-bold text-slate-900 dark:text-white font-mono">
                            {selectedCert.totalPointsEarned} pts
                          </span>
                        </div>
                      </div>

                      {/* Signatures & Seal */}
                      <div className="pt-6 border-t border-slate-200 dark:border-slate-700/80 flex items-end justify-between px-4">
                        <div className="text-left space-y-1">
                          <div className="w-28 border-b border-slate-400 dark:border-slate-500 pb-1">
                            <span className="text-xs font-serif italic text-slate-700 dark:text-slate-300 font-bold">
                              EcoLoop Officer
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">
                            Authorized Verification
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono">
                            Date: {new Date(selectedCert.issuedDate).toLocaleDateString()}
                          </p>
                        </div>

                        {/* Official Seal Graphic */}
                        <div className="flex flex-col items-center">
                          <div className="w-16 h-16 rounded-full border-2 border-dashed border-amber-500 bg-amber-50 dark:bg-amber-950/60 flex items-center justify-center p-1 text-center shadow-inner">
                            <div className="text-[8px] font-bold uppercase tracking-tighter text-amber-800 dark:text-amber-300">
                              ★ Verified ★<br />
                              Ecoloop
                              <br />
                              Seal
                            </div>
                          </div>
                          <span className="text-[9px] font-mono text-slate-400 mt-1">
                            {selectedCert.certificateNumber}
                          </span>
                        </div>

                        <div className="text-right space-y-1">
                          <div className="w-32 border-b border-slate-400 dark:border-slate-500 pb-1">
                            <span className="text-xs font-serif italic text-slate-700 dark:text-slate-300 font-bold">
                              Municipal Board
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">
                            Indiranagar Zone
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono">
                            {selectedCert.period}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="w-full flex items-center justify-between pt-2">
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        Verification Ref: {selectedCert.certificateNumber}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={handlePrint}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition"
                        >
                          <Printer className="h-4 w-4" />
                          <span>Print / Save as PDF</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

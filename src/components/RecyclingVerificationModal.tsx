import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  FileText,
  Package,
  Plus,
  Scale,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type {
  PointsRuleConfig,
  RecyclingActivityType,
  ResidentProfile,
} from '../types';

interface RecyclingVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  residents: ResidentProfile[];
  pointsConfig: PointsRuleConfig[];
  workerId: string;
  workerName: string;
  userRole: 'worker' | 'admin';
  onVerify: (data: {
    residentId: string;
    workerId: string;
    workerName: string;
    role: 'worker' | 'admin';
    activity: RecyclingActivityType;
    weightKg?: number;
    notes?: string;
  }) => Promise<{ success: boolean; pointsAwarded: number; error?: string }> | { success: boolean; pointsAwarded: number; error?: string };
}

export const RecyclingVerificationModal: React.FC<RecyclingVerificationModalProps> = ({
  isOpen,
  onClose,
  residents,
  pointsConfig,
  workerId,
  workerName,
  userRole,
  onVerify,
}) => {
  const [selectedResidentId, setSelectedResidentId] = useState<string>(
    residents[0]?.id || ''
  );
  const [selectedActivity, setSelectedActivity] = useState<RecyclingActivityType>('plastic');
  const [weightKg, setWeightKg] = useState<string>('3.5');
  const [notes, setNotes] = useState<string>('Clean dry recyclable materials weighed & verified at society kiosk station.');
  const [successInfo, setSuccessInfo] = useState<{ pointsAwarded: number; residentName: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const currentRule = pointsConfig.find((r) => r.activity === selectedActivity);
  const isKgUnit = currentRule?.unit === 'kg';
  const numericWeight = parseFloat(weightKg) || 0;
  const calculatedPoints = isKgUnit
    ? Math.round(numericWeight * (currentRule?.pointsPerUnit || 10))
    : currentRule?.pointsPerUnit || 10;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedResidentId) {
      setErrorMsg('Please select a resident to credit points to.');
      return;
    }

    if (isKgUnit && numericWeight <= 0) {
      setErrorMsg('Please enter a valid weight in kilograms (> 0 kg).');
      return;
    }

    const res = await onVerify({
      residentId: selectedResidentId,
      workerId,
      workerName,
      role: userRole,
      activity: selectedActivity,
      weightKg: isKgUnit ? numericWeight : undefined,
      notes,
    });

    if (res.success) {
      const resident = residents.find((r) => r.id === selectedResidentId);
      setSuccessInfo({
        pointsAwarded: res.pointsAwarded,
        residentName: resident?.name || 'Resident',
      });
    } else {
      setErrorMsg(res.error || 'Failed to verify contribution.');
    }
  };

  const handleReset = () => {
    setSuccessInfo(null);
    setWeightKg('2.0');
    setNotes('');
  };

  return (
    <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="eco-modal-panel relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Verify Recycling & Credit Points
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Official verification by {workerName} ({userRole.toUpperCase()})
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

        {/* Body */}
        <div className="p-6">
          {successInfo ? (
            <div className="text-center py-6 space-y-4 animate-fadeIn">
              <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle2 className="h-10 w-10" />
              </div>
              <div className="space-y-1">
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  Contribution Verified!
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Successfully credited{' '}
                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                    +{successInfo.pointsAwarded} points
                  </span>{' '}
                  to {successInfo.residentName}.
                </p>
                <p className="text-xs text-slate-400">
                  Leaderboard rankings and resident notification have been updated in real-time.
                </p>
              </div>
              <div className="pt-4 flex items-center justify-center gap-3">
                <button
                  onClick={handleReset}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-sm"
                >
                  Verify Another Contribution
                </button>
                <button
                  onClick={onClose}
                  className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs rounded-xl">
                  {errorMsg}
                </div>
              )}

              {/* Resident Selector */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  Select Resident
                </label>
                <select
                  value={selectedResidentId}
                  onChange={(e) => setSelectedResidentId(e.target.value)}
                  className="w-full text-xs px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {residents.map((res) => (
                    <option key={res.id} value={res.id}>
                      {res.name} ({res.apartment} · {res.society || res.ward})
                    </option>
                  ))}
                </select>
              </div>

              {/* Recycling Activity Selector */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  Recycling Activity / Material
                </label>
                <select
                  value={selectedActivity}
                  onChange={(e) => setSelectedActivity(e.target.value as RecyclingActivityType)}
                  className="w-full text-xs px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {pointsConfig.map((rule) => (
                    <option key={rule.activity} value={rule.activity}>
                      {rule.labelEn} ({rule.pointsPerUnit} pts {rule.unit === 'kg' ? '/ kg' : '/ event'})
                    </option>
                  ))}
                </select>
              </div>

              {/* Weight in KG (conditional) */}
              {isKgUnit ? (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Verified Weight (Kilograms)
                    </label>
                    <span className="text-[11px] font-semibold text-emerald-600">
                      Rate: {currentRule?.pointsPerUnit} pts / kg
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      max="100"
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      placeholder="e.g. 3.5"
                      className="w-full text-sm font-mono px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                    />
                    <span className="absolute right-3.5 top-2.5 text-xs font-bold text-slate-400">
                      kg
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
                  Fixed Event Award: <span className="font-bold text-emerald-600 font-mono">+{currentRule?.pointsPerUnit} points</span>
                </div>
              )}

              {/* Live Points Calculated Box */}
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block">
                    Points to be Credited
                  </span>
                  <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400 font-mono">
                    +{calculatedPoints} pts
                  </span>
                </div>
                <div className="p-2 bg-emerald-600 text-white rounded-xl shadow-sm">
                  <Sparkles className="h-5 w-5" />
                </div>
              </div>

              {/* Verification Notes */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  Verification Notes / Description
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Rinsed plastic bottles collected at Indiranagar 100ft road kiosk."
                  className="w-full text-xs px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Actions */}
              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md transition"
                >
                  <Award className="h-4 w-4" />
                  <span>Verify & Credit Points</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

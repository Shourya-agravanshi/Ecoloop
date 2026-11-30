import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Gift,
  IndianRupee,
  Package,
  Percent,
  ShoppingBag,
  Sparkles,
  Sprout,
  Tag,
  Utensils,
  X,
} from 'lucide-react';
import type { RedeemableReward, RewardRedemption } from '../types';

interface RewardsStoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  availablePoints: number;
  rewards: RedeemableReward[];
  redemptions: RewardRedemption[];
  onRedeem: (rewardId: string) => void;
}

export const RewardsStoreModal: React.FC<RewardsStoreModalProps> = ({
  isOpen,
  onClose,
  availablePoints,
  rewards,
  redemptions,
  onRedeem,
}) => {
  const [activeTab, setActiveTab] = useState<'catalog' | 'my_rewards'>('catalog');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [confirmingRewardId, setConfirmingRewardId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  const getRewardIcon = (iconName: string) => {
    switch (iconName) {
      case 'ShoppingBag':
        return <ShoppingBag className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />;
      case 'Sprout':
        return <Sprout className="h-6 w-6 text-green-600 dark:text-green-400" />;
      case 'Percent':
        return <Percent className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />;
      case 'Utensils':
        return <Utensils className="h-6 w-6 text-amber-600 dark:text-amber-400" />;
      case 'Package':
      default:
        return <Package className="h-6 w-6 text-teal-600 dark:text-teal-400" />;
    }
  };

  const filteredRewards =
    selectedCategory === 'all'
      ? rewards
      : rewards.filter((r) => r.category === selectedCategory);

  return (
    <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="eco-modal-panel relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl">
              <Gift className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Recycling Rewards & Incentives
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold">
                  ★ {availablePoints} Points Available
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Redeem verified points for society rebates, organic store vouchers, and green products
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

        {/* Modal Tabs */}
        <div className="flex items-center justify-between px-6 pt-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex gap-4">
            <button
              onClick={() => setActiveTab('catalog')}
              className={`pb-3 text-sm font-semibold border-b-2 transition ${
                activeTab === 'catalog'
                  ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                  : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
              }`}
            >
              Browse Reward Catalog ({rewards.length})
            </button>
            <button
              onClick={() => setActiveTab('my_rewards')}
              className={`pb-3 text-sm font-semibold border-b-2 transition flex items-center gap-1.5 ${
                activeTab === 'my_rewards'
                  ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                  : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
              }`}
            >
              My Claimed Vouchers
              {redemptions.length > 0 && (
                <span className="px-1.5 py-0.2 bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 rounded-full text-xs font-bold">
                  {redemptions.length}
                </span>
              )}
            </button>
          </div>

          {activeTab === 'catalog' && (
            <div className="hidden sm:flex items-center gap-1 pb-3 text-xs">
              <span className="text-slate-400 mr-1">Filter:</span>
              {['all', 'voucher', 'product', 'rebate'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 rounded-lg capitalize transition ${
                    selectedCategory === cat
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Tab Contents */}
        <div className="p-6">
          {activeTab === 'catalog' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredRewards.map((reward) => {
                const canAfford = availablePoints >= reward.pointsCost;
                const isOutOfStock = reward.availableStock <= 0;
                const isConfirming = confirmingRewardId === reward.id;

                return (
                  <div
                    key={reward.id}
                    className="flex flex-col justify-between p-5 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-sm hover:shadow-md transition"
                  >
                    <div>
                      {/* Top Header Card */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="p-3 bg-slate-100 dark:bg-slate-700/60 rounded-xl">
                          {getRewardIcon(reward.iconName)}
                        </div>
                        <div className="flex flex-col items-end">
                          <span className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                            {reward.pointsCost} pts
                          </span>
                          <span className="text-[11px] text-slate-400 font-medium">
                            Value: ₹{reward.inrValue}
                          </span>
                        </div>
                      </div>

                      {/* Title & Desc */}
                      <div className="mt-4">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                            {reward.category}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Stock: {reward.availableStock} left
                          </span>
                        </div>
                        <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white line-clamp-1">
                          {reward.title}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                          {reward.description}
                        </p>
                      </div>

                      {reward.sponsoredBy && (
                        <p className="mt-3 text-[11px] text-slate-400 dark:text-slate-500 flex items-center gap-1">
                          <Tag className="h-3 w-3 shrink-0" />
                          <span>By {reward.sponsoredBy}</span>
                        </p>
                      )}
                    </div>

                    {/* Bottom Action */}
                    <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-700/60">
                      {isConfirming ? (
                        <div className="space-y-2">
                          <p className="text-xs text-amber-700 dark:text-amber-400 font-semibold text-center">
                            Confirm spending {reward.pointsCost} points?
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => {
                                onRedeem(reward.id);
                                setConfirmingRewardId(null);
                                setActiveTab('my_rewards');
                              }}
                              className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-sm"
                            >
                              Yes, Redeem
                            </button>
                            <button
                              onClick={() => setConfirmingRewardId(null)}
                              className="px-3 py-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          disabled={!canAfford || isOutOfStock}
                          onClick={() => setConfirmingRewardId(reward.id)}
                          className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                            isOutOfStock
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                              : canAfford
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {isOutOfStock ? (
                            'Out of Stock'
                          ) : canAfford ? (
                            <>
                              <Sparkles className="h-3.5 w-3.5" />
                              <span>Redeem Reward</span>
                            </>
                          ) : (
                            `Need ${reward.pointsCost - availablePoints} more points`
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* My Claimed Vouchers Tab */
            <div className="space-y-4">
              {redemptions.length === 0 ? (
                <div className="text-center py-12 space-y-3">
                  <Gift className="h-12 w-12 text-slate-400 mx-auto" />
                  <h3 className="text-base font-semibold text-slate-700 dark:text-slate-300">
                    No Claimed Rewards Yet
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    You have not redeemed any points yet. Browse the catalog to claim grocery
                    vouchers, home composting kits, and society rebates!
                  </p>
                  <button
                    onClick={() => setActiveTab('catalog')}
                    className="mt-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition"
                  >
                    Browse Rewards Catalog
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {redemptions.map((red) => (
                    <div
                      key={red.id}
                      className="p-5 bg-gradient-to-r from-emerald-50/50 via-white to-slate-50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl shadow-sm space-y-3"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            Claimed Voucher
                          </span>
                          <h4 className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                            {red.rewardTitle}
                          </h4>
                          <p className="text-[11px] text-slate-400">
                            Claimed on {new Date(red.timestamp).toLocaleDateString()} · Spent {red.pointsSpent} pts
                          </p>
                        </div>
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 uppercase">
                          {red.status}
                        </span>
                      </div>

                      {/* Redemption Coupon Voucher Box */}
                      <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-dashed border-emerald-400 dark:border-emerald-700 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-semibold">
                            Redemption Promo Code
                          </span>
                          <span className="text-base font-mono font-extrabold text-emerald-700 dark:text-emerald-300 tracking-wider">
                            {red.redemptionCode}
                          </span>
                        </div>
                        <button
                          onClick={() => handleCopyCode(red.redemptionCode)}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition text-slate-700 dark:text-slate-300"
                        >
                          {copiedCode === red.redemptionCode ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              <span className="text-emerald-600 font-bold">Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy Code</span>
                            </>
                          )}
                        </button>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                        Show this coupon code at checkout or submit to your society management office.
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

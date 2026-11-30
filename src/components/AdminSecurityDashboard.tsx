import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Cpu,
  FileText,
  Filter,
  FlaskConical,
  Info,
  KeyRound,
  Lock,
  MapPin,
  Radio,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  UserCheck,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  KioskRecord,
  SecurityAlertRecord,
  SecurityAlertStatus,
  SecurityAuditLogEntry,
  SecurityMonitorConfig,
  SecuritySeverity,
  SecurityThreatCategory,
  WorkerProfile,
} from '../types';
import {
  deriveMachineStatusBadge,
  THREAT_CATALOG,
} from '../utils/machineSecurity';
import { InfoPopover } from './common/InteractiveUI';

interface AdminSecurityDashboardProps {
  kiosks: KioskRecord[];
  workers: WorkerProfile[];
  alerts: SecurityAlertRecord[];
  auditLogs: SecurityAuditLogEntry[];
  config: SecurityMonitorConfig;
  onShowToast: (msg: string) => void;
  onUpdateConfig: (updates: Partial<SecurityMonitorConfig>) => Promise<{ success: boolean; error?: string }>;
  onAcknowledgeAlert: (alertId: string, note?: string) => Promise<{ success: boolean; error?: string }>;
  onAssignAlert: (alertId: string, assigneeId: string, assigneeName: string) => Promise<{ success: boolean; error?: string }>;
  onAddNote: (alertId: string, note: string) => Promise<{ success: boolean; error?: string }>;
  onResolveAlert: (
    alertId: string,
    resolutionNote?: string,
    clearInspectionFlag?: boolean
  ) => Promise<{ success: boolean; error?: string }>;
  onClearInspection: (machineId: string, notes?: string) => Promise<{ success: boolean; error?: string }>;
  onSimulateEvent: (
    machineId: string,
    threatType: SecurityThreatCategory,
    customNotes?: string
  ) => Promise<{ success: boolean; error?: string }>;
  onGetProvisioning: (machineId: string) => Promise<{
    success: boolean;
    provisioning?: {
      machineId: string;
      machineName: string;
      location: string;
      ward: string;
      firmwareVersion: string;
      deviceSecret: string;
      telemetryEndpoint: string;
      authMethod: string;
    };
    error?: string;
  }>;
  onPlayCriticalTestChime?: () => void;
}

export const AdminSecurityDashboard: React.FC<AdminSecurityDashboardProps> = ({
  kiosks,
  workers,
  alerts,
  auditLogs,
  config,
  onShowToast,
  onUpdateConfig,
  onAcknowledgeAlert,
  onAssignAlert,
  onAddNote,
  onResolveAlert,
  onClearInspection,
  onSimulateEvent,
  onGetProvisioning,
  onPlayCriticalTestChime,
}) => {
  // Filters
  const [severityFilter, setSeverityFilter] = useState<'all' | SecuritySeverity>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | SecurityAlertStatus>('all');
  const [machineFilter, setMachineFilter] = useState<string>('all');
  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<'all' | '24h' | '7d'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeSubSection, setActiveSubSection] = useState<
    'alerts' | 'machines' | 'settings' | 'audit' | 'hardware_guide'
  >('alerts');

  // Investigation drawer / modal
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [resolveNote, setResolveNote] = useState('');
  const [resolveAlsoClearInspection, setResolveAlsoClearInspection] = useState(false);
  const [assignTarget, setAssignTarget] = useState<string>('ADM-001');
  const [busyAction, setBusyAction] = useState(false);

  // Simulator controls
  const [simMachineId, setSimMachineId] = useState<string>(kiosks[0]?.id || 'K-BLR-01');
  const [simThreatType, setSimThreatType] = useState<SecurityThreatCategory>('enclosure_tamper');
  const [simNote, setSimNote] = useState<string>('');

  // Threshold form
  const [cfgDraft, setCfgDraft] = useState<SecurityMonitorConfig>(config);
  const [savingConfig, setSavingConfig] = useState(false);

  // Sync draft when server config changes externally
  React.useEffect(() => {
    setCfgDraft(config);
  }, [config]);

  // Provisioning modal
  const [provisioningModal, setProvisioningModal] = useState<{
    machineId: string;
    machineName: string;
    location: string;
    ward: string;
    firmwareVersion: string;
    deviceSecret: string;
    telemetryEndpoint: string;
    authMethod: string;
  } | null>(null);

  const selectedAlert = useMemo(
    () => alerts.find((a) => a.id === selectedAlertId) || null,
    [alerts, selectedAlertId]
  );

  // Metrics
  const kpis = useMemo(() => {
    const active = alerts.filter((a) => a.status !== 'resolved');
    return {
      totalMachines: kiosks.length,
      onlineMachines: kiosks.filter((k) => k.online).length,
      offlineMachines: kiosks.filter((k) => !k.online).length,
      activeAlerts: active.length,
      criticalAlerts: active.filter((a) => a.severity === 'critical').length,
      resolvedAlerts: alerts.filter((a) => a.status === 'resolved').length,
      inspectionRequired: kiosks.filter((k) => k.requiresManualInspection || k.remoteControlsRestricted).length,
    };
  }, [kiosks, alerts]);

  const uniqueWards = useMemo(
    () => Array.from(new Set(kiosks.map((k) => k.ward))),
    [kiosks]
  );

  const filteredAlerts = useMemo(() => {
    const now = Date.now();
    return alerts.filter((a) => {
      if (severityFilter !== 'all' && a.severity !== severityFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (machineFilter !== 'all' && a.machineId !== machineFilter) return false;
      if (locationFilter !== 'all' && a.machineWard !== locationFilter) return false;
      if (dateFilter === '24h' && now - new Date(a.detectedAt).getTime() > 24 * 60 * 60 * 1000) return false;
      if (dateFilter === '7d' && now - new Date(a.detectedAt).getTime() > 7 * 24 * 60 * 60 * 1000) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${a.id} ${a.machineId} ${a.machineName} ${a.machineLocation} ${a.title} ${a.description} ${a.evidenceLog}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [alerts, severityFilter, statusFilter, machineFilter, locationFilter, dateFilter, searchQuery]);

  const severityBadge = (sev: SecuritySeverity) => {
    switch (sev) {
      case 'critical':
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-rose-800 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-200">
            <AlertOctagon className="h-3 w-3" />
            Critical
          </span>
        );
      case 'warning':
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-200">
            <AlertTriangle className="h-3 w-3" />
            Warning
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-sky-300 bg-sky-50 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-sky-800 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-200">
            <Info className="h-3 w-3" />
            Info
          </span>
        );
    }
  };

  const statusPill = (status: SecurityAlertStatus) => {
    switch (status) {
      case 'active':
        return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
      case 'acknowledged':
        return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
      case 'investigating':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800';
      case 'resolved':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    }
  };

  const sourceBadge = (source: SecurityAlertRecord['source'], isSimulated: boolean) => {
    if (isSimulated || source === 'simulated_test') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-purple-300 bg-purple-50 px-2 py-0.5 text-[10px] font-bold uppercase text-purple-800 dark:border-purple-800 dark:bg-purple-950/60 dark:text-purple-200">
          <FlaskConical className="h-3 w-3" />
          SIMULATED TEST
        </span>
      );
    }
    if (source === 'hardware_sensor') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
          <Cpu className="h-3 w-3" />
          HARDWARE SENSOR
        </span>
      );
    }
    if (source === 'network_monitor') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200">
          <Radio className="h-3 w-3" />
          NETWORK MONITOR
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
        <ShieldAlert className="h-3 w-3" />
        BACKEND SECURITY
      </span>
    );
  };

  const handleOpenProvisioning = async (machineId: string) => {
    const res = await onGetProvisioning(machineId);
    if (res.success && res.provisioning) {
      setProvisioningModal(res.provisioning);
    } else {
      onShowToast(`⚠️ ${res.error || 'Could not load device credentials'}`);
    }
  };

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard?.writeText(text);
    onShowToast(`Copied ${label} to clipboard`);
  };

  const handleTriggerSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const res = await onSimulateEvent(simMachineId, simThreatType, simNote.trim() || undefined);
      if (res.success) {
        onShowToast(`[SIMULATED TEST] Alert generated for ${simMachineId}`);
        setSimNote('');
      } else {
        onShowToast(`⚠️ ${res.error || 'Simulation failed'}`);
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await onUpdateConfig(cfgDraft);
      if (res.success) {
        onShowToast('Security thresholds & notification preferences saved.');
      } else {
        onShowToast(`⚠️ ${res.error || 'Failed to save security settings'}`);
      }
    } finally {
      setSavingConfig(false);
    }
  };

  const assigneeOptions = [
    { id: 'ADM-001', name: 'Municipal Administrator (Lead)' },
    ...workers.map((w) => ({ id: w.id, name: `${w.name} (${w.role} · ${w.zone})` })),
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-0.5 text-xs font-extrabold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                <ShieldAlert className="h-3.5 w-3.5" />
                Machine Security &amp; Tamper Detection
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
                <Activity className="h-3 w-3" />
                Live SSE Monitoring Active
              </span>
            </div>
            <h2 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-white">
              Connected Machine Threat Telemetry &amp; Access Security
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Monitors real backend auth/access events, unauthorized device connections, and authenticated machine sensor telemetry. Physical sensor events require attached kiosk hardware or explicit Admin test simulation drills.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onPlayCriticalTestChime && (
              <button
                type="button"
                onClick={onPlayCriticalTestChime}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Volume2 className="h-3.5 w-3.5 text-rose-600" />
                <span>Test Alert Sound</span>
              </button>
            )}
          </div>
        </div>

        {/* 7 Security KPI Cards */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          <div className="eco-card rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Machines</div>
            <div className="mt-1 font-mono-num text-xl font-extrabold text-slate-900 dark:text-white">{kpis.totalMachines}</div>
          </div>
          <div className="eco-card rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30">
            <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Online</div>
            <div className="mt-1 font-mono-num text-xl font-extrabold text-emerald-800 dark:text-emerald-200">{kpis.onlineMachines}</div>
          </div>
          <div className="eco-card rounded-xl border border-slate-300 bg-slate-100/70 p-3 dark:border-slate-700 dark:bg-slate-800/70">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Offline</div>
            <div className="mt-1 font-mono-num text-xl font-extrabold text-slate-900 dark:text-white">{kpis.offlineMachines}</div>
          </div>
          <div className="eco-card rounded-xl border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-900/50 dark:bg-amber-950/30">
            <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">Active Alerts</div>
            <div className="mt-1 font-mono-num text-xl font-extrabold text-amber-900 dark:text-amber-200">{kpis.activeAlerts}</div>
          </div>
          <div className="eco-card rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900/50 dark:bg-rose-950/40">
            <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">Critical</div>
            <div className="mt-1 font-mono-num text-xl font-extrabold text-rose-800 dark:text-rose-200">{kpis.criticalAlerts}</div>
          </div>
          <div className="eco-card rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/30">
            <div className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">Inspection Lock</div>
            <div className="mt-1 font-mono-num text-xl font-extrabold text-indigo-800 dark:text-indigo-200">{kpis.inspectionRequired}</div>
          </div>
          <div className="eco-card rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Resolved</div>
            <div className="mt-1 font-mono-num text-xl font-extrabold text-slate-800 dark:text-slate-200">{kpis.resolvedAlerts}</div>
          </div>
        </div>
      </div>

      {/* Honesty / Detection Coverage Callout */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs dark:border-emerald-900/60 dark:bg-emerald-950/20">
          <div className="flex items-center gap-2 font-bold text-emerald-900 dark:text-emerald-200">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>Active Right Now (Software &amp; Network Security)</span>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-emerald-800 dark:text-emerald-300">
            <li>Repeated failed login burst detection &amp; IP lockout alerts</li>
            <li>Unauthorized Admin/Config route access attempts (HTTP 403 logged live)</li>
            <li>Unauthorized machine connection attempts (invalid HMAC / device secret)</li>
            <li>Restricted control protection lockouts &amp; connectivity state transitions</li>
          </ul>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 text-xs dark:border-amber-900/60 dark:bg-amber-950/20">
          <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
            <Cpu className="h-4 w-4 text-amber-600" />
            <span>Physical Sensor Telemetry Readiness (No Fake Sensors)</span>
          </div>
          <p className="mt-2 text-amber-800 dark:text-amber-300">
            Physical enclosure door reed switches, 3-axis vibration/impact accelerometers, and AC power sensors show{' '}
            <strong>Hardware Not Connected</strong> until your kiosk controller posts authenticated readings via{' '}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[10px] dark:bg-amber-900/50">
              POST /api/machines/:id/telemetry
            </code>
            . Use the Simulation Drill below for readiness testing (strictly badged{' '}
            <strong>[SIMULATED TEST]</strong>).
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        {[
          { id: 'alerts', label: `Security Alerts (${kpis.activeAlerts} active)`, icon: <BellRing className="h-3.5 w-3.5" /> },
          { id: 'machines', label: `Machine Status & Sensors (${kiosks.length})`, icon: <Cpu className="h-3.5 w-3.5" /> },
          { id: 'settings', label: 'Thresholds & Notifications', icon: <Settings2 className="h-3.5 w-3.5" /> },
          { id: 'audit', label: `Audit History (${auditLogs.length})`, icon: <FileText className="h-3.5 w-3.5" /> },
          { id: 'hardware_guide', label: 'Hardware Integration & Test Lab', icon: <FlaskConical className="h-3.5 w-3.5" /> },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSubSection(tab.id as any)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              activeSubSection === tab.id
                ? 'bg-slate-900 text-white dark:bg-emerald-600'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* SECTION 1: ALERTS LOG & INVESTIGATION */}
      {activeSubSection === 'alerts' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search alert ID, machine, IP, evidence..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-emerald-600 focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as any)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical Only</option>
              <option value="warning">Warning Only</option>
              <option value="informational">Informational Only</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="acknowledged">Acknowledged</option>
              <option value="investigating">Investigating</option>
              <option value="resolved">Resolved</option>
            </select>

            <select
              value={machineFilter}
              onChange={(e) => setMachineFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">All Machines</option>
              {kiosks.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.id} ({k.location})
                </option>
              ))}
            </select>

            <div className="flex gap-2">
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="w-1/2 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="all">All Wards</option>
                {uniqueWards.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as any)}
                className="w-1/2 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="all">All Dates</option>
                <option value="24h">Last 24h</option>
                <option value="7d">Last 7d</option>
              </select>
            </div>
          </div>

          {/* Alerts List */}
          {filteredAlerts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
              <ShieldCheck className="mx-auto h-10 w-10 text-emerald-500" />
              <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                No Matching Security Alerts
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                All systems matching your current filter are clean. No fabricated incidents are displayed.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`eco-slide-in eco-card rounded-2xl border bg-white p-4 shadow-2xs dark:bg-slate-900 ${
                    alert.severity === 'critical' && alert.status !== 'resolved'
                      ? 'border-rose-300 border-l-4 border-l-rose-600 ring-1 ring-rose-200 dark:border-rose-800 dark:ring-rose-900/40'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {severityBadge(alert.severity)}
                        {sourceBadge(alert.source, alert.isSimulated)}
                        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${statusPill(alert.status)}`}>
                          {alert.status}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {alert.id}
                        </span>
                      </div>

                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        {alert.title}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {alert.description}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>
                          <strong>Machine:</strong> {alert.machineId} — {alert.machineName}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {alert.machineLocation} ({alert.machineWard})
                        </span>
                        <span>
                          <strong>Detected:</strong> {new Date(alert.detectedAt).toLocaleString()}
                        </span>
                        <span>
                          <strong>Machine Status:</strong> {alert.machineStatusSnapshot.toUpperCase()}
                        </span>
                        {alert.assignedToName && (
                          <span className="inline-flex items-center gap-1 font-semibold text-indigo-700 dark:text-indigo-300">
                            <UserCheck className="h-3 w-3" />
                            Assigned: {alert.assignedToName}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-700 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
                        Evidence: {alert.evidenceLog}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {alert.status === 'active' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await onAcknowledgeAlert(alert.id);
                            onShowToast(r.success ? `Acknowledged ${alert.id}` : `⚠️ ${r.error}`);
                          }}
                          className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                        >
                          Acknowledge
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAlertId(alert.id);
                          setAssignTarget(alert.assignedToId || 'ADM-001');
                          setNoteInput('');
                          setResolveNote('');
                        }}
                        className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                      >
                        Investigate &amp; Act
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: MACHINE MONITORING & SENSOR READINESS TABLE */}
      {activeSubSection === 'machines' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-800">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Machine</th>
                  <th className="px-4 py-3">Location &amp; Ward</th>
                  <th className="px-4 py-3">Connectivity</th>
                  <th className="px-4 py-3">Security Status</th>
                  <th className="px-4 py-3">Hardware Sensor Readiness</th>
                  <th className="px-4 py-3">Last Activity</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {kiosks.map((k) => {
                  const secBadge = deriveMachineStatusBadge(k);
                  const secClassName =
                    secBadge.statusKey === 'compromised'
                      ? 'border-rose-300 bg-rose-100 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                      : secBadge.statusKey === 'inspection_required' || secBadge.statusKey === 'warning'
                      ? 'border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                      : secBadge.statusKey === 'offline'
                      ? 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      : 'border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200';
                  const caps = k.sensorCapabilities;
                  return (
                    <tr key={k.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-slate-900 dark:text-white">{k.id}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {k.name || `EcoLoop Kiosk ${k.id}`}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">
                          FW: {k.firmwareVersion || 'v2.4.1-gateway'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">{k.location}</div>
                        <div className="text-[11px] text-slate-500">{k.ward}</div>
                      </td>
                      <td className="px-4 py-3">
                        {k.online ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <Wifi className="h-3 w-3" /> Online
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            <WifiOff className="h-3 w-3" /> Offline
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <InfoPopover
                          ariaLabel={`Security summary for ${k.id}`}
                          content={
                            <div className="space-y-1.5">
                              <div className="font-bold text-slate-900 dark:text-white">Machine Telemetry &amp; Status</div>
                              <div className="flex justify-between"><span className="text-slate-500">Machine ID:</span><span className="font-mono font-bold">{k.id}</span></div>
                              <div className="flex justify-between"><span className="text-slate-500">Connectivity:</span><span className="font-bold">{k.online ? 'ONLINE' : 'OFFLINE'}</span></div>
                              <div className="flex justify-between"><span className="text-slate-500">Active Alerts:</span><span className="font-mono font-bold text-rose-600">{alerts.filter((a) => a.machineId === k.id && a.status !== 'resolved').length}</span></div>
                              <div className="flex justify-between"><span className="text-slate-500">Last Activity:</span><span className="font-mono text-[11px]">{k.lastActivityAt ? new Date(k.lastActivityAt).toLocaleTimeString() : k.lastSync}</span></div>
                            </div>
                          }
                        >
                          <div className="flex cursor-pointer flex-col gap-1">
                            <span className={`inline-flex w-fit items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${secClassName}`}>
                              {secBadge.securityText}
                            </span>
                            {k.remoteControlsRestricted && (
                              <span className="inline-flex w-fit items-center gap-1 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                                <Lock className="h-3 w-3" /> Controls Restricted
                              </span>
                            )}
                          </div>
                        </InfoPopover>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {[
                            { key: 'Door', ok: caps?.enclosureDoorSensor },
                            { key: 'Vibration', ok: caps?.vibrationSensor },
                            { key: 'Impact', ok: caps?.impactSensor },
                            { key: 'Power', ok: caps?.powerMonitor },
                            { key: 'Gateway', ok: caps?.networkHeartbeat !== false },
                            { key: 'HMAC Auth', ok: caps?.deviceAuthRegistered !== false },
                          ].map((s) => (
                            <span
                              key={s.key}
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                s.ok
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                              }`}
                              title={s.ok ? `${s.key}: Active` : `${s.key}: Hardware sensor not connected`}
                            >
                              {s.key}: {s.ok ? 'ON' : 'Not Connected'}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600 dark:text-slate-400">
                        {k.lastActivityAt ? new Date(k.lastActivityAt).toLocaleString() : k.lastSync}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenProvisioning(k.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <KeyRound className="h-3 w-3" />
                            Provisioning
                          </button>
                          {(k.requiresManualInspection || k.remoteControlsRestricted) && (
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await onClearInspection(k.id, 'Cleared after physical inspection');
                                onShowToast(r.success ? `Cleared inspection lock for ${k.id}` : `⚠️ ${r.error}`);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                            >
                              <Unlock className="h-3 w-3" />
                              Clear Inspection
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 3: THRESHOLDS, NOTIFICATIONS & SAFETY POLICIES */}
      {activeSubSection === 'settings' && (
        <form
          onSubmit={handleSaveConfig}
          className="grid gap-6 rounded-2xl border border-slate-200 bg-white p-6 md:grid-cols-2 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Detection Thresholds
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Failed Login Burst Threshold
                </label>
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={cfgDraft.failedLoginThreshold}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, failedLoginThreshold: Number(e.target.value) })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  API Burst Limit / 60s
                </label>
                <input
                  type="number"
                  min={5}
                  max={500}
                  value={cfgDraft.abnormalApiBurstThreshold}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, abnormalApiBurstThreshold: Number(e.target.value) })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Offline Timeout (Minutes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={cfgDraft.offlineTimeoutMinutes}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, offlineTimeoutMinutes: Number(e.target.value) })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Vibration Threshold (G-force)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0.5}
                  max={10}
                  value={cfgDraft.vibrationThresholdG}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, vibrationThresholdG: Number(e.target.value) })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={cfgDraft.autoRestrictControlsOnCritical}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, autoRestrictControlsOnCritical: e.target.checked })}
                />
                <span>Restrict remote controls on confirmed Critical incidents (Safe Mode)</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={cfgDraft.requireManualInspectionClearance}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, requireManualInspectionClearance: e.target.checked })}
                />
                <span>Require manual Admin inspection clearance before restoring controls</span>
              </label>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Alert Notification Preferences
            </h3>
            <div className="space-y-2.5 text-xs">
              <label className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={cfgDraft.enableAudioAlerts}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, enableAudioAlerts: e.target.checked })}
                />
                <span>Play audible alarm chime in Admin Dashboard for real-time Critical alerts</span>
              </label>
              <label className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={cfgDraft.enableEmailDigest}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, enableEmailDigest: e.target.checked })}
                />
                <span>Queue email notifications for Critical/Warning incidents</span>
              </label>
              <input
                type="email"
                value={cfgDraft.alertEmailRecipient}
                onChange={(e) => setCfgDraft({ ...cfgDraft, alertEmailRecipient: e.target.value })}
                placeholder="security@ecoloop.gov.in"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <label className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={cfgDraft.enableSmsCritical}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, enableSmsCritical: e.target.checked })}
                />
                <span>Send SMS escalation preference for Critical physical/security breaches</span>
              </label>
              <input
                type="text"
                value={cfgDraft.alertSmsRecipient}
                onChange={(e) => setCfgDraft({ ...cfgDraft, alertSmsRecipient: e.target.value })}
                placeholder="+91 98450 00001"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingConfig}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2E7D32] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-800 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{savingConfig ? 'Saving...' : 'Save Security Configuration'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* SECTION 4: IMMUTABLE SECURITY AUDIT HISTORY */}
      {activeSubSection === 'audit' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Immutable Security &amp; Investigation Audit Trail
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Logs cannot be permanently deleted. Every detection, assignment, note, resolution, and inspection clearance is preserved with timestamps.
          </p>
          <div className="mt-4 max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {auditLogs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">No security audit events recorded yet.</div>
            ) : (
              auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col gap-1 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white dark:bg-slate-700">
                        {log.action}
                      </span>
                      {log.machineId && (
                        <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                          {log.machineId}
                        </span>
                      )}
                      <span className="text-slate-500">by {log.actorName}</span>
                    </div>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">{log.details}</p>
                  </div>
                  <div className="shrink-0 font-mono text-[11px] text-slate-500">
                    {new Date(log.createdAt).toLocaleString()}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SECTION 5: HARDWARE SENSOR INTEGRATION & TEST LAB */}
      {activeSubSection === 'hardware_guide' && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Simulator Card */}
          <form
            onSubmit={handleTriggerSimulation}
            className="rounded-2xl border border-purple-200 bg-purple-50/40 p-5 dark:border-purple-900/60 dark:bg-purple-950/20"
          >
            <div className="flex items-center gap-2 text-purple-900 dark:text-purple-200">
              <FlaskConical className="h-5 w-5" />
              <h3 className="font-display text-base font-bold">
                Admin Test Simulation Mode ([SIMULATED TEST])
              </h3>
            </div>
            <p className="mt-1 text-xs text-purple-800 dark:text-purple-300">
              Trigger clearly-labeled simulated incidents to test real-time SSE alerts, notification delivery, sound chimes, and control restriction workflows without faking physical sensor connections.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Target Machine
                </label>
                <select
                  value={simMachineId}
                  onChange={(e) => setSimMachineId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {kiosks.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.id} — {k.location}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Simulated Threat Event
                </label>
                <select
                  value={simThreatType}
                  onChange={(e) => setSimThreatType(e.target.value as SecurityThreatCategory)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="enclosure_tamper">Enclosure Tamper / Unexpected Door Open</option>
                  <option value="abnormal_vibration">Sudden Abnormal Vibration</option>
                  <option value="physical_impact">Physical Damage / High-G Impact</option>
                  <option value="power_disconnect">Unexpected Power Disconnection</option>
                  <option value="unauthorized_relocation">Unauthorized Movement / Relocation</option>
                  <option value="firmware_mismatch">Unexpected Firmware Checksum Change</option>
                  <option value="unauthorized_device_connection">Unauthorized Device Connection</option>
                  <option value="authorized_maintenance">Authorized Maintenance Drill (Info)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Optional Drill Notes
                </label>
                <input
                  type="text"
                  value={simNote}
                  onChange={(e) => setSimNote(e.target.value)}
                  placeholder="e.g. Monthly municipal readiness drill"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={busyAction}
                className="inline-flex items-center gap-2 rounded-xl bg-purple-700 px-4 py-2 text-xs font-bold text-white hover:bg-purple-800 disabled:opacity-50"
              >
                <FlaskConical className="h-4 w-4" />
                <span>Run Labeled Security Simulation</span>
              </button>
            </div>
          </form>

          {/* Hardware Guide Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Modular Sensor &amp; Controller Connection Architecture
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Each kiosk controller (ESP32 / Raspberry Pi / Industrial PLC) connects securely to EcoLoop using per-machine HMAC credentials:
            </p>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-xs text-slate-700 dark:text-slate-300">
              <li>
                Open <strong>Machine Status &amp; Sensors → Provisioning</strong> for the target machine to copy its{' '}
                <code>x-ecoloop-device-secret</code> (or HMAC-SHA256 signing key).
              </li>
              <li>
                Declare physically wired sensors on initial controller handshake inside{' '}
                <code>sensorCapabilities</code> (e.g., <code>enclosureDoorSensor: true</code>,{' '}
                <code>vibrationSensor: true</code>, <code>impactSensor: true</code>, <code>powerMonitor: true</code>).
              </li>
              <li>
                Send signed telemetry JSON to <code>POST /api/machines/:id/telemetry</code> when thresholds trip or heartbeats update.
              </li>
              <li>
                Unwired sensors stay flagged <strong>Not Connected</strong> and physical claims without attached hardware are safely rejected with <code>400 SENSOR_UNAVAILABLE</code>.
              </li>
            </ol>
          </div>
        </div>
      )}

      {/* INVESTIGATION MODAL */}
      {selectedAlert && (
        <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="eco-modal-panel max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {severityBadge(selectedAlert.severity)}
                  {sourceBadge(selectedAlert.source, selectedAlert.isSimulated)}
                  <span className="font-mono text-xs text-slate-500">{selectedAlert.id}</span>
                </div>
                <h3 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                  {selectedAlert.title}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedAlert.machineId} · {selectedAlert.machineName} ({selectedAlert.machineLocation})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAlertId(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                <p className="font-semibold text-slate-800 dark:text-slate-200">{selectedAlert.description}</p>
                <p className="mt-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                  Evidence: {selectedAlert.evidenceLog}
                </p>
              </div>

              {/* Assign Investigator */}
              {selectedAlert.status !== 'resolved' && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <label className="block font-bold text-slate-700 dark:text-slate-300">
                      Assign Investigator
                    </label>
                    <select
                      value={assignTarget}
                      onChange={(e) => setAssignTarget(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      {assigneeOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>{opt.name}</option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={async () => {
                      const picked = assigneeOptions.find((o) => o.id === assignTarget);
                      const r = await onAssignAlert(
                        selectedAlert.id,
                        assignTarget,
                        picked?.name || assignTarget
                      );
                      onShowToast(r.success ? `Assigned investigator to ${selectedAlert.id}` : `⚠️ ${r.error}`);
                    }}
                    className="rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white hover:bg-indigo-700"
                  >
                    Assign
                  </button>
                </div>
              )}

              {/* Investigation Notes Log */}
              <div>
                <div className="font-bold text-slate-700 dark:text-slate-300">
                  Investigation Notes ({selectedAlert.investigationNotes.length})
                </div>
                <div className="mt-2 max-h-40 space-y-2 overflow-y-auto">
                  {selectedAlert.investigationNotes.length === 0 ? (
                    <div className="text-slate-400">No investigation notes recorded yet.</div>
                  ) : (
                    selectedAlert.investigationNotes.map((n) => (
                      <div key={n.id} className="rounded-lg border border-slate-200 p-2 dark:border-slate-800">
                        <div className="flex justify-between text-[10px] text-slate-500">
                          <span className="font-bold">{n.authorName} · {n.action.toUpperCase()}</span>
                          <span>{new Date(n.createdAt).toLocaleString()}</span>
                        </div>
                        <p className="mt-0.5 text-slate-700 dark:text-slate-300">{n.note}</p>
                      </div>
                    ))
                  )}
                </div>

                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Add inspection finding or audit comment..."
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={!noteInput.trim()}
                    onClick={async () => {
                      const r = await onAddNote(selectedAlert.id, noteInput.trim());
                      if (r.success) {
                        setNoteInput('');
                        onShowToast('Investigation note appended.');
                      } else {
                        onShowToast(`⚠️ ${r.error}`);
                      }
                    }}
                    className="rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    Add Note
                  </button>
                </div>
              </div>

              {/* Resolve Section */}
              {selectedAlert.status !== 'resolved' && (
                <div className="space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="font-bold text-slate-700 dark:text-slate-300">Resolve Incident</div>
                  <input
                    type="text"
                    value={resolveNote}
                    onChange={(e) => setResolveNote(e.target.value)}
                    placeholder="Resolution summary (e.g. Enclosure resealed, hardware verified clean)..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={resolveAlsoClearInspection}
                      onChange={(e) => setResolveAlsoClearInspection(e.target.checked)}
                    />
                    <span>Clear manual inspection lock &amp; re-enable remote kiosk controls</span>
                  </label>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await onResolveAlert(
                          selectedAlert.id,
                          resolveNote.trim() || undefined,
                          resolveAlsoClearInspection
                        );
                        if (r.success) {
                          onShowToast(`Resolved ${selectedAlert.id}`);
                          setSelectedAlertId(null);
                        } else {
                          onShowToast(`⚠️ ${r.error}`);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-700"
                    >
                      <ClipboardCheck className="h-4 w-4" />
                      Mark Incident Resolved
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DEVICE PROVISIONING MODAL */}
      {provisioningModal && (
        <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="eco-modal-panel w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Machine Provisioning: {provisioningModal.machineId}
                </h3>
                <p className="text-xs text-slate-500">
                  {provisioningModal.machineName} · {provisioningModal.location}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProvisioningModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <div className="font-bold text-slate-700 dark:text-slate-300">Telemetry Endpoint</div>
                <div className="mt-1 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono dark:border-slate-800 dark:bg-slate-800">
                  <span>POST {provisioningModal.telemetryEndpoint}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(provisioningModal.telemetryEndpoint, 'endpoint')}
                    className="text-indigo-600 hover:underline"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <div className="font-bold text-slate-700 dark:text-slate-300">
                  Provisioned Device Secret (<code>x-ecoloop-device-secret</code>)
                </div>
                <div className="mt-1 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono break-all dark:border-slate-800 dark:bg-slate-800">
                  <span className="pr-2">{provisioningModal.deviceSecret}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(provisioningModal.deviceSecret, 'device secret')}
                    className="shrink-0 text-indigo-600 hover:underline"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <div className="font-bold text-slate-700 dark:text-slate-300">Example Authenticated Hardware Event</div>
                <pre className="mt-1 overflow-x-auto rounded-xl bg-slate-900 p-3 font-mono text-[11px] text-emerald-300">
{`curl -X POST http://localhost:3000${provisioningModal.telemetryEndpoint} \\
  -H "Content-Type: application/json" \\
  -H "x-ecoloop-device-secret: ${provisioningModal.deviceSecret}" \\
  -d '{"sensorCapabilities":{"enclosureDoorSensor":true,"vibrationSensor":true},"enclosureOpen":true}'`}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

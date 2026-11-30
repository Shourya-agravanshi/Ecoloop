import type {
  KioskRecord,
  MachineSecurityStatus,
  MachineSensorCapabilities,
  SecurityMonitorConfig,
  SecuritySeverity,
  SecurityThreatCategory,
} from '../types.js';

export const DEFAULT_SENSOR_CAPABILITIES: MachineSensorCapabilities = {
  enclosureDoorSensor: false,
  vibrationSensor: false,
  impactSensor: false,
  powerMonitor: false,
  networkHeartbeat: true,
  deviceAuthRegistered: true,
  controllerLogs: true,
};

export const DEFAULT_SECURITY_CONFIG: SecurityMonitorConfig = {
  failedLoginThreshold: 3,
  abnormalApiBurstThreshold: 12,
  offlineTimeoutMinutes: 10,
  vibrationThresholdG: 2.5,
  enableAudioAlerts: true,
  enableEmailDigest: false,
  enableSmsCritical: false,
  alertEmailRecipient: 'security-ops@ecoloop.indiranagar.gov.in',
  alertSmsRecipient: '+91 98000 00001',
  autoRestrictControlsOnCritical: true,
  requireManualInspectionClearance: true,
};

export interface ThreatMetadata {
  label: string;
  defaultSeverity: SecuritySeverity;
  requiredSensor?: keyof MachineSensorCapabilities;
  requiresHardware: boolean;
}

export const THREAT_CATALOG: Record<SecurityThreatCategory, ThreatMetadata> = {
  enclosure_tamper: {
    label: 'Enclosure Tamper / Unauthorized Opening',
    defaultSeverity: 'critical',
    requiredSensor: 'enclosureDoorSensor',
    requiresHardware: true,
  },
  abnormal_vibration: {
    label: 'Sudden Abnormal Vibration',
    defaultSeverity: 'warning',
    requiredSensor: 'vibrationSensor',
    requiresHardware: true,
  },
  physical_impact: {
    label: 'Physical Damage / High-G Impact',
    defaultSeverity: 'critical',
    requiredSensor: 'impactSensor',
    requiresHardware: true,
  },
  unauthorized_relocation: {
    label: 'Unauthorized Relocation / Movement',
    defaultSeverity: 'critical',
    requiredSensor: 'vibrationSensor',
    requiresHardware: true,
  },
  power_disconnect: {
    label: 'Unexpected Power Disconnection',
    defaultSeverity: 'critical',
    requiredSensor: 'powerMonitor',
    requiresHardware: true,
  },
  sensor_tamper: {
    label: 'Sensor Signal / Wiring Tampering',
    defaultSeverity: 'critical',
    requiredSensor: 'controllerLogs',
    requiresHardware: true,
  },
  unusual_shutdown: {
    label: 'Unusual Machine Shutdown / Restart',
    defaultSeverity: 'warning',
    requiredSensor: 'powerMonitor',
    requiresHardware: true,
  },
  failed_auth_burst: {
    label: 'Multiple Failed Authentication Attempts',
    defaultSeverity: 'warning',
    requiresHardware: false,
  },
  unauthorized_access: {
    label: 'Unauthorized Access Attempt',
    defaultSeverity: 'critical',
    requiresHardware: false,
  },
  suspicious_api_traffic: {
    label: 'Suspicious / Abnormal API Traffic Burst',
    defaultSeverity: 'warning',
    requiresHardware: false,
  },
  unauthorized_config_change: {
    label: 'Unauthorized Configuration Change Attempt',
    defaultSeverity: 'critical',
    requiresHardware: false,
  },
  firmware_mismatch: {
    label: 'Unexpected Firmware / Checksum Change',
    defaultSeverity: 'critical',
    requiredSensor: 'controllerLogs',
    requiresHardware: false,
  },
  unauthorized_device_connection: {
    label: 'Unauthorized Machine Connection Attempt',
    defaultSeverity: 'critical',
    requiresHardware: false,
  },
  restricted_control_attempt: {
    label: 'Restricted Machine Control Attempt',
    defaultSeverity: 'critical',
    requiresHardware: false,
  },
  machine_offline: {
    label: 'Machine Connection Lost (Offline)',
    defaultSeverity: 'informational',
    requiresHardware: false,
  },
  machine_reconnected: {
    label: 'Machine Reconnected Online',
    defaultSeverity: 'informational',
    requiresHardware: false,
  },
  authorized_maintenance: {
    label: 'Authorized Maintenance Activity',
    defaultSeverity: 'informational',
    requiresHardware: false,
  },
};

export function enrichKioskSecurityDefaults(kiosk: KioskRecord, nowIso: string): KioskRecord {
  const numId = kiosk.id.replace('K-BLR-', 'EC-1');
  return {
    ...kiosk,
    name: kiosk.name || `Smart Recycling Machine #${numId}`,
    lastActivityAt: kiosk.lastActivityAt || nowIso,
    securityStatus:
      kiosk.securityStatus || (!kiosk.online ? 'offline' : 'normal'),
    remoteControlsRestricted: Boolean(kiosk.remoteControlsRestricted),
    requiresManualInspection: Boolean(kiosk.requiresManualInspection),
    firmwareVersion: kiosk.firmwareVersion || 'v2.4.1-ward14',
    sensorCapabilities: {
      ...DEFAULT_SENSOR_CAPABILITIES,
      ...(kiosk.sensorCapabilities || {}),
    },
  };
}

export function deriveMachineStatusBadge(kiosk: KioskRecord): {
  statusText: string;
  securityText: string;
  statusKey: MachineSecurityStatus;
} {
  if (!kiosk.online) {
    return {
      statusText: 'Offline',
      securityText: kiosk.requiresManualInspection ? 'Offline · Inspection Required' : 'Offline',
      statusKey: 'offline',
    };
  }
  if (kiosk.securityStatus === 'compromised') {
    return {
      statusText: 'Compromised',
      securityText: 'Investigation Required',
      statusKey: 'compromised',
    };
  }
  if (kiosk.securityStatus === 'inspection_required' || kiosk.requiresManualInspection) {
    return {
      statusText: 'Inspection Req.',
      securityText: 'Investigation Required',
      statusKey: 'inspection_required',
    };
  }
  if (kiosk.securityStatus === 'warning') {
    return {
      statusText: 'Warning',
      securityText: 'Monitor Closely',
      statusKey: 'warning',
    };
  }
  return {
    statusText: 'Online',
    securityText: 'Normal',
    statusKey: 'normal',
  };
}

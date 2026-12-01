import {BatteryTelemetry} from '../types/assistant';

interface NativeAndroidBridge {
  getDeviceCapabilities?: () => string;
  getBatteryInfo?: () => string;
  setFlashlight?: (enabled: boolean) => boolean;
  openApp?: (packageName: string) => boolean;
  openSettingsScreen?: (screen: string) => boolean;
  openDialer?: (phoneNumber: string) => boolean;
  setNativeAlarm?: (hour: number, minute: number, label: string) => boolean;
}

interface BatteryManagerWeb {
  level: number;
  charging: boolean;
}

declare global {
  interface Window {
    EVSpidyAndroid?: NativeAndroidBridge;
  }
}

let activeTorchTrack: MediaStreamTrack | null = null;
let torchOnState = false;
let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isNativeAndroidShell(): boolean {
  return typeof window !== 'undefined' && Boolean(window.EVSpidyAndroid);
}

export async function readBatteryTelemetry(): Promise<BatteryTelemetry> {
  if (typeof window !== 'undefined' && window.EVSpidyAndroid?.getBatteryInfo) {
    try {
      const parsed = JSON.parse(window.EVSpidyAndroid.getBatteryInfo());
      return {
        level: typeof parsed.level === 'number' ? parsed.level : null,
        charging: typeof parsed.charging === 'boolean' ? parsed.charging : null,
        supported: true,
      };
    } catch {
      // Fall through to Web Battery API
    }
  }

  const nav = navigator as Navigator & {getBattery?: () => Promise<BatteryManagerWeb>};
  if (typeof nav.getBattery === 'function') {
    try {
      const bm = await nav.getBattery();
      return {
        level: bm.level,
        charging: bm.charging,
        supported: true,
      };
    } catch {
      return {level: null, charging: null, supported: false};
    }
  }

  return {level: null, charging: null, supported: false};
}

export async function toggleDeviceFlashlight(
  desiredState: 'on' | 'off' | 'toggle'
): Promise<{success: boolean; isOn: boolean; message: string}> {
  const targetOn = desiredState === 'toggle' ? !torchOnState : desiredState === 'on';

  if (typeof window !== 'undefined' && window.EVSpidyAndroid?.setFlashlight) {
    const ok = window.EVSpidyAndroid.setFlashlight(targetOn);
    if (ok) {
      torchOnState = targetOn;
      return {
        success: true,
        isOn: torchOnState,
        message: `Android flashlight turned ${torchOnState ? 'on' : 'off'}.`,
      };
    }
  }

  if (!targetOn) {
    if (activeTorchTrack) {
      try {
        await activeTorchTrack.applyConstraints({advanced: [{torch: false} as MediaTrackConstraintSet]});
      } catch {
        // Ignore constraint release error
      }
      activeTorchTrack.stop();
      activeTorchTrack = null;
    }
    torchOnState = false;
    return {success: true, isOn: false, message: 'Flashlight turned off.'};
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    return {
      success: false,
      isOn: false,
      message: 'Hardware flashlight control is not supported in this browser environment.',
    };
  }

  try {
    if (!activeTorchTrack) {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {facingMode: 'environment'},
      });
      activeTorchTrack = stream.getVideoTracks()[0] ?? null;
    }

    if (!activeTorchTrack) {
      return {success: false, isOn: false, message: 'No rear camera torch found on this device.'};
    }

    const capabilities = activeTorchTrack.getCapabilities?.() as MediaTrackCapabilities & {torch?: boolean};
    if (capabilities && !capabilities.torch) {
      activeTorchTrack.stop();
      activeTorchTrack = null;
      return {
        success: false,
        isOn: false,
        message: 'This device camera does not expose a hardware torch constraint.',
      };
    }

    await activeTorchTrack.applyConstraints({advanced: [{torch: true} as MediaTrackConstraintSet]});
    torchOnState = true;
    return {success: true, isOn: true, message: 'Device flashlight turned on.'};
  } catch (err) {
    if (activeTorchTrack) {
      activeTorchTrack.stop();
      activeTorchTrack = null;
    }
    const reason = err instanceof Error ? err.message : 'Camera torch permission unavailable';
    return {
      success: false,
      isOn: false,
      message: `Unable to activate flashlight: ${reason}`,
    };
  }
}

const APP_MAP: Record<string, {packageName: string; webUrl: string; label: string}> = {
  youtube: {packageName: 'com.google.android.youtube', webUrl: 'https://www.youtube.com', label: 'YouTube'},
  chrome: {packageName: 'com.android.chrome', webUrl: 'https://www.google.com', label: 'Google Chrome'},
  whatsapp: {packageName: 'com.whatsapp', webUrl: 'https://web.whatsapp.com', label: 'WhatsApp'},
  settings: {packageName: 'com.android.settings', webUrl: '', label: 'Android Settings'},
  maps: {packageName: 'com.google.android.apps.maps', webUrl: 'https://maps.google.com', label: 'Google Maps'},
  gmail: {packageName: 'com.google.android.gm', webUrl: 'https://mail.google.com', label: 'Gmail'},
  spotify: {packageName: 'com.spotify.music', webUrl: 'https://open.spotify.com', label: 'Spotify'},
  calendar: {packageName: 'com.google.android.calendar', webUrl: 'https://calendar.google.com', label: 'Calendar'},
};

export function validateSafeExternalUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function launchAppOrUrl(params: {appName: string; url?: string; screen?: string}): {
  success: boolean;
  message: string;
  launchedUrl?: string;
} {
  if (params.url) {
    const safeUrl = validateSafeExternalUrl(params.url);
    if (!safeUrl) {
      return {success: false, message: 'Blocked unsafe URL protocol. Only http/https links are permitted.'};
    }
    const link = document.createElement('a');
    link.href = safeUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
    return {success: true, message: `Opened website ${safeUrl}.`, launchedUrl: safeUrl};
  }

  const normalized = params.appName.trim().toLowerCase();
  const mapped = APP_MAP[normalized];

  if (normalized === 'settings' || params.screen) {
    if (window.EVSpidyAndroid?.openSettingsScreen) {
      const ok = window.EVSpidyAndroid.openSettingsScreen(params.screen || 'settings');
      if (ok) {
        return {success: true, message: `Opened Android ${params.screen || 'Device'} Settings.`};
      }
    }
    return {
      success: false,
      message:
        'Browser security prevents web apps from opening system Android Settings directly. Open EV-SPIDY in the Android APK shell for native Settings navigation.',
    };
  }

  if (mapped) {
    if (window.EVSpidyAndroid?.openApp) {
      const ok = window.EVSpidyAndroid.openApp(mapped.packageName);
      if (ok) {
        return {success: true, message: `Launched ${mapped.label} on Android.`};
      }
    }
    if (mapped.webUrl) {
      const link = document.createElement('a');
      link.href = mapped.webUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.click();
      return {success: true, message: `Opened ${mapped.label} (${mapped.webUrl}).`, launchedUrl: mapped.webUrl};
    }
  }

  return {
    success: false,
    message: `Could not launch "${params.appName}" directly from the browser. Package launch requires the Android APK shell.`,
  };
}

export function triggerDialer(phoneNumber: string): {success: boolean; message: string} {
  const cleaned = phoneNumber.replace(/[^\d+]/g, '');
  if (!cleaned) {
    return {success: false, message: 'Invalid phone number provided.'};
  }
  if (window.EVSpidyAndroid?.openDialer) {
    const ok = window.EVSpidyAndroid.openDialer(cleaned);
    if (ok) return {success: true, message: `Opened Android phone dialer for ${phoneNumber}.`};
  }
  const link = document.createElement('a');
  link.href = `tel:${cleaned}`;
  link.click();
  return {success: true, message: `Opened device dialer for ${phoneNumber}.`};
}

export function triggerMessageComposer(params: {
  platform: 'sms' | 'whatsapp';
  phoneNumber?: string;
  message: string;
}): {success: boolean; message: string} {
  const cleaned = (params.phoneNumber || '').replace(/[^\d+]/g, '');
  const encodedMsg = encodeURIComponent(params.message);

  if (params.platform === 'whatsapp') {
    const waUrl = cleaned
      ? `https://wa.me/${cleaned.replace('+', '')}?text=${encodedMsg}`
      : `https://wa.me/?text=${encodedMsg}`;
    const link = document.createElement('a');
    link.href = waUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
    return {success: true, message: 'Opened WhatsApp with your reviewed message ready to send.'};
  }

  const smsHref = cleaned ? `sms:${cleaned}?body=${encodedMsg}` : `sms:?body=${encodedMsg}`;
  const link = document.createElement('a');
  link.href = smsHref;
  link.click();
  return {success: true, message: 'Opened SMS composer with your reviewed message.'};
}

export function playAlarmChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  [0, 0.28, 0.56].forEach((offset) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now + offset);
    osc.frequency.exponentialRampToValueAtTime(1174.66, now + offset + 0.14);
    gain.gain.setValueAtTime(0.001, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.18, now + offset + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.25);
  });
}

// Built-in ambient synthesizer player so play_music works cleanly even offline without external audio files
let ambientNodes: {osc1: OscillatorNode; osc2: OscillatorNode; gain: GainNode} | null = null;

export const AMBIENT_TRACKS = [
  {title: 'Crimson Horizon (Focus Synth)', artist: 'EV-SPIDY Audio Core', freq1: 110, freq2: 164.81},
  {title: 'Orbital Midnight (Deep Flow)', artist: 'EV-SPIDY Audio Core', freq1: 98, freq2: 146.83},
  {title: 'Obsidian Pulse (Chill Wave)', artist: 'EV-SPIDY Audio Core', freq1: 130.81, freq2: 196.0},
];

export function startAmbientMusic(trackIndex: number): void {
  stopAmbientMusic();
  const ctx = getAudioContext();
  if (!ctx) return;
  const track = AMBIENT_TRACKS[trackIndex % AMBIENT_TRACKS.length];
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc1.type = 'triangle';
  osc2.type = 'sine';
  osc1.frequency.value = track.freq1;
  osc2.frequency.value = track.freq2;

  filter.type = 'lowpass';
  filter.frequency.value = 420;

  gain.gain.setValueAtTime(0.001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.8);

  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc1.start();
  osc2.start();
  ambientNodes = {osc1, osc2, gain};
}

export function stopAmbientMusic(): void {
  if (!ambientNodes) return;
  try {
    ambientNodes.osc1.stop();
    ambientNodes.osc2.stop();
    ambientNodes.gain.disconnect();
  } catch {
    // Ignore stop errors
  }
  ambientNodes = null;
}

export async function sendBrowserNotification(title: string, body: string): Promise<void> {
  if (typeof Notification === 'undefined') return;
  if (Notification.permission === 'granted') {
    new Notification(title, {body, icon: '/pwa-192x192.png'});
  }
}

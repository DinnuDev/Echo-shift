/** What this browser exposes. "available" means the API exists; only real data proves that the hardware does. */
export function detectCapabilities(w = globalThis) {
  const n = w.navigator ?? {}, secure = w.isSecureContext !== false;
  const embedded = !!w.__ECHO_ASSETS; // the single-page preview runs in a frame that never grants sensors
  const blocked = (f) => { if (embedded) return true; try { const p = w.document?.featurePolicy ?? w.document?.permissionsPolicy; return p?.allowsFeature ? !p.allowsFeature(f) : false; } catch { return false; } };
  const has = (k) => typeof w[k] === 'function' || typeof w[k] === 'object' && w[k] !== null;
  const media = !!n.mediaDevices?.getUserMedia, touch = (n.maxTouchPoints ?? 0) > 0;
  const s = (ok, feature) => (!ok ? 'unsupported' : !secure ? 'insecure' : feature && blocked(feature) ? 'blocked' : 'available');
  return {
    motion: s(has('DeviceMotionEvent') && has('DeviceOrientationEvent'), 'gyroscope'),
    motionNeedsPermission: typeof w.DeviceMotionEvent?.requestPermission === 'function' || typeof w.DeviceOrientationEvent?.requestPermission === 'function',
    microphone: s(media && (has('AudioContext') || has('webkitAudioContext')), 'microphone'),
    camera: s(media, 'camera'),
    vibration: typeof n.vibrate === 'function' ? (touch ? 'available' : 'no-hardware') : 'unsupported',
    touch: touch ? 'active' : 'unsupported',
    finePointer: !!w.matchMedia?.('(any-pointer: fine)')?.matches,
    storage: w.indexedDB ? 'active' : 'unsupported',
  };
}
export const STATUS_TEXT = {
  unsupported: 'Not offered by this browser', insecure: 'Needs a secure (https) page', blocked: 'Blocked by the page this game is embedded in', available: 'Ready to turn on',
  requesting: 'Waiting for your answer', active: 'Working', denied: 'Permission declined. You can allow it in your browser’s site settings', 'no-hardware': 'No sensor data arrived, so it looks like this device has none',
  interrupted: 'Paused by the system. It will reconnect by itself', off: 'Switched off',
};

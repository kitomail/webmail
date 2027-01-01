import { debug } from '@/lib/debug';
import { withBasePath } from '@/lib/browser-navigation';

export type NotificationSoundChoice = 'default' | 'cheerful' | 'involved' | 'swift' | 'relax';

// 'default' is the beep. It was the default sound until Involved replaced
// it, and keeps its id so stored and synced choices still match.
export const NOTIFICATION_SOUNDS: { id: NotificationSoundChoice; file?: string }[] = [
  { id: 'default' },
  { id: 'cheerful', file: '/notification/cheerful-527.mp3' },
  { id: 'involved', file: '/notification/involved-notification.mp3' },
  { id: 'swift', file: '/notification/notification-tone-swift-gesture.mp3' },
  { id: 'relax', file: '/notification/relax-message-tone.mp3' },
];

function playBeep() {
  const audioContext = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  const oscillator = audioContext.createOscillator();
  const gainNode = audioContext.createGain();

  oscillator.connect(gainNode);
  gainNode.connect(audioContext.destination);

  oscillator.frequency.value = 800;
  oscillator.type = 'sine';

  // Longer, enveloped tone. A 150 ms blip was easy to miss on Bluetooth
  // outputs, whose audio path can take 100-200 ms to wake up and route - by
  // the time sound reached the headphones the blip was already over. The
  // fade in/out also avoids click artifacts.
  const now = audioContext.currentTime;
  const duration = 0.45;
  const peak = 0.12;
  gainNode.gain.setValueAtTime(0.0001, now);
  gainNode.gain.exponentialRampToValueAtTime(peak, now + 0.04);
  gainNode.gain.setValueAtTime(peak, now + duration - 0.08);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  oscillator.start(now);
  oscillator.stop(now + duration + 0.02);
  oscillator.onended = () => audioContext.close();
}

// kitomail: the sound files play through Web Audio, as the beep does, not
// through an <audio> element. iOS shows any <audio> playback as a player on
// the lock screen, titled with the page (the mailbox address); Web Audio it
// does not.
const decoded = new Map<string, Promise<AudioBuffer>>();

function playFile(file: string) {
  // Prefix with the deployment base path (e.g. /webmail); a raw "/notification/
  // x.mp3" 404s under a subpath, which made playFile fall back to the beep for
  // every choice.
  const url = withBasePath(file);
  const Context = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) { playBeep(); return; }
  const audioContext = new Context();
  let buffer = decoded.get(url);
  if (!buffer) {
    buffer = fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.arrayBuffer();
      })
      .then((data) => audioContext.decodeAudioData(data));
    decoded.set(url, buffer);
    buffer.catch(() => decoded.delete(url));
  }
  buffer
    .then((audio) => {
      const source = audioContext.createBufferSource();
      const gainNode = audioContext.createGain();
      gainNode.gain.value = 0.3;
      source.buffer = audio;
      source.connect(gainNode);
      gainNode.connect(audioContext.destination);
      source.onended = () => { void audioContext.close(); };
      void audioContext.resume?.();
      source.start();
    })
    .catch((e) => {
      void audioContext.close();
      debug.log('push', 'Could not play audio file, falling back to beep:', e);
      playBeep();
    });
}

export function playNotificationSound(sound?: NotificationSoundChoice) {
  try {
    const choice = sound ?? 'involved';
    const entry = NOTIFICATION_SOUNDS.find((s) => s.id === choice);

    if (entry?.file) {
      playFile(entry.file);
    } else {
      playBeep();
    }
  } catch (e) {
    debug.log('push', 'Could not play notification sound:', e);
  }
}

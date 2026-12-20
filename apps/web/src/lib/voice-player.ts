/** 0.1 s of silence. Played inside the user's tap so the browser allows the spoken messages that follow. */
const SILENCE = (() => {
  const samples = 800;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i);
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, "data");
  view.setUint32(40, samples, true);
  bytes.fill(128, 44);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:audio/wav;base64,${btoa(binary)}`;
})();

export interface Player {
  unlock(): Promise<void>;
  /** Resolves when the clip has finished playing. */
  play(url: string): Promise<void>;
  stop(): void;
}

/** One audio element, reused for every clip, so a single tap unlocks sound for the whole session. */
export class VoicePlayer implements Player {
  private readonly audio: HTMLAudioElement;

  constructor(audio: HTMLAudioElement = document.createElement("audio")) {
    this.audio = audio;
    this.audio.preload = "auto";
  }

  unlock(): Promise<void> {
    this.audio.src = SILENCE;
    return Promise.resolve(this.audio.play()).then(
      () => undefined,
      () => undefined,
    );
  }

  play(url: string): Promise<void> {
    const audio = this.audio;
    return new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        audio.removeEventListener("ended", onEnded);
        audio.removeEventListener("error", onError);
      };
      const onEnded = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error("The message could not be played."));
      };
      audio.addEventListener("ended", onEnded);
      audio.addEventListener("error", onError);
      audio.src = url;
      Promise.resolve(audio.play()).catch(onError);
    });
  }

  stop(): void {
    this.audio.pause();
  }
}

/** Keeps the screen on while the driver phone is in use; returns a function that lets it sleep again. */
export async function keepScreenOn(): Promise<() => void> {
  let sentinel: WakeLockSentinel | null = null;
  const request = async () => {
    try {
      sentinel = (await navigator.wakeLock?.request("screen")) ?? null;
    } catch {
      sentinel = null;
    }
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") void request();
  };
  await request();
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    document.removeEventListener("visibilitychange", onVisible);
    void sentinel?.release();
  };
}

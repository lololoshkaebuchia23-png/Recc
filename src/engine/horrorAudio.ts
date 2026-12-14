import { IntroSoundCue } from '../game/introStory';
import { AudioSettings, DEFAULT_AUDIO_SETTINGS, StalkerPhase } from '../game/types';

// Zero-latency trimmed user horror recordings & menu audio in /public/assets/audio/
const PROXIMITY_DREAD_AUDIO_URL = '/assets/audio/user_proximity.ogg';
const JUMPSCARE_SCREAMER_AUDIO_URL = '/assets/audio/user_screamer.ogg';
const INTRO_CLOCK_AUDIO_URL = '/assets/audio/user_intro_clock.ogg';
const DOOR_CREAK_AUDIO_URL = '/assets/audio/user_door_creak.ogg';
const STALKER_RUN_AUDIO_URL = '/assets/audio/user_stalker_run.ogg';
const HALLUCINATION_VANISH_AUDIO_URL = '/assets/audio/user_hallucination_vanish.ogg';
const MENU_AMBIENT_AUDIO_URL = '/assets/audio/menu_ambient.ogg';
const MENU_UI_CLICK_AUDIO_URL = '/assets/audio/menu_ui_click.ogg';

export function computeChaseAudioGain(distanceMeters: number): number {
  if (!Number.isFinite(distanceMeters) || distanceMeters >= 28) return 0;
  const clamped = Math.max(0, distanceMeters);
  const prox = Math.max(0, Math.min(1, 1 - clamped / 28));
  return 0.03 + prox * prox * 0.94;
}

// Real downloaded & sample-accurate trimmed CC0 audio recordings in /public/assets/audio/
const SFX_URLS = {
  drone: '/assets/audio/drone.ogg',
  heartbeat: '/assets/audio/heartbeat.ogg',
  playerStep: '/assets/audio/player_step.ogg',
  stalkerStep: '/assets/audio/stalker_step.ogg',
  stalkerAlert: '/assets/audio/stalker_alert.ogg',
  stalkerSnarl: '/assets/audio/stalker_snarl.ogg',
  ventPound: '/assets/audio/vent_pound.ogg',
  lockerScrape: '/assets/audio/locker_scrape.ogg',
  cutscenePulse: '/assets/audio/cutscene_pulse.ogg',
  jumpscareImpact: '/assets/audio/jumpscare_impact.ogg',
  ambushSting: '/assets/audio/ambush_sting.ogg',
  flashlightClick: '/assets/audio/flashlight_click.ogg',
  dynamoCrank: '/assets/audio/dynamo_crank.ogg',
  pickupMetal: '/assets/audio/pickup_metal.ogg',
  pickupItem: '/assets/audio/pickup_item.ogg',
  keyJingle: '/assets/audio/key_jingle.ogg',
  crateOpen: '/assets/audio/crate_open.ogg',
  lockerClank: '/assets/audio/locker_clank.ogg',
  lockedClack: '/assets/audio/locked_clack.ogg',
  lockUnlock: '/assets/audio/lock_unlock.ogg',
  safeOpen: '/assets/audio/safe_open.ogg',
  breakerSpark: '/assets/audio/breaker_spark.ogg',
  breakerAlarm: '/assets/audio/breaker_alarm.ogg',
  paperRustle: '/assets/audio/paper_rustle.ogg',
  keypadBeep: '/assets/audio/keypad_beep.ogg',
  keypadOk: '/assets/audio/keypad_ok.ogg',
  keypadErr: '/assets/audio/keypad_err.ogg',
  ventCrawl: '/assets/audio/vent_crawl.ogg',
  breathGasp: '/assets/audio/breath_gasp.ogg',
  glassBreak: '/assets/audio/glass_break.ogg',
  tvStatic: '/assets/audio/tv_static.ogg',
  radioBurst: '/assets/audio/radio_burst.ogg',
  eatCrunch: '/assets/audio/eat_crunch.ogg',
  canOpen: '/assets/audio/can_open.ogg',
  tapeInsert: '/assets/audio/tape_insert.ogg',
  tapeDeck: '/assets/audio/tape_deck.ogg',
  waterDrip: '/assets/audio/water_drip.ogg',
  pipeCreak: '/assets/audio/pipe_creak.ogg',
  escapeChord: '/assets/audio/escape_chord.ogg',
} as const;

type SfxKey = keyof typeof SFX_URLS;

interface PlayClipOptions {
  bus?: 'ambient' | 'sfx' | 'monster' | 'stalkerSpatial';
  gain?: number;
  rate?: number;
  maxDuration?: number;
  lowpassHz?: number;
  highpassHz?: number;
}

// Pre-fetch raw audio files in background so AudioContext decode happens with zero network lag
const RAW_AUDIO_PROMISES = new Map<string, Promise<ArrayBuffer | null>>();
function prefetchAudioBytes(url: string): Promise<ArrayBuffer | null> {
  if (typeof fetch !== 'function') return Promise.resolve(null);
  let p = RAW_AUDIO_PROMISES.get(url);
  if (!p) {
    p = fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);
    RAW_AUDIO_PROMISES.set(url, p);
  }
  return p;
}

/**
 * 100% Real Sample-Driven Horror Audio Engine.
 * Zero procedural oscillators or synthetic noise — plays only authentic decoded audio recordings
 * (trimmed user recordings + CC0 recordings in /public/assets/audio/).
 */
export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientBusGain: GainNode | null = null;
  private sfxBusGain: GainNode | null = null;
  private monsterBusGain: GainNode | null = null;

  private droneGain: GainNode | null = null;
  private droneSource: AudioBufferSourceNode | null = null;
  private stalkerPanner: PannerNode | null = null;
  private stalkerGain: GainNode | null = null;
  private stalkerRunGain: GainNode | null = null;

  // Decoded real audio buffers
  private proximityBuffer: AudioBuffer | null = null;
  private screamerBuffer: AudioBuffer | null = null;
  private introClockBuffer: AudioBuffer | null = null;
  private doorCreakBuffer: AudioBuffer | null = null;
  private stalkerRunBuffer: AudioBuffer | null = null;
  private hallucinationVanishBuffer: AudioBuffer | null = null;
  private menuAmbientBuffer: AudioBuffer | null = null;
  private menuUiClickBuffer: AudioBuffer | null = null;
  private sfxBuffers = new Map<SfxKey, AudioBuffer>();

  // Lightweight HTMLAudio fallbacks when buffers are still decoding on initial frame
  private proximityFallback: HTMLAudioElement | null = null;
  private screamerFallback: HTMLAudioElement | null = null;
  private introClockFallback: HTMLAudioElement | null = null;
  private doorCreakFallback: HTMLAudioElement | null = null;
  private stalkerRunFallback: HTMLAudioElement | null = null;
  private hallucinationVanishFallback: HTMLAudioElement | null = null;
  private menuAmbientFallback: HTMLAudioElement | null = null;
  private menuUiClickFallback: HTMLAudioElement | null = null;

  private activeProximityNode: AudioBufferSourceNode | null = null;
  private activeScreamerNode: AudioBufferSourceNode | null = null;
  private activeIntroClockNode: AudioBufferSourceNode | null = null;
  private activeMenuAmbientNode: AudioBufferSourceNode | null = null;
  private activeStalkerRunNode: AudioBufferSourceNode | null = null;
  private stalkerRunActive = false;

  private settings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };
  private muted = false;
  private paused = false;
  private initialized = false;

  private introMusicActive = false;
  private introMusicGain: GainNode | null = null;
  private introClockUsingFallback = false;
  private introTenseDrop = false;

  private menuAmbientActive = false;
  private menuAmbientGain: GainNode | null = null;
  private menuAmbientUsingFallback = false;
  private lastMenuUiSoundAtMs = -1000;

  constructor() {
    if (typeof window !== 'undefined') {
      // Warm up critical UI & gameplay audio fetches immediately on app boot
      void prefetchAudioBytes(MENU_AMBIENT_AUDIO_URL);
      void prefetchAudioBytes(MENU_UI_CLICK_AUDIO_URL);
      void prefetchAudioBytes(INTRO_CLOCK_AUDIO_URL);
      void prefetchAudioBytes(PROXIMITY_DREAD_AUDIO_URL);
      void prefetchAudioBytes(JUMPSCARE_SCREAMER_AUDIO_URL);
      void prefetchAudioBytes(DOOR_CREAK_AUDIO_URL);
      void prefetchAudioBytes(STALKER_RUN_AUDIO_URL);
      void prefetchAudioBytes(HALLUCINATION_VANISH_AUDIO_URL);
      for (const url of Object.values(SFX_URLS)) {
        void prefetchAudioBytes(url);
      }
      if (typeof Audio !== 'undefined') {
        try {
          this.menuAmbientFallback = new Audio(MENU_AMBIENT_AUDIO_URL);
          this.menuAmbientFallback.preload = 'auto';
          this.menuAmbientFallback.loop = true;

          this.menuUiClickFallback = new Audio(MENU_UI_CLICK_AUDIO_URL);
          this.menuUiClickFallback.preload = 'auto';
        } catch {
          // Ignore in headless environments
        }
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public applyAudioSettings(next: AudioSettings): void {
    this.settings = {
      master: Math.max(0, Math.min(1, next.master)),
      ambient: Math.max(0, Math.min(1, next.ambient)),
      sfx: Math.max(0, Math.min(1, next.sfx)),
      monster: Math.max(0, Math.min(1, next.monster)),
    };
    this.syncGains();
  }

  private syncGains(): void {
    const activeMaster = this.muted || this.paused ? 0 : this.settings.master;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(activeMaster, now, 0.04);
      }
      if (this.ambientBusGain) {
        this.ambientBusGain.gain.setTargetAtTime(this.settings.ambient, now, 0.04);
      }
      if (this.sfxBusGain) {
        this.sfxBusGain.gain.setTargetAtTime(this.settings.sfx, now, 0.04);
      }
      if (this.monsterBusGain) {
        this.monsterBusGain.gain.setTargetAtTime(this.settings.monster, now, 0.04);
      }
      if (this.droneGain) {
        if (this.menuAmbientActive || this.introMusicActive) {
          this.droneGain.gain.setTargetAtTime(0, now, 0.06);
        }
      }
    }
    const monsterEff = Math.max(0, Math.min(1, this.settings.master * this.settings.monster));
    if (this.proximityFallback) {
      this.proximityFallback.muted = this.muted;
      this.proximityFallback.volume = monsterEff * 0.88;
    }
    if (this.screamerFallback) {
      this.screamerFallback.muted = this.muted;
      this.screamerFallback.volume = Math.min(1, monsterEff);
    }
    const ambientEff = Math.max(0, Math.min(1, this.settings.master * this.settings.ambient));
    if (this.introClockFallback) {
      this.introClockFallback.muted = this.muted || this.paused;
      this.introClockFallback.volume = Math.min(1, ambientEff * (this.introTenseDrop ? 0.65 : 0.95));
    }
    if (this.menuAmbientFallback) {
      this.menuAmbientFallback.muted = this.muted;
      this.menuAmbientFallback.volume = Math.min(1, ambientEff * 0.78);
    }
    const sfxEff = Math.max(0, Math.min(1, this.settings.master * this.settings.sfx));
    if (this.doorCreakFallback) {
      this.doorCreakFallback.muted = this.muted || this.paused;
      this.doorCreakFallback.volume = Math.min(1, sfxEff * 0.9);
    }
    if (this.stalkerRunFallback) {
      this.stalkerRunFallback.muted = this.muted || this.paused;
      if (this.muted || this.paused) {
        this.stalkerRunFallback.pause();
      }
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncGains();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.syncGains();
    if (paused && this.proximityFallback) {
      this.proximityFallback.pause();
    }
    if (paused) {
      this.stopStalkerRunningSound();
    }
    if (this.introClockFallback && this.introMusicActive && this.introClockUsingFallback) {
      if (paused) {
        this.introClockFallback.pause();
      } else {
        void this.introClockFallback.play().catch(() => {});
      }
    }
  }

  private async loadExternalBuffers(ctx: AudioContext): Promise<void> {
    const fetchDecode = async (url: string): Promise<AudioBuffer | null> => {
      try {
        const raw = await prefetchAudioBytes(url);
        if (!raw) return null;
        return await ctx.decodeAudioData(raw.slice(0));
      } catch {
        return null;
      }
    };

    const userPromise = Promise.all([
      fetchDecode(PROXIMITY_DREAD_AUDIO_URL),
      fetchDecode(JUMPSCARE_SCREAMER_AUDIO_URL),
      fetchDecode(INTRO_CLOCK_AUDIO_URL),
      fetchDecode(DOOR_CREAK_AUDIO_URL),
      fetchDecode(STALKER_RUN_AUDIO_URL),
      fetchDecode(HALLUCINATION_VANISH_AUDIO_URL),
      fetchDecode(MENU_AMBIENT_AUDIO_URL),
      fetchDecode(MENU_UI_CLICK_AUDIO_URL),
    ]);

    const sfxEntries = Object.entries(SFX_URLS) as [SfxKey, string][];
    const sfxPromise = Promise.all(
      sfxEntries.map(async ([key, url]) => [key, await fetchDecode(url)] as const)
    );

    const [[prox, scream, clock, doorCreak, stalkerRun, halVanish, menuAmb, menuUi], decodedSfx] =
      await Promise.all([userPromise, sfxPromise]);

    if (prox) this.proximityBuffer = prox;
    if (scream) this.screamerBuffer = scream;
    if (clock) this.introClockBuffer = clock;
    if (doorCreak) this.doorCreakBuffer = doorCreak;
    if (stalkerRun) this.stalkerRunBuffer = stalkerRun;
    if (halVanish) this.hallucinationVanishBuffer = halVanish;
    if (menuAmb) this.menuAmbientBuffer = menuAmb;
    if (menuUi) this.menuUiClickBuffer = menuUi;

    for (const [key, buf] of decodedSfx) {
      if (buf) this.sfxBuffers.set(key, buf);
    }

    // Start ambient subterranean drone loop once decoded (stays silent on title/cutscene)
    this.startDroneLoop();

    // Seamlessly promote menu ambient from HTMLAudio fallback (or unstarted pending state) to WebAudio loop
    if (this.menuAmbientActive && !this.activeMenuAmbientNode && this.menuAmbientBuffer) {
      this.startMenuAmbientWebAudio();
    }
  }

  private startDroneLoop(): void {
    if (!this.ctx || !this.droneGain || this.droneSource) return;
    const buf = this.sfxBuffers.get('drone');
    if (!buf) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = 0.88;
      src.connect(this.droneGain);
      src.start();
      this.droneSource = src;
      if (this.menuAmbientActive || this.introMusicActive) {
        this.droneGain.gain.setValueAtTime(0, this.ctx.currentTime);
      }
    } catch {
      // Ignore if context disposed
    }
  }

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      this.proximityFallback = new Audio(PROXIMITY_DREAD_AUDIO_URL);
      this.proximityFallback.preload = 'auto';

      this.screamerFallback = new Audio(JUMPSCARE_SCREAMER_AUDIO_URL);
      this.screamerFallback.preload = 'auto';

      this.introClockFallback = new Audio(INTRO_CLOCK_AUDIO_URL);
      this.introClockFallback.preload = 'auto';
      this.introClockFallback.loop = true;

      this.doorCreakFallback = new Audio(DOOR_CREAK_AUDIO_URL);
      this.doorCreakFallback.preload = 'auto';

      this.stalkerRunFallback = new Audio(STALKER_RUN_AUDIO_URL);
      this.stalkerRunFallback.preload = 'auto';
      this.stalkerRunFallback.loop = true;

      this.hallucinationVanishFallback = new Audio(HALLUCINATION_VANISH_AUDIO_URL);
      this.hallucinationVanishFallback.preload = 'auto';

      if (!this.menuAmbientFallback) {
        this.menuAmbientFallback = new Audio(MENU_AMBIENT_AUDIO_URL);
        this.menuAmbientFallback.preload = 'auto';
        this.menuAmbientFallback.loop = true;
      }
      if (!this.menuUiClickFallback) {
        this.menuUiClickFallback = new Audio(MENU_UI_CLICK_AUDIO_URL);
        this.menuUiClickFallback.preload = 'auto';
      }
    } catch {
      // Ignore in headless environments
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      this.syncGains();
      return;
    }

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.settings.master;
      master.connect(ctx.destination);
      this.masterGain = master;

      const ambientBus = ctx.createGain();
      ambientBus.gain.value = this.settings.ambient;
      ambientBus.connect(master);
      this.ambientBusGain = ambientBus;

      const sfxBus = ctx.createGain();
      sfxBus.gain.value = this.settings.sfx;
      sfxBus.connect(master);
      this.sfxBusGain = sfxBus;

      const monsterBus = ctx.createGain();
      monsterBus.gain.value = this.settings.monster;
      monsterBus.connect(master);
      this.monsterBusGain = monsterBus;

      // Ambient drone bus (real decoded ambient drone recording, filtered low & warm)
      const droneGain = ctx.createGain();
      droneGain.gain.value = this.menuAmbientActive || this.introMusicActive ? 0 : 0.16;
      const droneLP = ctx.createBiquadFilter();
      droneLP.type = 'lowpass';
      droneLP.frequency.value = 340;
      droneLP.Q.value = 0.6;
      droneGain.connect(droneLP);
      droneLP.connect(ambientBus);
      this.droneGain = droneGain;

      // 3D HRTF Spatial Monster Panner (linear rolloff drops cleanly to 0 beyond 14m — zero distant thumps!)
      const panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'linear';
      panner.refDistance = 1.6;
      panner.maxDistance = 14.0;
      panner.rolloffFactor = 1.0;

      const stalkerGain = ctx.createGain();
      stalkerGain.gain.value = 1.0;
      panner.connect(stalkerGain);
      stalkerGain.connect(monsterBus);
      this.stalkerPanner = panner;
      this.stalkerGain = stalkerGain;

      const runGain = ctx.createGain();
      runGain.gain.value = 0.0;
      runGain.connect(monsterBus);
      this.stalkerRunGain = runGain;

      void this.loadExternalBuffers(ctx);

      this.initialized = true;
      this.syncGains();
    } catch {
      // Headless / WebAudio blocked
    }
  }

  private getTargetBus(bus: PlayClipOptions['bus']): AudioNode | null {
    if (bus === 'ambient') return this.ambientBusGain ?? this.masterGain;
    if (bus === 'monster') return this.monsterBusGain ?? this.masterGain;
    if (bus === 'stalkerSpatial') return this.stalkerPanner ?? this.monsterBusGain ?? this.masterGain;
    return this.sfxBusGain ?? this.masterGain;
  }

  private playClip(key: SfxKey, opts: PlayClipOptions = {}): void {
    if (this.muted) return;
    if (!this.ctx) {
      if (opts.bus !== 'stalkerSpatial') {
        this.playHtmlFallback(key, opts.gain ?? 0.55);
      }
      return;
    }
    const buf = this.sfxBuffers.get(key);
    if (!buf) {
      if (opts.bus !== 'stalkerSpatial') {
        this.playHtmlFallback(key, opts.gain ?? 0.55);
      }
      return;
    }
    const dest = this.getTargetBus(opts.bus ?? 'sfx');
    if (!dest) return;

    try {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = opts.rate ?? 1.0;

      const g = this.ctx.createGain();
      g.gain.value = opts.gain ?? 0.65;

      let tailNode: AudioNode = src;
      if (opts.highpassHz) {
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = opts.highpassHz;
        tailNode.connect(hp);
        tailNode = hp;
      }
      if (opts.lowpassHz) {
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = opts.lowpassHz;
        tailNode.connect(lp);
        tailNode = lp;
      }

      tailNode.connect(g);
      g.connect(dest);

      if (opts.maxDuration && opts.maxDuration > 0 && opts.maxDuration < buf.duration) {
        src.start(0, 0, opts.maxDuration);
      } else {
        src.start();
      }
    } catch {
      // Ignore single-shot playback errors
    }
  }

  private playHtmlFallback(key: SfxKey, gain: number): void {
    if (this.muted || typeof Audio === 'undefined') return;
    try {
      const a = new Audio(SFX_URLS[key]);
      a.volume = Math.max(0, Math.min(1, gain * this.settings.master * this.settings.sfx));
      void a.play().catch(() => {});
    } catch {
      // Ignore
    }
  }

  public playProximityDreadCue(): void {
    if (this.muted || this.paused) return;
    if (this.ctx && this.monsterBusGain && this.proximityBuffer) {
      try {
        if (this.activeProximityNode) {
          this.activeProximityNode.stop();
          this.activeProximityNode.disconnect();
        }
      } catch {
        // Ignore already stopped
      }
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = this.proximityBuffer;
        const g = this.ctx.createGain();
        g.gain.value = 0.85;
        src.connect(g);
        g.connect(this.monsterBusGain);
        src.onended = () => {
          if (this.activeProximityNode === src) this.activeProximityNode = null;
        };
        src.start();
        this.activeProximityNode = src;
        return;
      } catch {
        // Fall through to HTMLAudio
      }
    }
    if (this.proximityFallback) {
      try {
        this.proximityFallback.muted = this.muted;
        this.proximityFallback.volume = Math.min(
          1,
          this.settings.master * this.settings.monster * 0.88
        );
        this.proximityFallback.currentTime = 0;
        void this.proximityFallback.play().catch(() => {});
      } catch {
        // Ignore
      }
    }
  }

  public playJumpscareScreamer(): void {
    if (this.muted) return;
    this.stopIntroMusic(true);

    if (this.ctx && this.monsterBusGain) {
      try {
        if (this.activeProximityNode) {
          this.activeProximityNode.stop();
          this.activeProximityNode.disconnect();
          this.activeProximityNode = null;
        }
        if (this.activeScreamerNode) {
          this.activeScreamerNode.stop();
          this.activeScreamerNode.disconnect();
        }
      } catch {
        // Ignore
      }

      // Layer user-supplied screamer MP3 with real visceral horror impact recording (zero oscillators)
      this.playClip('jumpscareImpact', { bus: 'monster', gain: 0.92, rate: 1.02 });

      if (this.screamerBuffer) {
        try {
          const src = this.ctx.createBufferSource();
          src.buffer = this.screamerBuffer;
          const g = this.ctx.createGain();
          g.gain.value = 1.0;
          src.connect(g);
          g.connect(this.monsterBusGain);
          src.onended = () => {
            if (this.activeScreamerNode === src) this.activeScreamerNode = null;
          };
          src.start();
          this.activeScreamerNode = src;
          return;
        } catch {
          // Fall through
        }
      }
    }

    if (this.screamerFallback) {
      try {
        this.screamerFallback.muted = this.muted;
        this.screamerFallback.volume = Math.min(1, this.settings.master * this.settings.monster);
        this.screamerFallback.currentTime = 0;
        void this.screamerFallback.play().catch(() => {});
      } catch {
        // Ignore
      }
    }
  }

  public playVentPound(): void {
    this.playClip('ventPound', {
      bus: 'stalkerSpatial',
      gain: 0.88,
      rate: 0.92 + Math.random() * 0.14,
    });
  }

  public playLockerScrape(): void {
    this.playClip('lockerScrape', {
      bus: 'stalkerSpatial',
      gain: 0.72,
      rate: 0.9 + Math.random() * 0.18,
    });
  }

  public updateSpatialAndAtmosphere(
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerYaw: number,
    stalkerX: number,
    stalkerY: number,
    stalkerZ: number,
    dread: number,
    chasing: boolean
  ): void {
    if (!this.ctx || !this.stalkerPanner) return;
    const now = this.ctx.currentTime;
    const listener = this.ctx.listener;

    if (listener.positionX) {
      listener.positionX.setValueAtTime(playerX, now);
      listener.positionY.setValueAtTime(playerY, now);
      listener.positionZ.setValueAtTime(playerZ, now);
      listener.forwardX.setValueAtTime(-Math.sin(playerYaw), now);
      listener.forwardY.setValueAtTime(0, now);
      listener.forwardZ.setValueAtTime(-Math.cos(playerYaw), now);
      listener.upX.setValueAtTime(0, now);
      listener.upY.setValueAtTime(1, now);
      listener.upZ.setValueAtTime(0, now);
    }

    this.stalkerPanner.positionX.setValueAtTime(stalkerX, now);
    this.stalkerPanner.positionY.setValueAtTime(stalkerY, now);
    this.stalkerPanner.positionZ.setValueAtTime(stalkerZ, now);

    if (this.droneGain) {
      const duckFactor = Math.max(0.0, 1.0 - dread * 1.35);
      const targetDrone = 0.14 * duckFactor;
      this.droneGain.gain.setTargetAtTime(targetDrone, now, 0.2);
    }
    void dt;
    void chasing;
  }

  public playCutscenePulse(heavy = false): void {
    this.playClip(heavy ? 'cutscenePulse' : 'heartbeat', {
      bus: 'ambient',
      gain: heavy ? 0.56 : 0.42,
      rate: heavy ? 0.85 : 0.94,
    });
  }

  private startMenuAmbientWebAudio(): void {
    if (!this.ctx || !this.ambientBusGain || !this.menuAmbientBuffer || this.activeMenuAmbientNode) {
      return;
    }
    try {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      if (this.menuAmbientFallback && !this.menuAmbientFallback.paused) {
        this.menuAmbientFallback.pause();
        this.menuAmbientFallback.currentTime = 0;
      }
      this.menuAmbientUsingFallback = false;

      const now = this.ctx.currentTime;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.68, now + 0.55);
      g.connect(this.ambientBusGain);

      const src = this.ctx.createBufferSource();
      src.buffer = this.menuAmbientBuffer;
      src.loop = true;
      src.connect(g);
      src.start();

      this.menuAmbientGain = g;
      this.activeMenuAmbientNode = src;
      if (this.droneGain) {
        this.droneGain.gain.setTargetAtTime(0, now, 0.08);
      }
    } catch {
      // Ignore if context disposed
    }
  }

  public startMenuAmbient(): void {
    this.menuAmbientActive = true;
    this.stopIntroMusic(true);

    if (this.ctx && this.ambientBusGain && this.menuAmbientBuffer) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.startMenuAmbientWebAudio();
      return;
    }

    if (this.menuAmbientFallback && this.menuAmbientFallback.paused) {
      try {
        this.menuAmbientUsingFallback = true;
        this.menuAmbientFallback.muted = this.muted;
        this.menuAmbientFallback.volume = Math.min(1, this.settings.master * this.settings.ambient * 0.78);
        void this.menuAmbientFallback.play().catch(() => {
          this.menuAmbientUsingFallback = false;
        });
      } catch {
        this.menuAmbientUsingFallback = false;
      }
    }
  }

  public stopMenuAmbient(immediate = false): void {
    if (!this.menuAmbientActive && !this.activeMenuAmbientNode && !this.menuAmbientUsingFallback) {
      return;
    }
    this.menuAmbientActive = false;
    this.menuAmbientUsingFallback = false;

    if (this.menuAmbientFallback) {
      try {
        this.menuAmbientFallback.pause();
        this.menuAmbientFallback.currentTime = 0;
      } catch {
        // Ignore
      }
    }

    const src = this.activeMenuAmbientNode;
    const g = this.menuAmbientGain;
    this.activeMenuAmbientNode = null;
    this.menuAmbientGain = null;

    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.droneGain && !this.introMusicActive) {
      this.droneGain.gain.setTargetAtTime(0.14, now, 0.45);
    }
    if (!src || !g) return;
    try {
      const fadeSec = immediate ? 0.08 : 0.5;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(Math.max(0.001, g.gain.value), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
      src.stop(now + fadeSec + 0.05);
    } catch {
      // Ignore
    }
  }

  public playMenuUiSound(): void {
    if (this.muted) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastMenuUiSoundAtMs < 55) return;
    this.lastMenuUiSoundAtMs = nowMs;

    this.unlock();
    if (this.menuAmbientActive) {
      this.startMenuAmbient();
    }

    if (this.ctx && this.sfxBusGain && this.menuUiClickBuffer) {
      try {
        if (this.ctx.state === 'suspended') {
          void this.ctx.resume().catch(() => {});
        }
        const src = this.ctx.createBufferSource();
        src.buffer = this.menuUiClickBuffer;
        const g = this.ctx.createGain();
        g.gain.value = 0.36;
        src.connect(g);
        g.connect(this.sfxBusGain);
        src.start();
        return;
      } catch {
        // Fall through to HTMLAudio fallback
      }
    }

    if (this.menuUiClickFallback) {
      try {
        const clone = this.menuUiClickFallback.cloneNode() as HTMLAudioElement;
        clone.volume = Math.min(1, Math.max(0.06, this.settings.master * this.settings.sfx * 0.38));
        void clone.play().catch(() => {});
      } catch {
        // Ignore
      }
    }
  }

  public startIntroMusic(): void {
    if (this.introMusicActive) return;
    this.stopMenuAmbient(true);
    this.introMusicActive = true;
    this.introTenseDrop = false;

    if (!this.ctx || !this.ambientBusGain) {
      this.unlock();
    }

    if (this.ctx && this.ambientBusGain && this.introClockBuffer) {
      try {
        if (this.ctx.state === 'suspended') {
          void this.ctx.resume().catch(() => {});
        }
        const now = this.ctx.currentTime;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.74, now + 0.5);
        g.connect(this.ambientBusGain);

        const src = this.ctx.createBufferSource();
        src.buffer = this.introClockBuffer;
        src.loop = true;
        src.connect(g);
        src.start();

        this.introMusicGain = g;
        this.activeIntroClockNode = src;
        this.introClockUsingFallback = false;
        return;
      } catch {
        // Fall through to HTMLAudio fallback
      }
    }

    if (this.introClockFallback) {
      try {
        this.introClockUsingFallback = true;
        this.introClockFallback.muted = this.muted || this.paused;
        this.introClockFallback.volume = Math.min(1, this.settings.master * this.settings.ambient * 0.95);
        this.introClockFallback.currentTime = 0;
        void this.introClockFallback.play().catch(() => {});
      } catch {
        // Ignore
      }
    }
  }

  public setIntroTenseDrop(active: boolean): void {
    this.introTenseDrop = active;
    if (this.ctx && this.introMusicGain) {
      const now = this.ctx.currentTime;
      this.introMusicGain.gain.setTargetAtTime(active ? 0.48 : 0.74, now, 0.25);
    }
    if (this.introClockFallback && this.introClockUsingFallback) {
      this.introClockFallback.volume = Math.min(
        1,
        this.settings.master * this.settings.ambient * (active ? 0.65 : 0.95)
      );
    }
  }

  public stopIntroMusic(immediate = false): void {
    if (!this.introMusicActive && !this.activeIntroClockNode) return;
    this.introMusicActive = false;
    this.introTenseDrop = false;

    if (this.introClockFallback) {
      try {
        this.introClockFallback.pause();
        this.introClockFallback.currentTime = 0;
      } catch {
        // Ignore
      }
    }
    this.introClockUsingFallback = false;

    const src = this.activeIntroClockNode;
    const g = this.introMusicGain;
    this.activeIntroClockNode = null;
    this.introMusicGain = null;

    if (!this.ctx || !src || !g) return;
    try {
      const now = this.ctx.currentTime;
      const fadeSec = immediate ? 0.08 : 0.65;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(Math.max(0.001, g.gain.value), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
      src.stop(now + fadeSec + 0.05);
    } catch {
      // Ignore
    }
  }

  public playIntroSceneCue(cue: IntroSoundCue): void {
    if (this.muted || !cue) return;
    if (cue === 'click') {
      this.playClip('keypadBeep', { bus: 'sfx', gain: 0.28, rate: 0.88 });
    } else if (cue === 'silence') {
      this.setIntroTenseDrop(true);
    }
  }

  // Heartbeat loop intentionally removed to eliminate repetitive low-end kick thumps in gameplay

  public playPlayerFootstep(sprint: boolean, crouch: boolean): void {
    const rate = sprint ? 1.18 + Math.random() * 0.1 : crouch ? 0.82 : 0.96 + Math.random() * 0.08;
    const gain = crouch ? 0.16 : sprint ? 0.48 : 0.3;
    this.playClip('playerStep', {
      bus: 'sfx',
      gain,
      rate,
      lowpassHz: crouch ? 850 : sprint ? 2200 : 1400,
    });
  }

  public isStalkerRunningAudioReady(): boolean {
    return Boolean(this.stalkerRunBuffer || this.stalkerRunFallback);
  }

  public updateStalkerRunningSound(
    active: boolean,
    distanceMeters: number,
    rateScale = 1.0,
    paused = false
  ): void {
    const targetGain = computeChaseAudioGain(distanceMeters);
    if (paused || this.muted || !active || targetGain <= 0.001) {
      this.stopStalkerRunningSound();
      return;
    }

    if (this.ctx && this.stalkerRunGain && this.stalkerRunBuffer) {
      if (!this.stalkerRunActive || !this.activeStalkerRunNode) {
        try {
          if (this.ctx.state === 'suspended') {
            void this.ctx.resume().catch(() => {});
          }
          const src = this.ctx.createBufferSource();
          src.buffer = this.stalkerRunBuffer;
          src.loop = true;
          src.playbackRate.value = rateScale;
          src.connect(this.stalkerRunGain);
          src.start();
          this.activeStalkerRunNode = src;
          this.stalkerRunActive = true;
        } catch {
          // Ignore
        }
      } else if (this.activeStalkerRunNode) {
        this.activeStalkerRunNode.playbackRate.setTargetAtTime(rateScale, this.ctx.currentTime, 0.1);
      }
      this.stalkerRunGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.08);
      return;
    }

    if (this.stalkerRunFallback) {
      try {
        this.stalkerRunFallback.muted = this.muted;
        this.stalkerRunFallback.playbackRate = rateScale;
        this.stalkerRunFallback.volume = Math.min(
          1,
          targetGain * this.settings.master * this.settings.monster
        );
        if (this.stalkerRunFallback.paused) {
          void this.stalkerRunFallback.play().catch(() => {});
        }
        this.stalkerRunActive = true;
      } catch {
        // Ignore
      }
    }
  }

  public stopStalkerRunningSound(): void {
    if (!this.stalkerRunActive && !this.activeStalkerRunNode) return;
    this.stalkerRunActive = false;

    if (this.stalkerRunFallback && !this.stalkerRunFallback.paused) {
      try {
        this.stalkerRunFallback.pause();
        this.stalkerRunFallback.currentTime = 0;
      } catch {
        // Ignore
      }
    }

    if (this.ctx && this.stalkerRunGain) {
      this.stalkerRunGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
    const src = this.activeStalkerRunNode;
    this.activeStalkerRunNode = null;
    if (src) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore
      }
    }
  }

  public playStalkerFootstep(hunting: boolean, crawling = false, distanceMeters = 5): void {
    if (distanceMeters > 13.5) return;
    const prox = Math.max(0, Math.min(1, 1 - distanceMeters / 13.5));
    const atten = prox * prox;
    if (atten < 0.03) return;
    if (crawling) {
      this.playClip('ventCrawl', {
        bus: 'stalkerSpatial',
        gain: (hunting ? 0.68 : 0.46) * atten,
        rate: 0.88 + Math.random() * 0.22,
        highpassHz: 240,
      });
      return;
    }
    this.playClip('stalkerStep', {
      bus: 'stalkerSpatial',
      gain: (hunting ? 0.78 : 0.52) * atten,
      rate: hunting ? 1.04 + Math.random() * 0.1 : 0.88 + Math.random() * 0.1,
      highpassHz: 220,
    });
  }

  public playStalkerAlert(_phase: StalkerPhase): void {
    // Intentionally silent: player requested removing the monster spot/notice sound
  }

  public playHallucinationVanish(): void {
    if (this.muted || this.paused) return;
    if (this.ctx && this.monsterBusGain && this.hallucinationVanishBuffer) {
      try {
        if (this.ctx.state === 'suspended') {
          void this.ctx.resume().catch(() => {});
        }
        const src = this.ctx.createBufferSource();
        src.buffer = this.hallucinationVanishBuffer;
        const g = this.ctx.createGain();
        g.gain.value = 0.92;
        src.connect(g);
        g.connect(this.monsterBusGain);
        src.start();
        return;
      } catch {
        // Fall through to HTMLAudio fallback
      }
    }
    if (this.hallucinationVanishFallback) {
      try {
        this.hallucinationVanishFallback.muted = this.muted;
        this.hallucinationVanishFallback.volume = Math.min(
          1,
          Math.max(0.15, this.settings.master * this.settings.monster * 0.95)
        );
        this.hallucinationVanishFallback.currentTime = 0;
        void this.hallucinationVanishFallback.play().catch(() => {});
      } catch {
        // Ignore
      }
    }
  }

  public playFlashlightClick(on: boolean): void {
    this.playClip('flashlightClick', {
      bus: 'sfx',
      gain: 0.62,
      rate: on ? 1.08 : 0.92,
    });
  }

  public playBatteryPickup(): void {
    this.playClip('pickupMetal', { bus: 'sfx', gain: 0.65, rate: 1.08 });
  }

  public playDynamoCrank(): void {
    this.playClip('dynamoCrank', {
      bus: 'sfx',
      gain: 0.62,
      rate: 0.96 + Math.random() * 0.12,
    });
  }

  public playDoorCreak(): void {
    if (this.muted) return;
    if (this.ctx && this.sfxBusGain && this.doorCreakBuffer) {
      try {
        if (this.ctx.state === 'suspended') {
          void this.ctx.resume().catch(() => {});
        }
        const src = this.ctx.createBufferSource();
        src.buffer = this.doorCreakBuffer;
        src.playbackRate.value = 0.94 + Math.random() * 0.12;
        const g = this.ctx.createGain();
        g.gain.value = 0.85;
        src.connect(g);
        g.connect(this.sfxBusGain);
        src.start();
        return;
      } catch {
        // Fall through to HTMLAudio fallback
      }
    }
    if (this.doorCreakFallback) {
      try {
        this.doorCreakFallback.muted = this.muted;
        this.doorCreakFallback.volume = Math.min(1, this.settings.master * this.settings.sfx * 0.9);
        this.doorCreakFallback.currentTime = 0;
        void this.doorCreakFallback.play().catch(() => {});
        return;
      } catch {
        // Fall through
      }
    }
    this.playClip('pipeCreak', { bus: 'sfx', gain: 0.55 });
  }

  public playCrateOpen(): void {
    this.playClip('crateOpen', { bus: 'sfx', gain: 0.72, rate: 0.96 + Math.random() * 0.08 });
  }

  public playLockerClank(): void {
    this.playClip('lockerClank', { bus: 'sfx', gain: 0.78, rate: 0.95 + Math.random() * 0.1 });
  }

  public playFusePickup(): void {
    this.playClip('pickupMetal', { bus: 'sfx', gain: 0.74, rate: 0.95 });
  }

  public playItemPickup(): void {
    this.playClip('pickupItem', { bus: 'sfx', gain: 0.72, rate: 1.0 });
  }

  public playBreakerSpark(alarm: boolean): void {
    this.playClip('breakerSpark', { bus: 'sfx', gain: 0.78, rate: 0.96 + Math.random() * 0.1 });
    if (alarm) {
      this.playClip('breakerAlarm', { bus: 'sfx', gain: 0.65, rate: 0.95 });
    }
  }

  public playPaperRustle(): void {
    this.playClip('paperRustle', { bus: 'sfx', gain: 0.74, rate: 0.94 + Math.random() * 0.14 });
  }

  public playLockedClack(): void {
    this.playClip('lockedClack', { bus: 'sfx', gain: 0.76, rate: 0.95 + Math.random() * 0.1 });
  }

  public playKeyPickup(): void {
    this.playClip('keyJingle', { bus: 'sfx', gain: 0.78, rate: 1.02 });
  }

  public playLockUnlock(): void {
    this.playClip('lockUnlock', { bus: 'sfx', gain: 0.8, rate: 1.0 });
  }

  public playKeypadBeep(ok: boolean | null = null): void {
    if (ok === true) {
      this.playClip('keypadOk', { bus: 'sfx', gain: 0.68, rate: 1.05 });
    } else if (ok === false) {
      this.playClip('keypadErr', { bus: 'sfx', gain: 0.68, rate: 0.96 });
    } else {
      this.playClip('keypadBeep', { bus: 'sfx', gain: 0.52, rate: 0.98 + Math.random() * 0.06 });
    }
  }

  public playSafeOpen(): void {
    this.playClip('safeOpen', { bus: 'sfx', gain: 0.82, rate: 0.96 });
  }

  public playVentCrawlStep(): void {
    this.playClip('ventCrawl', { bus: 'sfx', gain: 0.62, rate: 0.9 + Math.random() * 0.18 });
  }

  public playBreathGasp(panicLevel: number): void {
    this.playClip('breathGasp', {
      bus: 'sfx',
      gain: Math.min(1, 0.35 + panicLevel * 0.5),
      rate: 0.94 + panicLevel * 0.18,
    });
  }

  public playAmbushSting(): void {
    this.playClip('ambushSting', { bus: 'monster', gain: 0.88, rate: 0.95 });
  }

  public playGlassBreak(): void {
    this.playClip('glassBreak', { bus: 'sfx', gain: 0.88, rate: 0.96 + Math.random() * 0.08 });
  }

  public playTvStaticBurst(soft = false): void {
    this.playClip('tvStatic', {
      bus: 'sfx',
      gain: soft ? 0.25 : 0.64,
      rate: 0.98 + Math.random() * 0.06,
      maxDuration: soft ? 0.9 : 1.6,
    });
  }

  public playRadioBroadcast(soft = false): void {
    this.playClip('radioBurst', {
      bus: 'sfx',
      gain: soft ? 0.26 : 0.66,
      rate: 0.95 + Math.random() * 0.1,
      maxDuration: soft ? 1.0 : 1.8,
    });
  }

  public playEatCrunch(): void {
    this.playClip('eatCrunch', { bus: 'sfx', gain: 0.72, rate: 0.96 + Math.random() * 0.08 });
  }

  public playEnergyCanOpen(): void {
    this.playClip('canOpen', { bus: 'sfx', gain: 0.76, rate: 1.02 });
  }

  public playTapeInsert(): void {
    this.playClip('tapeInsert', { bus: 'sfx', gain: 0.8, rate: 1.0 });
    this.playClip('tapeDeck', { bus: 'sfx', gain: 0.36, rate: 1.0 });
  }

  public playAmbientBunkerDetail(kind: 'drip' | 'creak'): void {
    if (this.muted || this.paused) return;
    if (kind === 'drip') {
      this.playClip('waterDrip', { bus: 'ambient', gain: 0.32, rate: 0.9 + Math.random() * 0.22 });
    } else {
      this.playClip('pipeCreak', { bus: 'ambient', gain: 0.34, rate: 0.85 + Math.random() * 0.15 });
    }
  }

  public playEscapeChord(): void {
    this.playClip('escapeChord', { bus: 'ambient', gain: 0.56, rate: 0.92 });
  }

  public playEndingLampClick(): void {
    this.playClip('flashlightClick', { bus: 'sfx', gain: 0.48, rate: 0.72 });
  }

  public playEndingCrtOffClick(): void {
    this.playClip('lockedClack', { bus: 'sfx', gain: 0.68, rate: 1.15 });
  }

  public playEndingNightAir(): void {
    this.playClip('escapeChord', { bus: 'ambient', gain: 0.32, rate: 0.86 });
  }

  public playEndingTitleSting(kind: 'exit' | 'object4'): void {
    if (kind === 'exit') {
      this.playClip('escapeChord', { bus: 'ambient', gain: 0.42, rate: 0.9 });
    } else {
      this.playClip('cutscenePulse', { bus: 'sfx', gain: 0.48, rate: 0.76 });
    }
  }

  /** Grounded heavy contact thud for Nights 1-3 exit threshold intercept (strictly no screamer shriek). */
  public playThresholdGrabImpact(): void {
    this.playClip('lockerClank', { bus: 'sfx', gain: 0.72, rate: 0.68 });
    this.playClip('stalkerSnarl', { bus: 'monster', gain: 0.45, rate: 0.78 });
  }

  public playNotebookToggle(): void {
    this.playClip('paperRustle', { bus: 'sfx', gain: 0.62, rate: 0.88 });
  }

  public playNotebookPageTurn(): void {
    this.playClip('paperRustle', { bus: 'sfx', gain: 0.56, rate: 1.08 + Math.random() * 0.08 });
  }

  public playGrateRemove(): void {
    this.playClip('lockUnlock', { bus: 'sfx', gain: 0.68, rate: 0.84 });
    this.playClip('lockerClank', { bus: 'sfx', gain: 0.74, rate: 0.86 + Math.random() * 0.08 });
  }

  public playBulkheadSlam(): void {
    this.playClip('lockerClank', { bus: 'sfx', gain: 0.96, rate: 0.5 });
    this.playClip('jumpscareImpact', { bus: 'sfx', gain: 0.78, rate: 0.68 });
  }

  public playBedCreak(): void {
    this.playClip('pipeCreak', { bus: 'sfx', gain: 0.44, rate: 0.82 });
  }

  public setEndingAmbientFade(level: number): void {
    if (!this.ctx || !this.droneGain) return;
    const clamped = Math.max(0, Math.min(1, level));
    const target = this.muted ? 0 : 0.16 * clamped;
    this.droneGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.14);
  }

  public dispose(): void {
    this.stopMenuAmbient(true);
    this.stopIntroMusic(true);
    this.stopStalkerRunningSound();
    if (this.droneSource) {
      try {
        this.droneSource.stop();
        this.droneSource.disconnect();
      } catch {
        // Ignore
      }
      this.droneSource = null;
    }
    const fallbacks = [
      this.menuAmbientFallback,
      this.menuUiClickFallback,
      this.proximityFallback,
      this.screamerFallback,
      this.doorCreakFallback,
      this.introClockFallback,
      this.stalkerRunFallback,
      this.hallucinationVanishFallback,
    ];
    for (const el of fallbacks) {
      if (el) {
        el.pause();
        el.src = '';
      }
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

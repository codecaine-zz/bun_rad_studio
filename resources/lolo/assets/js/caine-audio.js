        /* Studio Web Audio Synthesizer Engine (SFX & 128-Step Multi-Section BGM) */
        const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

        class CyberAudioEngine {
            constructor() {
                this.ctx = null;
                this.sfxEnabled = true;
                this.bgmEnabled = true;
                this.bgmVolume = 0.78;
                this.currentBgmTrack = 14; // Default: Authentic Lolo Castle 8-Bit
                this.sfxStyle = 'lolo';   // 'lolo' (NES 2A03) | 'cyber' (Synth DSP)
                this.pulse25Wave = null;
                this.pulse12Wave = null;
                this.bgmTimer = null;
                this.bgmStep = 0;
                this.nextNoteTime = 0;
                this.lookahead = 0.14; // 140ms lookahead window for sample-accurate scheduling
                this.scheduleInterval = 25; // 25ms timer cycle
                this.tracks = [];

                // Studio Audio Node Graph
                this.masterGain = null;
                this.lowShelf = null;
                this.highShelf = null;
                this.saturator = null;
                this.compressor = null;
                this.sfxBus = null;
                this.bgmBus = null;
                this.bgmSessionBus = null;
                this.padBassBus = null;
                this.reactiveFilter = null;
                this.duckBus = null;
                this.delaySend = null;
                this.sfxDelay = null;
                this.bgmDelaySend = null;
                this.delayL = null;
                this.delayR = null;
                this.delayFeedback = null;
                this.delayFilter = null;
                this.bgmDelayWet = null;
                this.reverbSend = null;
                this.bgmReverbSend = null;
                this.convolver = null;
                this.reverbWet = null;
                this.bgmReverbWet = null;
                this.noiseBuffer = null;

                // Reactive & Harmonic State
                this.reactiveEnabled = true;
                this.tensionState = 'calm';
                this._bossOverrideActive = false;
                this._tapeStopTimer = null;
                this._lastSidechainTime = -1;
                this._lastClearSfxAt = 0;
                this._retiringSessions = [];
                this.stepDuration = 0.125;

                this.loadSettings();
                this.userPreferredTrack = this.currentBgmTrack;
            }

            saveSettings() {
                try {
                    localStorage.setItem('lolo_cyber_audio_settings', JSON.stringify({
                        bgmEnabled: this.bgmEnabled,
                        sfxEnabled: this.sfxEnabled,
                        bgmVolume: this.bgmVolume,
                        trackIndex: this.currentBgmTrack,
                        reactiveEnabled: this.reactiveEnabled,
                        sfxStyle: this.sfxStyle,
                        settingsVersion: 2
                    }));
                } catch (e) { }
            }

            loadSettings() {
                try {
                    const saved = localStorage.getItem('lolo_cyber_audio_settings');
                    if (saved) {
                        const parsed = JSON.parse(saved);
                        if (typeof parsed.bgmEnabled === 'boolean') this.bgmEnabled = parsed.bgmEnabled;
                        if (typeof parsed.sfxEnabled === 'boolean') this.sfxEnabled = parsed.sfxEnabled;
                        if (typeof parsed.bgmVolume === 'number' && Number.isFinite(parsed.bgmVolume)) {
                            this.bgmVolume = Math.max(0, Math.min(1, parsed.bgmVolume));
                        }
                        if (typeof parsed.reactiveEnabled === 'boolean') {
                            this.reactiveEnabled = parsed.reactiveEnabled;
                        }
                        if (!parsed.settingsVersion || parsed.settingsVersion < 2) {
                            // One-time upgrade migration: default both BGM & SFX to Original Lolo
                            this.currentBgmTrack = 14;
                            this.sfxStyle = 'lolo';
                        } else {
                            if (typeof parsed.trackIndex === 'number' || typeof parsed.trackIndex === 'string') {
                                const parsedIdx = parseInt(parsed.trackIndex, 10);
                                this.currentBgmTrack = (Number.isFinite(parsedIdx) && parsedIdx >= 0) ? parsedIdx : 14;
                            }
                            if (parsed.sfxStyle === 'lolo' || parsed.sfxStyle === 'cyber') {
                                this.sfxStyle = parsed.sfxStyle;
                            }
                        }
                    }
                } catch (e) { }
                this.userPreferredTrack = this.currentBgmTrack;
            }

            setMusicVolume(vol) {
                const v = Math.max(0, Math.min(1, Number(vol)));
                this.bgmVolume = Number.isFinite(v) ? v : 0.78;
                if (this.bgmBus && this.ctx) {
                    const t = this.ctx.currentTime || 0;
                    const targetGain = Math.max(0.0001, this.bgmVolume * 0.72);
                    if (typeof this.bgmBus.gain.setTargetAtTime === 'function') {
                        this.bgmBus.gain.setTargetAtTime(targetGain, t, 0.02);
                    } else {
                        this.bgmBus.gain.setValueAtTime(targetGain, t);
                    }
                }
            }

            init() {
                if (!this.ctx) {
                    try {
                        const AudioCtx = window.AudioContext || window.webkitAudioContext;
                        if (AudioCtx) {
                            this.ctx = new AudioCtx();
                            this._buildNesWaves();
                            this.buildAudioGraph();
                            this.buildNoiseBuffer();
                        }
                    } catch (e) { }
                }
                if (this.ctx && this.ctx.state === 'suspended') {
                    try {
                        this.ctx.resume();
                    } catch (e) { }
                }
            }

            _buildNesWaves() {
                if (!this.ctx || typeof this.ctx.createPeriodicWave !== 'function') return;
                try {
                    const mkPulse = (duty) => {
                        const real = new Float32Array(33);
                        const imag = new Float32Array(33);
                        for (let n = 1; n <= 32; n++) {
                            real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
                            imag[n] = 0;
                        }
                        return this.ctx.createPeriodicWave(real, imag, { disableNormalization: false });
                    };
                    this.pulse25Wave = mkPulse(0.25);
                    this.pulse12Wave = mkPulse(0.125);
                } catch (e) {
                    this.pulse25Wave = null;
                    this.pulse12Wave = null;
                }
            }

            _setPulseOsc(osc, duty = 0.25) {
                if (!osc) return;
                const wave = duty <= 0.16 ? this.pulse12Wave : this.pulse25Wave;
                if (wave && typeof osc.setPeriodicWave === 'function') {
                    try {
                        osc.setPeriodicWave(wave);
                        return;
                    } catch (e) { }
                }
                osc.type = 'square';
            }

            buildReverbImpulse() {
                if (!this.ctx || typeof this.ctx.createBuffer !== 'function') return null;
                try {
                    const rate = this.ctx.sampleRate || 44100;
                    const len = Math.floor(rate * 1.30);
                    const impulse = this.ctx.createBuffer(2, len, rate);
                    const tapSamples = [Math.floor(rate * 0.014), Math.floor(rate * 0.029), Math.floor(rate * 0.047)];
                    for (let ch = 0; ch < 2; ch++) {
                        const data = impulse.getChannelData(ch);
                        for (let i = 0; i < len; i++) {
                            const decay = Math.pow(1 - i / len, 3.1);
                            const raw = (Math.random() * 2 - 1) * decay * 0.28;
                            data[i] = raw;
                        }
                        tapSamples.forEach((tapIdx, idx) => {
                            const offset = tapIdx + (ch === 1 ? 110 : 0);
                            if (offset < len) {
                                data[offset] += (ch === idx % 2 ? 1 : -1) * (0.22 / (idx + 1));
                            }
                        });
                    }
                    return impulse;
                } catch (e) {
                    return null;
                }
            }

            buildAudioGraph() {
                if (!this.ctx) return;
                const t = this.ctx.currentTime || 0;

                // 1. Clean Master Output & Analyser (SFX + BGM converge here)
                this.masterGain = this.ctx.createGain();
                this.masterGain.gain.setValueAtTime(0.84, t);

                this.analyser = this.ctx.createAnalyser();
                this.analyser.fftSize = 64;
                this.analyser.smoothingTimeConstant = 0.80;

                this.masterGain.connect(this.analyser);
                this.analyser.connect(this.ctx.destination);

                // 2. Isolated SFX Bus + Subtle SFX Slapback Delay (never bleeds into BGM)
                this.sfxBus = this.ctx.createGain();
                this.sfxBus.gain.setValueAtTime(0.85, t);
                this.sfxBus.connect(this.masterGain);

                this.delaySend = this.ctx.createGain();
                this.delaySend.gain.setValueAtTime(0.45, t);
                const sfxDelay = this.ctx.createDelay(0.5);
                sfxDelay.delayTime.setValueAtTime(0.11, t);
                this.sfxDelay = sfxDelay;
                const sfxDelayLp = this.ctx.createBiquadFilter();
                sfxDelayLp.type = 'lowpass';
                sfxDelayLp.frequency.setValueAtTime(2800, t);
                const sfxDelayFb = this.ctx.createGain();
                sfxDelayFb.gain.setValueAtTime(0.18, t);
                const sfxDelayWet = this.ctx.createGain();
                sfxDelayWet.gain.setValueAtTime(0.16, t);

                this.delaySend.connect(sfxDelay);
                sfxDelay.connect(sfxDelayLp);
                sfxDelayLp.connect(sfxDelayFb);
                sfxDelayFb.connect(sfxDelay);
                sfxDelayLp.connect(sfxDelayWet);
                sfxDelayWet.connect(this.sfxBus);

                // 3. Dedicated BGM Mastering Chain:
                // bgmBus -> reactiveFilter -> lowShelf (80Hz +1.6dB) -> highShelf (10kHz +1.5dB) -> saturator (tanh 1.12) -> compressor (2.2:1) -> masterGain
                this.bgmBus = this.ctx.createGain();
                this.bgmBus.gain.setValueAtTime(Math.max(0.0001, this.bgmVolume * 0.72), t);

                this.reactiveFilter = this.ctx.createBiquadFilter();
                this.reactiveFilter.type = 'lowpass';
                this.reactiveFilter.frequency.setValueAtTime(19000, t);
                this.reactiveFilter.Q.setValueAtTime(0.8, t);

                this.lowShelf = this.ctx.createBiquadFilter();
                this.lowShelf.type = 'lowshelf';
                this.lowShelf.frequency.setValueAtTime(80, t);
                this.lowShelf.gain.setValueAtTime(1.6, t);

                this.highShelf = this.ctx.createBiquadFilter();
                this.highShelf.type = 'highshelf';
                this.highShelf.frequency.setValueAtTime(10000, t);
                this.highShelf.gain.setValueAtTime(1.5, t);

                let satNode = null;
                if (typeof this.ctx.createWaveShaper === 'function') {
                    satNode = this.ctx.createWaveShaper();
                    const curve = new Float32Array(1024);
                    for (let i = 0; i < 1024; i++) {
                        const x = (i * 2) / 1024 - 1;
                        curve[i] = Math.tanh(x * 1.12);
                    }
                    satNode.curve = curve;
                    satNode.oversample = '2x';
                }
                this.saturator = satNode;

                this.compressor = this.ctx.createDynamicsCompressor();
                this.compressor.threshold.setValueAtTime(-16, t);
                this.compressor.knee.setValueAtTime(14, t);
                this.compressor.ratio.setValueAtTime(2.2, t);
                this.compressor.attack.setValueAtTime(0.010, t);
                this.compressor.release.setValueAtTime(0.16, t);

                this.bgmBus.connect(this.reactiveFilter);
                this.reactiveFilter.connect(this.lowShelf);
                this.lowShelf.connect(this.highShelf);
                if (this.saturator) {
                    this.highShelf.connect(this.saturator);
                    this.saturator.connect(this.compressor);
                } else {
                    this.highShelf.connect(this.compressor);
                }
                this.compressor.connect(this.masterGain);

                // Initialize initial BGM Session + Pad/Bass Duck Sub-bus
                this._ensureSessionBuses(t);

                // 4. Dedicated BGM Tempo-Synced Stereo Ping-Pong Delay Send
                this.bgmDelaySend = this.ctx.createGain();
                this.bgmDelaySend.gain.setValueAtTime(1.0, t);

                this.delayL = this.ctx.createDelay(1.0);
                this.delayR = this.ctx.createDelay(1.0);
                this.delayL.delayTime.setValueAtTime(0.24, t);
                this.delayR.delayTime.setValueAtTime(0.24, t);

                const hpL = this.ctx.createBiquadFilter();
                hpL.type = 'highpass';
                hpL.frequency.setValueAtTime(380, t);
                const hpR = this.ctx.createBiquadFilter();
                hpR.type = 'highpass';
                hpR.frequency.setValueAtTime(380, t);

                const lpL = this.ctx.createBiquadFilter();
                lpL.type = 'lowpass';
                lpL.frequency.setValueAtTime(2500, t);
                this.delayFilter = lpL;

                const lpR = this.ctx.createBiquadFilter();
                lpR.type = 'lowpass';
                lpR.frequency.setValueAtTime(2500, t);

                const fbL = this.ctx.createGain();
                const fbR = this.ctx.createGain();
                fbL.gain.setValueAtTime(0.20, t);
                fbR.gain.setValueAtTime(0.20, t);
                this.delayFeedback = fbL;

                this.bgmDelayWet = this.ctx.createGain();
                this.bgmDelayWet.gain.setValueAtTime(0.22, t);
                this.bgmDelayWet.connect(this.bgmBus);

                this.bgmDelaySend.connect(this.delayL);
                this.delayL.connect(hpL);
                hpL.connect(lpL);
                lpL.connect(fbL);
                fbL.connect(this.delayR);
                this.delayR.connect(hpR);
                hpR.connect(lpR);
                lpR.connect(fbR);
                fbR.connect(this.delayL);

                if (typeof this.ctx.createStereoPanner === 'function') {
                    const panL = this.ctx.createStereoPanner();
                    panL.pan.setValueAtTime(-0.70, t);
                    const panR = this.ctx.createStereoPanner();
                    panR.pan.setValueAtTime(0.70, t);
                    lpL.connect(panL);
                    lpR.connect(panR);
                    panL.connect(this.bgmDelayWet);
                    panR.connect(this.bgmDelayWet);
                } else {
                    lpL.connect(this.bgmDelayWet);
                    lpR.connect(this.bgmDelayWet);
                }

                // 5. Dedicated BGM Studio Plate Reverb Send (280Hz pre-HP -> 1.30s IR -> 3200Hz LP)
                this.bgmReverbSend = this.ctx.createGain();
                this.bgmReverbSend.gain.setValueAtTime(1.0, t);
                this.reverbSend = this.bgmReverbSend;

                const revPreHp = this.ctx.createBiquadFilter();
                revPreHp.type = 'highpass';
                revPreHp.frequency.setValueAtTime(280, t);

                const revDamp = this.ctx.createBiquadFilter();
                revDamp.type = 'lowpass';
                revDamp.frequency.setValueAtTime(3200, t);

                this.bgmReverbWet = this.ctx.createGain();
                this.bgmReverbWet.gain.setValueAtTime(0.18, t);
                this.reverbWet = this.bgmReverbWet;

                const ir = this.buildReverbImpulse();
                if (typeof this.ctx.createConvolver === 'function' && ir) {
                    this.convolver = this.ctx.createConvolver();
                    this.convolver.buffer = ir;
                    this.bgmReverbSend.connect(revPreHp);
                    revPreHp.connect(this.convolver);
                    this.convolver.connect(revDamp);
                    revDamp.connect(this.bgmReverbWet);
                    this.bgmReverbWet.connect(this.bgmBus);
                } else {
                    this.bgmReverbSend.connect(revPreHp);
                    revPreHp.connect(revDamp);
                    revDamp.connect(this.bgmReverbWet);
                    this.bgmReverbWet.connect(this.bgmBus);
                }

                // Sync reactive DSP parameters if tensionState was set before AudioContext initialization
                if (this.reactiveEnabled && this.tensionState === 'overdrive') {
                    this._smoothParam(this.highShelf && this.highShelf.gain, 2.7, 0.12);
                    this._smoothParam(this.reactiveFilter && this.reactiveFilter.frequency, 19500, 0.12);
                }
            }

            _ensureSessionBuses(time) {
                if (!this.ctx || !this.bgmBus) return;
                const t = Number.isFinite(time) ? time : (this.ctx.currentTime || 0);
                if (!this.bgmSessionBus) {
                    const sb = this.ctx.createGain();
                    sb.gain.setValueAtTime(0.0001, t);
                    sb.gain.linearRampToValueAtTime(1.0, t + 0.035);
                    sb.connect(this.bgmBus);
                    this.bgmSessionBus = sb;
                }
                if (!this.padBassBus) {
                    const pb = this.ctx.createGain();
                    pb.gain.setValueAtTime(1.0, t);
                    pb.connect(this.bgmSessionBus);
                    this.padBassBus = pb;
                    this.duckBus = pb;
                }
            }

            sendBgmFx(srcNode, reverbLevel = 0, delayLevel = 0) {
                if (!this.ctx || !srcNode) return;
                const t = this.ctx.currentTime || 0;
                if (reverbLevel > 0 && this.bgmReverbSend) {
                    const rg = this.ctx.createGain();
                    rg.gain.setValueAtTime(Math.max(0.001, reverbLevel), t);
                    srcNode.connect(rg);
                    rg.connect(this.bgmReverbSend);
                }
                if (delayLevel > 0 && this.bgmDelaySend) {
                    const dg = this.ctx.createGain();
                    dg.gain.setValueAtTime(Math.max(0.001, delayLevel), t);
                    srcNode.connect(dg);
                    dg.connect(this.bgmDelaySend);
                }
            }

            _smoothParam(param, targetValue, timeConstant = 0.14) {
                if (!param || !this.ctx) return;
                const val = Number(targetValue);
                if (!Number.isFinite(val)) return;
                const t = Number.isFinite(this.ctx.currentTime) ? this.ctx.currentTime : 0;
                const tc = Math.max(0.005, Number(timeConstant) || 0.14);
                try {
                    if (typeof param.setTargetAtTime === 'function') {
                        param.setTargetAtTime(val, t, tc);
                    } else if (typeof param.linearRampToValueAtTime === 'function') {
                        param.linearRampToValueAtTime(val, t + tc * 2);
                    } else if (typeof param.setValueAtTime === 'function') {
                        param.setValueAtTime(val, t);
                    }
                } catch (e) { }
            }

            _syncTrackSelectDom() {
                if (typeof document === 'undefined') return;
                try {
                    const sel = document.getElementById('select-bgm');
                    if (sel && sel.value !== String(this.currentBgmTrack)) {
                        sel.value = String(this.currentBgmTrack);
                    }
                } catch (e) { }
            }

            setReactiveState(state = 'calm') {
                const validState = (state === 'overdrive' || state === 'boss' || state === 'calm') ? state : 'calm';
                this.tensionState = validState;
                if (!this.tracks || !this.tracks.length) {
                    this.tracks = this.buildStudioTracks();
                }

                if (this._tapeStopTimer) {
                    clearTimeout(this._tapeStopTimer);
                    this._tapeStopTimer = null;
                }

                const effectiveState = this.reactiveEnabled ? validState : 'calm';

                if (effectiveState === 'boss') {
                    if (!this._bossOverrideActive) {
                        this.userPreferredTrack = this.currentBgmTrack;
                        this._bossOverrideActive = true;
                    }
                    if (this.currentBgmTrack !== 7) {
                        if (this.bgmEnabled && (this.ctx || this.bgmTimer)) {
                            this.startBGM(7);
                        } else {
                            this.currentBgmTrack = 7;
                        }
                    }
                    this._syncTrackSelectDom();
                    const bossTrack = this.tracks[this.currentBgmTrack] || this.tracks[0];
                    this.stepDuration = (60 / Math.max(40, bossTrack.bpm || 130)) / 4;
                    this._smoothParam(this.highShelf && this.highShelf.gain, 1.5, 0.18);
                    this._smoothParam(this.reactiveFilter && this.reactiveFilter.frequency, 19000, 0.18);
                    return;
                }

                if (this._bossOverrideActive) {
                    this._bossOverrideActive = false;
                    const preferred = Number.isFinite(this.userPreferredTrack) ? this.userPreferredTrack : 14;
                    const safePreferred = (preferred >= 0 && preferred < this.tracks.length) ? preferred : 14;
                    if (this.currentBgmTrack !== safePreferred) {
                        if (this.bgmEnabled && (this.ctx || this.bgmTimer)) {
                            this.startBGM(safePreferred);
                        } else {
                            this.currentBgmTrack = safePreferred;
                        }
                    }
                    this._syncTrackSelectDom();
                }

                const activeTrack = this.tracks[this.currentBgmTrack] || this.tracks[0];
                const baseBpm = Math.max(40, activeTrack ? activeTrack.bpm : 120);

                if (effectiveState === 'overdrive') {
                    this.stepDuration = (60 / (baseBpm * 1.06)) / 4;
                    this._smoothParam(this.highShelf && this.highShelf.gain, 2.7, 0.16);
                    this._smoothParam(this.reactiveFilter && this.reactiveFilter.frequency, 19500, 0.14);
                } else {
                    this.stepDuration = (60 / baseBpm) / 4;
                    this._smoothParam(this.highShelf && this.highShelf.gain, 1.5, 0.22);
                    this._smoothParam(this.reactiveFilter && this.reactiveFilter.frequency, 19000, 0.20);
                }
            }

            triggerTapeStop() {
                if (!this.reactiveEnabled || !this.ctx) return;
                if (!this.tracks || !this.tracks.length) {
                    this.tracks = this.buildStudioTracks();
                }

                const t = Number.isFinite(this.ctx.currentTime) ? this.ctx.currentTime : 0;
                if (this.reactiveFilter && this.reactiveFilter.frequency) {
                    try {
                        const freq = this.reactiveFilter.frequency;
                        if (typeof freq.cancelScheduledValues === 'function') {
                            freq.cancelScheduledValues(t);
                        }
                        freq.setValueAtTime(18000, t);
                        freq.exponentialRampToValueAtTime(240, t + 0.42);
                        if (typeof freq.setTargetAtTime === 'function') {
                            freq.setTargetAtTime(19000, t + 1.15, 0.14);
                        } else {
                            freq.exponentialRampToValueAtTime(19000, t + 1.45);
                        }
                    } catch (e) { }
                }

                if (this._tapeStopTimer) {
                    clearTimeout(this._tapeStopTimer);
                    this._tapeStopTimer = null;
                }

                const activeTrack = this.tracks[this.currentBgmTrack] || this.tracks[0];
                const baseBpm = Math.max(40, activeTrack ? activeTrack.bpm : 120);
                const mult = (this.reactiveEnabled && this.tensionState === 'overdrive') ? 1.06 : 1.0;
                const normalStep = (60 / (baseBpm * mult)) / 4;
                this.stepDuration = normalStep * 1.45;

                this._tapeStopTimer = setTimeout(() => {
                    this._tapeStopTimer = null;
                    const trk = (this.tracks && this.tracks[this.currentBgmTrack]) || { bpm: 120 };
                    const curMult = (this.reactiveEnabled && this.tensionState === 'overdrive') ? 1.06 : 1.0;
                    this.stepDuration = (60 / (Math.max(40, trk.bpm || 120) * curMult)) / 4;
                }, 650);
            }

            getActiveHarmonyMidi() {
                if (this.bgmEnabled && this.bgmTimer && this.tracks && this.tracks.length) {
                    const track = this.tracks[this.currentBgmTrack] || this.tracks[0];
                    if (track && Array.isArray(track.chords) && track.chords.length) {
                        const bar = Math.floor((Math.max(0, this.bgmStep) % 128) / 16);
                        const chord = track.chords[bar % track.chords.length];
                        if (Array.isArray(chord) && chord.length) {
                            const out = [];
                            for (let i = 0; i < 4; i++) {
                                let m = chord[i % chord.length];
                                while (m < 60) m += 12;
                                while (m > 79) m -= 12;
                                if (out.length && m <= out[out.length - 1]) m += 12;
                                out.push(Math.min(88, m));
                            }
                            return out;
                        }
                    }
                }
                return [60, 64, 67, 72];
            }

            playHarmonicVictoryStinger() {
                if (!this.sfxEnabled) return;
                if (Date.now() - (this._lastClearSfxAt || 0) < 1200) return;
                this.init();
                if (!this.ctx) return;
                if (!this.tracks || !this.tracks.length) {
                    this.tracks = this.buildStudioTracks();
                }
                try {
                    const t = Number.isFinite(this.ctx.currentTime) ? this.ctx.currentTime : 0;
                    const track = this.tracks[this.currentBgmTrack] || this.tracks[0] || {};
                    const rawRoot = Number(track.root) || 60;
                    const pitchClass = ((rawRoot % 12) + 12) % 12;
                    const oct5Root = 72 + pitchClass; // Quantized to octave 5 (C5 = 72)
                    const intervals = [0, 4, 7, 14]; // 4-note major-9th arpeggio
                    const pans = [-0.45, -0.15, 0.15, 0.45];

                    intervals.forEach((semi, idx) => {
                        const noteTime = t + idx * 0.068;
                        const freq = Math.max(60, mtof(oct5Root + semi));
                        const osc1 = this.ctx.createOscillator();
                        const osc2 = this.ctx.createOscillator();
                        const filter = this.ctx.createBiquadFilter();
                        const gain = this.ctx.createGain();

                        osc1.type = 'triangle';
                        osc2.type = 'sine';
                        osc1.frequency.setValueAtTime(freq, noteTime);
                        osc2.frequency.setValueAtTime(freq * 2, noteTime);
                        osc2.detune.setValueAtTime(5, noteTime);

                        filter.type = 'lowpass';
                        filter.frequency.setValueAtTime(Math.max(200, freq * 3.4), noteTime);
                        filter.frequency.exponentialRampToValueAtTime(Math.max(120, freq * 1.4), noteTime + 0.40);

                        gain.gain.setValueAtTime(0.0001, noteTime);
                        gain.gain.linearRampToValueAtTime(0.095, noteTime + 0.014);
                        gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + 0.40);

                        osc1.connect(filter);
                        osc2.connect(filter);
                        filter.connect(gain);

                        if (this.sfxBus) {
                            this.connectStereo(gain, pans[idx % pans.length], this.sfxBus);
                        }
                        if (this.delaySend) gain.connect(this.delaySend);
                        this.sendBgmFx(gain, 0.18, 0);

                        osc1.start(noteTime);
                        osc2.start(noteTime);
                        osc1.stop(noteTime + 0.42);
                        osc2.stop(noteTime + 0.42);
                    });
                } catch (e) { }
            }

            triggerSidechain() {
                // Intentionally disabled so background music plays smoothly without pumping/pulsing.
                return;
            }

            getFrequencyData() {
                if (!this.analyser) return null;
                if (!this.freqData) this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
                this.analyser.getByteFrequencyData(this.freqData);
                return this.freqData;
            }

            createSpatialPanner(gridX, boardSize = 11) {
                if (!this.ctx) return null;
                try {
                    if (typeof this.ctx.createStereoPanner === 'function') {
                        const panner = this.ctx.createStereoPanner();
                        const norm = Math.max(-0.85, Math.min(0.85, (gridX / Math.max(1, boardSize - 1)) * 1.7 - 0.85));
                        panner.pan.setValueAtTime(norm, this.ctx.currentTime);
                        return panner;
                    }
                } catch (e) { }
                return null;
            }

            buildNoiseBuffer() {
                if (!this.ctx || this.noiseBuffer) return;
                try {
                    const sampleRate = this.ctx.sampleRate || 44100;
                    const bufferSize = sampleRate * 2;
                    this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, sampleRate);
                    const output = this.noiseBuffer.getChannelData(0);
                    for (let i = 0; i < bufferSize; i++) {
                        output[i] = (Math.random() * 2 - 1) * 0.35;
                    }
                } catch (e) { }
            }

            getNoiseSource() {
                if (!this.ctx) return null;
                if (!this.noiseBuffer) this.buildNoiseBuffer();
                if (!this.noiseBuffer) return null;
                const src = this.ctx.createBufferSource();
                src.buffer = this.noiseBuffer;
                src.loop = true;
                return src;
            }

            /* --- SFX Synthesizer Suite with ADSR, VCF, and Micro-Pitch Jitter --- */

            playStep() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    if (this.sfxStyle === 'lolo') {
                        const osc = this.ctx.createOscillator();
                        const gain = this.ctx.createGain();
                        osc.type = 'triangle';
                        osc.frequency.setValueAtTime(230, t);
                        osc.frequency.exponentialRampToValueAtTime(145, t + 0.028);
                        gain.gain.setValueAtTime(0.0001, t);
                        gain.gain.linearRampToValueAtTime(0.042, t + 0.002);
                        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
                        osc.connect(gain);
                        gain.connect(this.sfxBus);
                        osc.start(t);
                        osc.stop(t + 0.03);
                        return;
                    }
                    const pitchJitter = 0.96 + Math.random() * 0.08;
                    const volJitter = 0.06 + Math.random() * 0.02;

                    const osc = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();

                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(170 * pitchJitter, t);
                    osc.frequency.exponentialRampToValueAtTime(55 * pitchJitter, t + 0.055);

                    filter.type = 'lowpass';
                    filter.frequency.setValueAtTime(450, t);

                    gain.gain.setValueAtTime(volJitter, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);

                    osc.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.sfxBus);

                    osc.start(t);
                    osc.stop(t + 0.055);
                } catch (e) { }
            }

            playHeart() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    if (this.sfxStyle === 'lolo') {
                        // Classic HAL 2A03 25%-pulse Heart Framer crystal chime + hardware echo
                        const notes = [1318.51, 1661.22, 1975.53];
                        notes.forEach((freq, idx) => {
                            const nt = t + idx * 0.042;
                            [1, 0.32].forEach((ampScale, echoIdx) => {
                                const et = nt + echoIdx * 0.036;
                                const osc = this.ctx.createOscillator();
                                const gain = this.ctx.createGain();
                                this._setPulseOsc(osc, 0.25);
                                osc.frequency.setValueAtTime(freq, et);
                                gain.gain.setValueAtTime(0.0001, et);
                                gain.gain.linearRampToValueAtTime(0.085 * ampScale, et + 0.003);
                                gain.gain.exponentialRampToValueAtTime(0.0001, et + 0.042);
                                osc.connect(gain);
                                gain.connect(this.sfxBus);
                                osc.start(et);
                                osc.stop(et + 0.045);
                            });
                        });
                        return;
                    }
                    const midiNotes = this.getActiveHarmonyMidi();
                    midiNotes.forEach((midi, idx) => {
                        const freq = mtof(midi);
                        const noteTime = t + idx * 0.045;
                        const osc = this.ctx.createOscillator();
                        const filter = this.ctx.createBiquadFilter();
                        const gain = this.ctx.createGain();

                        osc.type = 'triangle';
                        osc.frequency.setValueAtTime(freq, noteTime);

                        filter.type = 'lowpass';
                        filter.frequency.setValueAtTime(freq * 3.2, noteTime);
                        filter.frequency.exponentialRampToValueAtTime(freq * 1.2, noteTime + 0.16);

                        gain.gain.setValueAtTime(0.001, noteTime);
                        gain.gain.linearRampToValueAtTime(0.11, noteTime + 0.008);
                        gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.16);

                        osc.connect(filter);
                        filter.connect(gain);
                        gain.connect(this.sfxBus);
                        gain.connect(this.delaySend);

                        osc.start(noteTime);
                        osc.stop(noteTime + 0.17);
                    });
                } catch (e) { }
            }

            playShoot() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    if (this.sfxStyle === 'lolo') {
                        // Classic Lolo Magic Shot 12.5%-pulse rising chirp + quick tail pop
                        const osc = this.ctx.createOscillator();
                        const gain = this.ctx.createGain();
                        this._setPulseOsc(osc, 0.125);
                        osc.frequency.setValueAtTime(390, t);
                        osc.frequency.exponentialRampToValueAtTime(1240, t + 0.055);
                        gain.gain.setValueAtTime(0.0001, t);
                        gain.gain.linearRampToValueAtTime(0.09, t + 0.003);
                        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.062);
                        osc.connect(gain);
                        gain.connect(this.sfxBus);
                        osc.start(t);
                        osc.stop(t + 0.065);

                        const pop = this.ctx.createOscillator();
                        const popGain = this.ctx.createGain();
                        this._setPulseOsc(pop, 0.25);
                        pop.frequency.setValueAtTime(640, t + 0.032);
                        popGain.gain.setValueAtTime(0.0001, t + 0.032);
                        popGain.gain.linearRampToValueAtTime(0.06, t + 0.035);
                        popGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
                        pop.connect(popGain);
                        popGain.connect(this.sfxBus);
                        pop.start(t + 0.032);
                        pop.stop(t + 0.068);
                        return;
                    }
                    const jitter = 0.97 + Math.random() * 0.06;

                    const osc1 = this.ctx.createOscillator();
                    const osc2 = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();

                    osc1.type = 'sawtooth';
                    osc1.frequency.setValueAtTime(980 * jitter, t);
                    osc1.frequency.exponentialRampToValueAtTime(140 * jitter, t + 0.14);

                    osc2.type = 'sine';
                    osc2.frequency.setValueAtTime(490 * jitter, t);
                    osc2.frequency.exponentialRampToValueAtTime(70 * jitter, t + 0.14);

                    filter.type = 'bandpass';
                    filter.frequency.setValueAtTime(1200, t);
                    filter.Q.setValueAtTime(2.5, t);

                    gain.gain.setValueAtTime(0.14, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

                    osc1.connect(filter);
                    osc2.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.sfxBus);

                    osc1.start(t);
                    osc2.start(t);
                    osc1.stop(t + 0.14);
                    osc2.stop(t + 0.14);
                } catch (e) { }
            }

            playEggify() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    if (this.sfxStyle === 'lolo') {
                        // Classic Lolo enemy-to-egg bouncy 25%-pulse arpeggio
                        [330, 494, 659, 880].forEach((hz, idx) => {
                            const nt = t + idx * 0.028;
                            const osc = this.ctx.createOscillator();
                            const gain = this.ctx.createGain();
                            this._setPulseOsc(osc, 0.25);
                            osc.frequency.setValueAtTime(hz, nt);
                            gain.gain.setValueAtTime(0.0001, nt);
                            gain.gain.linearRampToValueAtTime(0.08, nt + 0.003);
                            gain.gain.exponentialRampToValueAtTime(0.0001, nt + 0.032);
                            osc.connect(gain);
                            gain.connect(this.sfxBus);
                            osc.start(nt);
                            osc.stop(nt + 0.035);
                        });
                        return;
                    }
                    const osc = this.ctx.createOscillator();
                    const sub = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();

                    osc.type = 'square';
                    osc.frequency.setValueAtTime(260, t);
                    osc.frequency.exponentialRampToValueAtTime(920, t + 0.18);

                    sub.type = 'sawtooth';
                    sub.frequency.setValueAtTime(130, t);
                    sub.frequency.exponentialRampToValueAtTime(460, t + 0.18);

                    filter.type = 'lowpass';
                    filter.frequency.setValueAtTime(1400, t);
                    filter.Q.setValueAtTime(4.0, t);

                    gain.gain.setValueAtTime(0.12, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

                    osc.connect(filter);
                    sub.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.sfxBus);

                    osc.start(t);
                    sub.start(t);
                    osc.stop(t + 0.18);
                    sub.stop(t + 0.18);
                } catch (e) { }
            }

            playChest() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    if (this.sfxStyle === 'lolo') {
                        // Iconic Lolo Jewel Box unlock rising 25%-pulse & triangle trill
                        const freqs = [784, 988, 1175, 1568, 1175, 1568];
                        freqs.forEach((freq, idx) => {
                            const nt = t + idx * 0.048;
                            const osc = this.ctx.createOscillator();
                            const tri = this.ctx.createOscillator();
                            const gain = this.ctx.createGain();
                            this._setPulseOsc(osc, 0.25);
                            tri.type = 'triangle';
                            osc.frequency.setValueAtTime(freq, nt);
                            tri.frequency.setValueAtTime(freq * 0.5, nt);
                            gain.gain.setValueAtTime(0.0001, nt);
                            gain.gain.linearRampToValueAtTime(0.085, nt + 0.004);
                            gain.gain.exponentialRampToValueAtTime(0.0001, nt + 0.08);
                            osc.connect(gain);
                            tri.connect(gain);
                            gain.connect(this.sfxBus);
                            osc.start(nt);
                            tri.start(nt);
                            osc.stop(nt + 0.085);
                            tri.stop(nt + 0.085);
                        });
                        return;
                    }
                    const midi = this.getActiveHarmonyMidi();
                    const freqs = [midi[0], midi[1], midi[2], midi[3], midi[0] + 12, midi[2] + 12].map((m) => mtof(m));
                    freqs.forEach((freq, idx) => {
                        const noteTime = t + idx * 0.055;
                        const osc = this.ctx.createOscillator();
                        const filter = this.ctx.createBiquadFilter();
                        const gain = this.ctx.createGain();

                        osc.type = 'triangle';
                        osc.frequency.setValueAtTime(freq, noteTime);

                        filter.type = 'lowpass';
                        filter.frequency.setValueAtTime(Math.max(200, freq * 2.8), noteTime);

                        gain.gain.setValueAtTime(0.001, noteTime);
                        gain.gain.linearRampToValueAtTime(0.11, noteTime + 0.01);
                        gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.24);

                        osc.connect(filter);
                        filter.connect(gain);
                        gain.connect(this.sfxBus);
                        gain.connect(this.delaySend);

                        osc.start(noteTime);
                        osc.stop(noteTime + 0.25);
                    });
                } catch (e) { }
            }

            playClear() {
                if (!this.sfxEnabled) return;
                this._lastClearSfxAt = Date.now();
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    if (this.sfxStyle === 'lolo') {
                        // Crisp enemy-vaporize noise pop
                        const noise = this.getNoiseSource();
                        if (noise) {
                            const nf = this.ctx.createBiquadFilter();
                            const ng = this.ctx.createGain();
                            nf.type = 'bandpass';
                            nf.frequency.setValueAtTime(1400, t);
                            ng.gain.setValueAtTime(0.0001, t);
                            ng.gain.linearRampToValueAtTime(0.08, t + 0.004);
                            ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
                            noise.connect(nf);
                            nf.connect(ng);
                            ng.connect(this.sfxBus);
                            noise.start(t);
                            noise.stop(t + 0.075);
                        }
                        // Authentic 2-voice 2A03 Room Clear Fanfare + Triangle bass bounce
                        const p1 = [783.99, 880, 987.77, 1046.5, 1174.66, 1567.98];
                        const p2 = [493.88, 523.25, 587.33, 659.25, 739.99, 987.77];
                        p1.forEach((f1, idx) => {
                            const nt = t + idx * 0.068;
                            const dur = idx === p1.length - 1 ? 0.28 : 0.072;
                            const o1 = this.ctx.createOscillator();
                            const o2 = this.ctx.createOscillator();
                            const g = this.ctx.createGain();
                            this._setPulseOsc(o1, 0.25);
                            this._setPulseOsc(o2, 0.125);
                            o1.frequency.setValueAtTime(f1, nt);
                            o2.frequency.setValueAtTime(p2[idx], nt);
                            g.gain.setValueAtTime(0.0001, nt);
                            g.gain.linearRampToValueAtTime(0.075, nt + 0.005);
                            g.gain.exponentialRampToValueAtTime(0.0001, nt + dur);
                            o1.connect(g);
                            o2.connect(g);
                            g.connect(this.sfxBus);
                            o1.start(nt);
                            o2.start(nt);
                            o1.stop(nt + dur + 0.01);
                            o2.stop(nt + dur + 0.01);
                        });
                        [196, 146.83, 196].forEach((fb, idx) => {
                            const nt = t + idx * 0.135;
                            const tb = this.ctx.createOscillator();
                            const tg = this.ctx.createGain();
                            tb.type = 'triangle';
                            tb.frequency.setValueAtTime(fb, nt);
                            tg.gain.setValueAtTime(0.0001, nt);
                            tg.gain.linearRampToValueAtTime(0.11, nt + 0.005);
                            tg.gain.exponentialRampToValueAtTime(0.0001, nt + 0.13);
                            tb.connect(tg);
                            tg.connect(this.sfxBus);
                            tb.start(nt);
                            tb.stop(nt + 0.14);
                        });
                        return;
                    }
                    const midi = this.getActiveHarmonyMidi();
                    const arp = [midi[0], midi[1], midi[2], midi[3], midi[0] + 12, midi[2] + 12];
                    arp.forEach((m, idx) => {
                        const freq = mtof(m);
                        const noteTime = t + idx * 0.062;
                        const osc1 = this.ctx.createOscillator();
                        const osc2 = this.ctx.createOscillator();
                        const filter = this.ctx.createBiquadFilter();
                        const gain = this.ctx.createGain();

                        osc1.type = 'triangle';
                        osc1.frequency.setValueAtTime(freq, noteTime);
                        osc2.type = 'sine';
                        osc2.frequency.setValueAtTime(freq * 2, noteTime);
                        osc2.detune.setValueAtTime(5, noteTime);

                        filter.type = 'lowpass';
                        filter.frequency.setValueAtTime(Math.max(250, freq * 3.2), noteTime);
                        filter.frequency.exponentialRampToValueAtTime(Math.max(150, freq * 1.4), noteTime + 0.30);

                        gain.gain.setValueAtTime(0.001, noteTime);
                        gain.gain.linearRampToValueAtTime(0.095, noteTime + 0.012);
                        gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.30);

                        osc1.connect(filter);
                        osc2.connect(filter);
                        filter.connect(gain);
                        gain.connect(this.sfxBus);
                        gain.connect(this.delaySend);

                        osc1.start(noteTime);
                        osc2.start(noteTime);
                        osc1.stop(noteTime + 0.31);
                        osc2.stop(noteTime + 0.31);
                    });
                } catch (e) { }
            }

            playPush() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    if (this.sfxStyle === 'lolo') {
                        const osc = this.ctx.createOscillator();
                        const gain = this.ctx.createGain();
                        osc.type = 'triangle';
                        osc.frequency.setValueAtTime(165, t);
                        osc.frequency.exponentialRampToValueAtTime(92, t + 0.065);
                        gain.gain.setValueAtTime(0.0001, t);
                        gain.gain.linearRampToValueAtTime(0.14, t + 0.003);
                        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.068);
                        osc.connect(gain);
                        gain.connect(this.sfxBus);
                        osc.start(t);
                        osc.stop(t + 0.07);

                        const noise = this.getNoiseSource();
                        if (noise) {
                            const nf = this.ctx.createBiquadFilter();
                            const ng = this.ctx.createGain();
                            nf.type = 'bandpass';
                            nf.frequency.setValueAtTime(1100, t);
                            ng.gain.setValueAtTime(0.0001, t);
                            ng.gain.linearRampToValueAtTime(0.055, t + 0.003);
                            ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
                            noise.connect(nf);
                            nf.connect(ng);
                            ng.connect(this.sfxBus);
                            noise.start(t);
                            noise.stop(t + 0.05);
                        }
                        return;
                    }
                    const osc = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();

                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(140, t);
                    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);

                    filter.type = 'lowpass';
                    filter.frequency.setValueAtTime(320, t);

                    gain.gain.setValueAtTime(0.2, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

                    osc.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.sfxBus);

                    osc.start(t);
                    osc.stop(t + 0.12);
                } catch (e) { }
            }

            playPortalWarp() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    // Dual harmonic FM warp sweep with resonant modulation
                    const osc1 = this.ctx.createOscillator();
                    const osc2 = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();

                    osc1.type = 'sawtooth';
                    osc1.frequency.setValueAtTime(220, t);
                    osc1.frequency.exponentialRampToValueAtTime(1440, t + 0.22);

                    osc2.type = 'sine';
                    osc2.frequency.setValueAtTime(440, t);
                    osc2.frequency.exponentialRampToValueAtTime(880, t + 0.22);

                    filter.type = 'bandpass';
                    filter.frequency.setValueAtTime(800, t);
                    filter.frequency.exponentialRampToValueAtTime(2400, t + 0.22);
                    filter.Q.setValueAtTime(3.5, t);

                    gain.gain.setValueAtTime(0.16, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

                    osc1.connect(filter);
                    osc2.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.sfxBus);
                    gain.connect(this.delaySend);

                    osc1.start(t);
                    osc2.start(t);
                    osc1.stop(t + 0.22);
                    osc2.stop(t + 0.22);
                } catch (e) { }
            }

            playIceSlide() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    const osc = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();

                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(720, t);
                    osc.frequency.exponentialRampToValueAtTime(1350, t + 0.08);

                    filter.type = 'highpass';
                    filter.frequency.setValueAtTime(600, t);

                    gain.gain.setValueAtTime(0.09, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);

                    osc.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.sfxBus);

                    osc.start(t);
                    osc.stop(t + 0.08);
                } catch (e) { }
            }

            playWallCrack() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    // Low sub punch
                    const osc = this.ctx.createOscillator();
                    const oscGain = this.ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(190, t);
                    osc.frequency.exponentialRampToValueAtTime(30, t + 0.22);
                    oscGain.gain.setValueAtTime(0.24, t);
                    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
                    osc.connect(oscGain);
                    oscGain.connect(this.sfxBus);
                    osc.start(t);
                    osc.stop(t + 0.22);

                    // Filtered noise snap
                    const noise = this.getNoiseSource();
                    if (noise) {
                        const filter = this.ctx.createBiquadFilter();
                        const nGain = this.ctx.createGain();
                        filter.type = 'lowpass';
                        filter.frequency.setValueAtTime(900, t);
                        filter.frequency.exponentialRampToValueAtTime(200, t + 0.15);
                        nGain.gain.setValueAtTime(0.18, t);
                        nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
                        noise.connect(filter);
                        filter.connect(nGain);
                        nGain.connect(this.sfxBus);
                        noise.start(t);
                        noise.stop(t + 0.15);
                    }
                } catch (e) { }
            }

            playVortexPull() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    const osc = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();

                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(160, t);
                    osc.frequency.exponentialRampToValueAtTime(50, t + 0.18);

                    filter.type = 'lowpass';
                    filter.frequency.setValueAtTime(350, t);
                    filter.Q.setValueAtTime(3.0, t);

                    gain.gain.setValueAtTime(0.13, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

                    osc.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.sfxBus);

                    osc.start(t);
                    osc.stop(t + 0.18);
                } catch (e) { }
            }

            playDeath() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    if (this.sfxStyle === 'lolo') {
                        // Classic Lolo Medusa zap noise burst + stepped descending 25%-pulse warble
                        const noise = this.getNoiseSource();
                        if (noise) {
                            const nf = this.ctx.createBiquadFilter();
                            const ng = this.ctx.createGain();
                            nf.type = 'bandpass';
                            nf.frequency.setValueAtTime(1600, t);
                            nf.frequency.exponentialRampToValueAtTime(420, t + 0.08);
                            ng.gain.setValueAtTime(0.0001, t);
                            ng.gain.linearRampToValueAtTime(0.11, t + 0.004);
                            ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
                            noise.connect(nf);
                            nf.connect(ng);
                            ng.connect(this.sfxBus);
                            noise.start(t);
                            noise.stop(t + 0.085);
                        }
                        const steps = [622.25, 587.33, 554.37, 523.25, 466.16, 392.00, 311.13, 220.00];
                        steps.forEach((hz, idx) => {
                            const nt = t + idx * 0.055;
                            const osc = this.ctx.createOscillator();
                            const gain = this.ctx.createGain();
                            this._setPulseOsc(osc, 0.25);
                            osc.frequency.setValueAtTime(hz, nt);
                            gain.gain.setValueAtTime(0.0001, nt);
                            gain.gain.linearRampToValueAtTime(0.085, nt + 0.003);
                            gain.gain.exponentialRampToValueAtTime(0.0001, nt + 0.058);
                            osc.connect(gain);
                            gain.connect(this.sfxBus);
                            osc.start(nt);
                            osc.stop(nt + 0.06);
                        });
                        return;
                    }
                    const osc1 = this.ctx.createOscillator();
                    const osc2 = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();

                    osc1.type = 'sawtooth';
                    osc1.frequency.setValueAtTime(460, t);
                    osc1.frequency.exponentialRampToValueAtTime(35, t + 0.48);

                    osc2.type = 'square';
                    osc2.frequency.setValueAtTime(230, t);
                    osc2.frequency.exponentialRampToValueAtTime(25, t + 0.48);

                    filter.type = 'lowpass';
                    filter.frequency.setValueAtTime(800, t);
                    filter.frequency.exponentialRampToValueAtTime(100, t + 0.48);

                    gain.gain.setValueAtTime(0.22, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);

                    osc1.connect(filter);
                    osc2.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.sfxBus);

                    osc1.start(t);
                    osc2.start(t);
                    osc1.stop(t + 0.48);
                    osc2.stop(t + 0.48);
                } catch (e) { }
            }

            playBombExplode() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    // Sub-bass heavy transient punch
                    const osc = this.ctx.createOscillator();
                    const oGain = this.ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(160, t);
                    osc.frequency.exponentialRampToValueAtTime(22, t + 0.55);
                    oGain.gain.setValueAtTime(0.35, t);
                    oGain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
                    osc.connect(oGain);
                    oGain.connect(this.sfxBus);
                    osc.start(t);
                    osc.stop(t + 0.55);

                    // Multi-band explosive noise body
                    const noise = this.getNoiseSource();
                    if (noise) {
                        const filter = this.ctx.createBiquadFilter();
                        const nGain = this.ctx.createGain();
                        filter.type = 'lowpass';
                        filter.frequency.setValueAtTime(1100, t);
                        filter.frequency.exponentialRampToValueAtTime(80, t + 0.5);
                        nGain.gain.setValueAtTime(0.28, t);
                        nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
                        noise.connect(filter);
                        filter.connect(nGain);
                        nGain.connect(this.sfxBus);
                        noise.start(t);
                        noise.stop(t + 0.5);
                    }
                } catch (e) { }
            }

            playCrystalShatter() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    const freqs = [1200, 1800, 2400, 3200, 4200];
                    freqs.forEach((freq, idx) => {
                        const noteTime = t + idx * 0.025;
                        const osc = this.ctx.createOscillator();
                        const gain = this.ctx.createGain();
                        osc.type = 'sine';
                        osc.frequency.setValueAtTime(freq + (Math.random() * 200 - 100), noteTime);
                        osc.frequency.exponentialRampToValueAtTime(380, noteTime + 0.16);

                        gain.gain.setValueAtTime(0.11, noteTime);
                        gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.16);

                        osc.connect(gain);
                        gain.connect(this.sfxBus);
                        gain.connect(this.delaySend);

                        osc.start(noteTime);
                        osc.stop(noteTime + 0.16);
                    });
                } catch (e) { }
            }

            playNaniteBond() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    const osc = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();

                    osc.type = 'square';
                    osc.frequency.setValueAtTime(240, t);
                    osc.frequency.linearRampToValueAtTime(120, t + 0.15);

                    filter.type = 'lowpass';
                    filter.frequency.setValueAtTime(800, t);
                    filter.Q.setValueAtTime(3.0, t);

                    gain.gain.setValueAtTime(0.18, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

                    osc.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.sfxBus);

                    osc.start(t);
                    osc.stop(t + 0.15);
                } catch (e) { }
            }

            playPowerUp() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    const freqs = [330, 440, 554.37, 659.25, 880, 1108.73];
                    freqs.forEach((freq, idx) => {
                        const noteTime = t + idx * 0.04;
                        const osc = this.ctx.createOscillator();
                        const gain = this.ctx.createGain();
                        osc.type = 'triangle';
                        osc.frequency.setValueAtTime(freq, noteTime);

                        gain.gain.setValueAtTime(0.12, noteTime);
                        gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.18);

                        osc.connect(gain);
                        gain.connect(this.sfxBus);
                        gain.connect(this.delaySend);

                        osc.start(noteTime);
                        osc.stop(noteTime + 0.18);
                    });
                } catch (e) { }
            }

            playHit() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    if (this.sfxStyle === 'lolo') {
                        // Classic Lolo egg-blasted-off-screen upward 25%-pulse zip + quick 2A03 noise burst
                        [294, 587, 880, 1318, 1760].forEach((hz, idx) => {
                            const nt = t + idx * 0.020;
                            const osc = this.ctx.createOscillator();
                            const gain = this.ctx.createGain();
                            this._setPulseOsc(osc, 0.25);
                            osc.frequency.setValueAtTime(hz, nt);
                            gain.gain.setValueAtTime(0.0001, nt);
                            gain.gain.linearRampToValueAtTime(0.08, nt + 0.002);
                            gain.gain.exponentialRampToValueAtTime(0.0001, nt + 0.026);
                            osc.connect(gain);
                            gain.connect(this.sfxBus);
                            osc.start(nt);
                            osc.stop(nt + 0.028);
                        });
                        const noise = this.getNoiseSource();
                        if (noise) {
                            const nf = this.ctx.createBiquadFilter();
                            const ng = this.ctx.createGain();
                            nf.type = 'highpass';
                            nf.frequency.setValueAtTime(1600, t);
                            ng.gain.setValueAtTime(0.0001, t);
                            ng.gain.linearRampToValueAtTime(0.065, t + 0.004);
                            ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
                            noise.connect(nf);
                            nf.connect(ng);
                            ng.connect(this.sfxBus);
                            noise.start(t);
                            noise.stop(t + 0.075);
                        }
                        return;
                    }
                    const jitter = 0.95 + Math.random() * 0.1;
                    const osc = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();

                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(290 * jitter, t);
                    osc.frequency.exponentialRampToValueAtTime(65 * jitter, t + 0.095);

                    filter.type = 'lowpass';
                    filter.frequency.setValueAtTime(600, t);

                    gain.gain.setValueAtTime(0.18, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);

                    osc.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.sfxBus);

                    osc.start(t);
                    osc.stop(t + 0.095);
                } catch (e) { }
            }

            playWarp() {
                this.playPortalWarp();
            }

            playPrismReflect() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(880, t);
                    osc.frequency.exponentialRampToValueAtTime(1860, t + 0.12);

                    gain.gain.setValueAtTime(0.14, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

                    osc.connect(gain);
                    gain.connect(this.sfxBus);
                    gain.connect(this.delaySend);

                    osc.start(t);
                    osc.stop(t + 0.12);
                } catch (e) { }
            }

            playAchievement() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    // 6-Tone Harmonic Synth Fanfare [C5, E5, G5, B5, C6, E6]
                    const notes = [523.25, 659.25, 783.99, 987.77, 1046.50, 1318.51];
                    notes.forEach((freq, idx) => {
                        const noteTime = t + idx * 0.065;
                        const osc1 = this.ctx.createOscillator();
                        const osc2 = this.ctx.createOscillator();
                        const gain = this.ctx.createGain();

                        osc1.type = 'triangle';
                        osc1.frequency.setValueAtTime(freq, noteTime);

                        osc2.type = 'sawtooth';
                        osc2.frequency.setValueAtTime(freq * 0.5, noteTime);

                        gain.gain.setValueAtTime(0.001, noteTime);
                        gain.gain.linearRampToValueAtTime(0.16, noteTime + 0.01);
                        gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.38);

                        osc1.connect(gain);
                        osc2.connect(gain);
                        gain.connect(this.sfxBus);
                        gain.connect(this.delaySend);

                        osc1.start(noteTime);
                        osc2.start(noteTime);
                        osc1.stop(noteTime + 0.38);
                        osc2.stop(noteTime + 0.38);
                    });
                } catch (e) { }
            }

            playTerminalBeep() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(1750 + Math.random() * 350, t);
                    gain.gain.setValueAtTime(0.035, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
                    osc.connect(gain);
                    gain.connect(this.sfxBus);
                    osc.start(t);
                    osc.stop(t + 0.032);
                } catch (e) { }
            }

            playDailyFanfare() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    const notes = [440, 554.37, 659.25, 880, 1108.73, 1318.51, 1760];
                    notes.forEach((freq, idx) => {
                        const noteTime = t + idx * 0.055;
                        const osc = this.ctx.createOscillator();
                        const gain = this.ctx.createGain();
                        osc.type = 'square';
                        osc.frequency.setValueAtTime(freq, noteTime);
                        gain.gain.setValueAtTime(0.12, noteTime);
                        gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.3);
                        osc.connect(gain);
                        gain.connect(this.sfxBus);
                        gain.connect(this.delaySend);
                        osc.start(noteTime);
                        osc.stop(noteTime + 0.3);
                    });
                } catch (e) { }
            }

            /* =========================================================================
               TACTILE UI AUDIO SYNTHESIZER SUITE (Zero-Latency Web Audio Feedback)
               ========================================================================= */

            playUiClick(tone = 820) {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    const jitter = 0.96 + Math.random() * 0.08;
                    const osc = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();

                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(tone * jitter, t);
                    osc.frequency.exponentialRampToValueAtTime(140 * jitter, t + 0.035);

                    filter.type = 'lowpass';
                    filter.frequency.setValueAtTime(1800, t);

                    gain.gain.setValueAtTime(0.08, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);

                    osc.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.sfxBus);

                    osc.start(t);
                    osc.stop(t + 0.035);
                } catch (e) { }
            }

            playUiHover() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();

                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(1900 + Math.random() * 300, t);
                    gain.gain.setValueAtTime(0.02, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.025);

                    osc.connect(gain);
                    gain.connect(this.sfxBus);

                    osc.start(t);
                    osc.stop(t + 0.025);
                } catch (e) { }
            }

            playModalOpen() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    const osc = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();

                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(220, t);
                    osc.frequency.exponentialRampToValueAtTime(780, t + 0.16);

                    filter.type = 'bandpass';
                    filter.frequency.setValueAtTime(600, t);
                    filter.frequency.exponentialRampToValueAtTime(1800, t + 0.16);
                    filter.Q.setValueAtTime(2.5, t);

                    gain.gain.setValueAtTime(0.09, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

                    osc.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.sfxBus);

                    osc.start(t);
                    osc.stop(t + 0.16);
                } catch (e) { }
            }

            playModalClose() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    const osc = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();

                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(640, t);
                    osc.frequency.exponentialRampToValueAtTime(180, t + 0.12);

                    filter.type = 'lowpass';
                    filter.frequency.setValueAtTime(900, t);

                    gain.gain.setValueAtTime(0.09, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

                    osc.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.sfxBus);

                    osc.start(t);
                    osc.stop(t + 0.12);
                } catch (e) { }
            }

            playTabSwitch() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    [520, 1040].forEach((freq, i) => {
                        const noteTime = t + i * 0.035;
                        const osc = this.ctx.createOscillator();
                        const gain = this.ctx.createGain();
                        osc.type = 'sine';
                        osc.frequency.setValueAtTime(freq, noteTime);
                        gain.gain.setValueAtTime(0.06, noteTime);
                        gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.045);
                        osc.connect(gain);
                        gain.connect(this.sfxBus);
                        osc.start(noteTime);
                        osc.stop(noteTime + 0.045);
                    });
                } catch (e) { }
            }

            playPaletteSelect(cat = 'tiles') {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    let freq = 740;
                    if (cat === 'blocks') freq = 340;
                    if (cat === 'enemies') freq = 1120;

                    osc.type = cat === 'blocks' ? 'triangle' : 'sine';
                    osc.frequency.setValueAtTime(freq, t);
                    osc.frequency.exponentialRampToValueAtTime(freq * 1.25, t + 0.06);

                    gain.gain.setValueAtTime(0.09, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

                    osc.connect(gain);
                    gain.connect(this.sfxBus);
                    osc.start(t);
                    osc.stop(t + 0.06);
                } catch (e) { }
            }

            playElectricityArc() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const now = this.ctx.currentTime;
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(180, now);
                    osc.frequency.linearRampToValueAtTime(420, now + 0.05);
                    osc.frequency.linearRampToValueAtTime(90, now + 0.12);
                    gain.gain.setValueAtTime(0.2, now);
                    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
                    osc.connect(gain);
                    gain.connect(this.sfxBus);
                    osc.start(now);
                    osc.stop(now + 0.12);
                } catch(e) {}
            }

            playPlateClick(isDown = true) {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const now = this.ctx.currentTime;
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(isDown ? 320 : 480, now);
                    osc.frequency.exponentialRampToValueAtTime(isDown ? 110 : 220, now + 0.08);
                    gain.gain.setValueAtTime(0.25, now);
                    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
                    osc.connect(gain);
                    gain.connect(this.sfxBus);
                    osc.start(now);
                    osc.stop(now + 0.08);
                } catch(e) {}
            }

            playGlassCrack() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const now = this.ctx.currentTime;
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(1400, now);
                    osc.frequency.exponentialRampToValueAtTime(2200, now + 0.04);
                    gain.gain.setValueAtTime(0.22, now);
                    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.04);
                    osc.connect(gain);
                    gain.connect(this.sfxBus);
                    osc.start(now);
                    osc.stop(now + 0.04);
                } catch(e) {}
            }

            playGlassShatter() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const now = this.ctx.currentTime;
                    for (let i = 0; i < 3; i++) {
                        const osc = this.ctx.createOscillator();
                        const gain = this.ctx.createGain();
                        osc.type = 'sawtooth';
                        osc.frequency.setValueAtTime(900 + i * 400, now + i * 0.02);
                        osc.frequency.exponentialRampToValueAtTime(200, now + i * 0.02 + 0.1);
                        gain.gain.setValueAtTime(0.15, now + i * 0.02);
                        gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.02 + 0.1);
                        osc.connect(gain);
                        gain.connect(this.sfxBus);
                        osc.start(now + i * 0.02);
                        osc.stop(now + i * 0.02 + 0.1);
                    }
                } catch(e) {}
            }

            playMagnetPulse() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const now = this.ctx.currentTime;
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(90, now);
                    osc.frequency.linearRampToValueAtTime(240, now + 0.08);
                    osc.frequency.exponentialRampToValueAtTime(45, now + 0.18);
                    gain.gain.setValueAtTime(0.35, now);
                    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
                    osc.connect(gain);
                    gain.connect(this.sfxBus);
                    osc.start(now);
                    osc.stop(now + 0.18);
                } catch(e) {}
            }

            playEditorPlace(x = 0, y = 0) {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    const osc = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();

                    const baseFreq = 420 + ((x + y) % 7) * 45;
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(baseFreq, t);
                    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.4, t + 0.045);

                    filter.type = 'lowpass';
                    filter.frequency.setValueAtTime(1200, t);

                    gain.gain.setValueAtTime(0.12, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);

                    osc.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.sfxBus);

                    osc.start(t);
                    osc.stop(t + 0.045);
                } catch (e) { }
            }

            playDryFire() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    if (this.sfxStyle === 'lolo') {
                        const osc = this.ctx.createOscillator();
                        const gain = this.ctx.createGain();
                        this._setPulseOsc(osc, 0.125);
                        osc.frequency.setValueAtTime(110, t);
                        gain.gain.setValueAtTime(0.0001, t);
                        gain.gain.linearRampToValueAtTime(0.065, t + 0.003);
                        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
                        osc.connect(gain);
                        gain.connect(this.sfxBus);
                        osc.start(t);
                        osc.stop(t + 0.048);
                        return;
                    }
                    // Sharp metallic click + low buzz
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(180, t);
                    osc.frequency.exponentialRampToValueAtTime(60, t + 0.07);
                    gain.gain.setValueAtTime(0.15, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
                    osc.connect(gain);
                    gain.connect(this.sfxBus);
                    osc.start(t);
                    osc.stop(t + 0.07);
                } catch (e) { }
            }

            playStageWarp() {
                if (!this.sfxEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const t = this.ctx.currentTime;
                    const osc = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();

                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(140, t);
                    osc.frequency.exponentialRampToValueAtTime(1280, t + 0.28);

                    filter.type = 'lowpass';
                    filter.frequency.setValueAtTime(400, t);
                    filter.frequency.exponentialRampToValueAtTime(3200, t + 0.28);
                    filter.Q.setValueAtTime(3.5, t);

                    gain.gain.setValueAtTime(0.18, t);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

                    osc.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.sfxBus);
                    gain.connect(this.delaySend);

                    osc.start(t);
                    osc.stop(t + 0.28);
                } catch (e) { }
            }

            initUiSoundHooks() {
                if (this._uiHooksBound || typeof document === 'undefined') return;
                this._uiHooksBound = true;

                // 1. Tactile click feedback for buttons, toggles, and options
                document.addEventListener('click', (e) => {
                    const el = e.target && e.target.closest ? e.target.closest('button, .btn-action, [role="button"], select, input[type="radio"], input[type="checkbox"]') : null;
                    if (el) {
                        this.playUiClick();
                    }
                }, true);

                // 2. High-tech subtle glass ping on hover (throttled to 60ms)
                let lastHoverTime = 0;
                document.addEventListener('mouseover', (e) => {
                    const el = e.target && e.target.closest ? e.target.closest('button, .btn-action, .palette-chip, .cursor-pointer') : null;
                    if (el) {
                        const now = Date.now();
                        if (now - lastHoverTime > 60) {
                            lastHoverTime = now;
                            this.playUiHover();
                        }
                    }
                }, true);
            }

            /* --- Studio 128-Step Multi-Section Lookahead BGM Engine --- */

            connectStereo(srcNode, pan, destNode) {
                const target = destNode || this.duckBus || this.bgmBus;
                if (!srcNode || !target || !this.ctx) return;
                if (typeof this.ctx.createStereoPanner === 'function' && pan) {
                    const p = this.ctx.createStereoPanner();
                    p.pan.setValueAtTime(Math.max(-0.95, Math.min(0.95, pan)), this.ctx.currentTime || 0);
                    srcNode.connect(p);
                    p.connect(target);
                } else {
                    srcNode.connect(target);
                }
            }

            buildStudioTracks() {
                const wrapToRange = (midi, low, high) => {
                    let m = Number(midi) || 60;
                    while (m < low) m += 12;
                    while (m > high) m -= 12;
                    return m;
                };

                const DRY_VOICES = new Set(['lolo_nes', 'retro_duo', 'clav_funk', 'reed_duet', 'wood_marimba', 'harpsichord']);

                // Build authentic 8-bar (128 x 16th-note) non-pulsing arrangements across 16 unique tracks
                const build = (cfg) => {
                    const len = 128;
                    const voice = cfg.voice || 'warm_analog';
                    const bass = new Array(len).fill(0);
                    const lead = new Array(len).fill(0);
                    const harmony = new Array(len).fill(0);
                    const perc = new Array(len).fill(0);
                    const padTriggers = new Array(len).fill(null);

                    const bassPattern = cfg.bassPattern || [0,-1,-1,-1, -1,-1,-1,-1, 7,-1,-1,-1, -1,-1,-1,-1];
                    const harmonyPattern = cfg.harmonyPattern || null;
                    const percPattern = cfg.percPattern || [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0];

                    for (let bar = 0; bar < 8; bar++) {
                        const chord = cfg.chords[bar % cfg.chords.length];
                        const nextChord = cfg.chords[(bar + 1) % cfg.chords.length];
                        const prevChord = bar > 0 ? cfg.chords[(bar - 1) % cfg.chords.length] : null;
                        const barOff = bar * 16;

                        // Steady chord voicing (MIDI 55..74), merged across consecutive identical bars
                        if (!DRY_VOICES.has(voice)) {
                            const curKey = chord.slice(0, 4).join(',');
                            const prevKey = prevChord ? prevChord.slice(0, 4).join(',') : '';
                            if (curKey !== prevKey) {
                                const seenPc = new Set();
                                const voicedPad = [];
                                chord.forEach((raw) => {
                                    const pc = ((raw % 12) + 12) % 12;
                                    if (!seenPc.has(pc)) {
                                        seenPc.add(pc);
                                        voicedPad.push(wrapToRange(raw, 55, 74));
                                    }
                                });
                                const nextKey = nextChord.slice(0, 4).join(',');
                                const steps = (bar < 7 && nextKey === curKey) ? 32 : 16;
                                padTriggers[barOff] = { notes: voicedPad, steps };
                            }
                        }

                        // 100% Chord-Locked Sustained Bassline
                        const bassRoot = wrapToRange(chord[0], 36, 47);
                        const bass3rd = wrapToRange(chord[1] !== undefined ? chord[1] : chord[0], bassRoot + 1, bassRoot + 12);
                        const bass5th = wrapToRange(chord[2] !== undefined ? chord[2] : chord[0] + 7, bassRoot + 1, bassRoot + 12);
                        const bass7th = wrapToRange(chord[3] !== undefined ? chord[3] : chord[0] + 12, bassRoot + 1, bassRoot + 12);

                        for (let s = 0; s < 16; s++) {
                            const bp = bassPattern[s % bassPattern.length];
                            if (bp >= 0) {
                                if (bp === 0) bass[barOff + s] = bassRoot;
                                else if (bp === 12) bass[barOff + s] = wrapToRange(bassRoot + 12, 36, 55);
                                else if (bp === 7) bass[barOff + s] = wrapToRange(bass5th, 36, 55);
                                else if (bp === 3 || bp === 4 || bp === 15) bass[barOff + s] = wrapToRange(bass3rd, 36, 55);
                                else if (bp === 10 || bp === 5) bass[barOff + s] = wrapToRange(bass7th, 36, 55);
                                else bass[barOff + s] = bassRoot;
                            }
                        }

                        // Sparse sustained counter-harmony ONLY when configured (duet/baroque voices)
                        if (Array.isArray(harmonyPattern)) {
                            for (let s = 0; s < 16; s++) {
                                const hp = harmonyPattern[s % harmonyPattern.length];
                                if (hp >= 0) {
                                    const tone = chord[hp % chord.length];
                                    harmony[barOff + s] = wrapToRange(tone, 55, 72);
                                }
                            }
                        }

                        // Exact percussion pattern without forced fills or continuous hat loops
                        for (let s = 0; s < 16; s++) {
                            perc[barOff + s] = percPattern[s % percPattern.length] || 0;
                        }
                    }

                    // Overlay full 8-bar melody (A section 0..63, B section 64..127)
                    const mA = cfg.melodyA || [];
                    const mB = cfg.melodyB || mA;
                    for (let i = 0; i < 64; i++) {
                        lead[i] = mA[i] || 0;
                        lead[64 + i] = mB[i] || 0;
                    }

                    return {
                        name: cfg.name,
                        style: cfg.style,
                        voice,
                        bpm: cfg.bpm,
                        root: cfg.root || (cfg.chords && cfg.chords[0] ? cfg.chords[0][0] : 60),
                        swing: cfg.swing || 0,
                        chords: cfg.chords,
                        bass,
                        lead,
                        harmony,
                        arp: harmony,
                        perc,
                        padTriggers,
                        sectionNames: ['THEME A', 'THEME A2', 'BRIDGE B', 'REPRISE']
                    };
                };

                return [
                    // 0. Midnight Cruise — Smooth Legato Analog Synth + Slow Groove
                    build({
                        name: 'Midnight Cruise', style: 'synthwave', voice: 'warm_analog', bpm: 96,
                        chords: [
                            [57, 60, 64, 71], [57, 60, 64, 71], [53, 57, 60, 64], [53, 57, 60, 64],
                            [60, 64, 67, 74], [55, 59, 62, 67], [53, 57, 60, 64], [52, 56, 59, 64]
                        ],
                        bassPattern: [0,-1,-1,-1, -1,-1,-1,-1, 7,-1,-1,-1, -1,-1,-1,-1],
                        percPattern: [1,0,0,0, 0,0,0,0, 2,0,0,0, 0,0,0,0],
                        melodyA: [
                            69,0,0,72, 0,0,76,0, 74,0,72,0, 71,0,67,0,
                            69,0,0,72, 0,0,79,0, 76,0,74,0, 72,0,0,0,
                            65,0,0,69, 0,0,72,0, 76,0,74,0, 72,0,69,0,
                            71,0,0,74, 0,0,76,0, 74,0,72,0, 71,0,67,0
                        ],
                        melodyB: [
                            72,0,0,76, 0,0,79,0, 81,0,79,0, 76,0,74,0,
                            74,0,0,76, 0,0,79,0, 83,0,81,0, 79,0,74,0,
                            77,0,0,76, 0,0,74,0, 72,0,74,0, 76,0,0,0,
                            76,0,74,0, 72,0,71,0, 69,0,71,0, 76,0,0,0
                        ]
                    }),
                    // 1. Velvet Lounge — Jazz Rhodes Electric Piano + Walking Bass + Brush Taps
                    build({
                        name: 'Velvet Lounge', style: 'lofi', voice: 'jazz_rhodes', bpm: 88, swing: 0.12,
                        chords: [
                            [52, 55, 59, 62], [52, 55, 59, 62], [53, 57, 60, 64], [55, 59, 62, 67],
                            [52, 55, 59, 64], [57, 60, 64, 67], [55, 59, 62, 65], [53, 57, 59, 64]
                        ],
                        bassPattern: [0,-1,-1,-1, 3,-1,-1,-1, 7,-1,-1,-1, 10,-1,-1,-1],
                        percPattern: [1,0,0,0, 0,0,3,0, 5,0,0,0, 0,0,3,0],
                        melodyA: [
                            64,0,0,0, 67,0,0,64, 71,0,0,67, 65,0,64,0,
                            64,0,67,0, 71,0,72,0, 71,0,67,0, 64,0,0,0,
                            65,0,0,0, 69,0,0,65, 72,0,0,69, 67,0,65,0,
                            67,0,71,0, 74,0,72,0, 71,0,67,0, 64,0,0,0
                        ],
                        melodyB: [
                            76,0,0,74, 72,0,71,0, 67,0,71,0, 76,0,0,0,
                            77,0,0,76, 74,0,72,0, 71,0,72,0, 74,0,0,0,
                            79,0,76,0, 74,0,72,0, 71,0,69,0, 67,0,64,0,
                            65,0,67,0, 71,0,72,0, 76,0,74,0, 71,0,0,0
                        ]
                    }),
                    // 2. Neon Rain — Solo Electric Grand Piano Nocturne (Drumless)
                    build({
                        name: 'Neon Rain', style: 'lofi', voice: 'grand_epiano', bpm: 74, swing: 0.06,
                        chords: [
                            [53, 57, 60, 67], [52, 55, 59, 62], [50, 53, 57, 64], [48, 52, 55, 62],
                            [53, 57, 60, 64], [52, 55, 59, 64], [50, 53, 57, 60], [55, 59, 62, 65]
                        ],
                        bassPattern: [0,-1,-1,-1, -1,-1,-1,-1, -1,-1,-1,-1, -1,-1,-1,-1],
                        percPattern: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                        melodyA: [
                            72,0,0,76, 0,0,74,0, 71,0,0,0, 67,0,69,0,
                            69,0,0,72, 0,0,76,0, 74,0,0,0, 72,0,0,0,
                            69,0,72,0, 74,0,0,76, 72,0,0,0, 67,0,0,0,
                            65,0,69,0, 72,0,0,71, 67,0,0,0, 64,0,0,0
                        ],
                        melodyB: [
                            76,0,0,79, 0,0,76,0, 74,0,72,0, 71,0,0,0,
                            74,0,0,76, 0,0,79,0, 76,0,0,0, 72,0,0,0,
                            72,0,74,0, 76,0,79,0, 76,0,74,0, 72,0,69,0,
                            67,0,0,71, 0,0,74,0, 72,0,0,0, 0,0,0,0
                        ]
                    }),
                    // 3. 8-Bit Meadow — Cheerful 2-Voice Retro Chip Duet (Drumless)
                    build({
                        name: '8-Bit Meadow', style: 'chiptune', voice: 'retro_duo', bpm: 118,
                        chords: [
                            [48, 51, 55, 58], [44, 48, 51, 55], [51, 55, 58, 62], [43, 47, 50, 53],
                            [48, 51, 55, 60], [41, 44, 48, 51], [44, 48, 51, 55], [43, 47, 50, 55]
                        ],
                        bassPattern:    [0,-1,-1,-1, 7,-1,-1,-1, 0,-1,-1,-1, 7,-1,-1,-1],
                        harmonyPattern: [1,-1,-1,-1, -1,-1,-1,-1, 2,-1,-1,-1, -1,-1,-1,-1],
                        percPattern:    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                        melodyA: [
                            72,0,75,0, 79,0,75,0, 80,0,79,0, 75,0,72,0,
                            74,0,75,0, 79,0,82,0, 79,0,77,0, 75,0,74,0,
                            72,0,75,0, 79,0,84,0, 82,0,79,0, 77,0,75,0,
                            74,0,77,0, 79,0,77,0, 74,0,71,0, 67,0,0,0
                        ],
                        melodyB: [
                            84,0,82,0, 79,0,75,0, 77,0,79,0, 80,0,79,0,
                            77,0,75,0, 74,0,72,0, 75,0,77,0, 79,0,0,0,
                            80,0,82,0, 84,0,82,0, 79,0,75,0, 77,0,79,0,
                            83,0,82,0, 79,0,77,0, 74,0,71,0, 72,0,0,0
                        ]
                    }),
                    // 4. Horizon Glide — Breathy Crystal Flute + Soft Steady Pad
                    build({
                        name: 'Horizon Glide', style: 'ambient', voice: 'crystal_flute', bpm: 104,
                        chords: [
                            [54, 57, 61, 68], [50, 54, 57, 61], [59, 62, 66, 69], [49, 53, 56, 59],
                            [54, 57, 61, 64], [50, 54, 57, 61], [59, 62, 66, 73], [49, 53, 56, 61]
                        ],
                        bassPattern: [0,-1,-1,-1, -1,-1,-1,-1, -1,-1,-1,-1, -1,-1,-1,-1],
                        percPattern: [0,0,0,0, 0,0,0,0, 3,0,0,0, 0,0,0,0],
                        melodyA: [
                            78,0,0,0, 76,0,0,73, 0,0,71,0, 0,0,69,0,
                            73,0,0,0, 76,0,0,78, 0,0,81,0, 0,0,78,0,
                            74,0,0,0, 76,0,0,74, 0,0,73,0, 0,0,71,0,
                            73,0,0,76, 0,0,77,0, 0,0,73,0, 0,0,0,0
                        ],
                        melodyB: [
                            81,0,0,0, 78,0,0,76, 0,0,73,0, 0,0,76,0,
                            78,0,0,0, 81,0,0,83, 0,0,85,0, 0,0,81,0,
                            79,0,0,78, 0,0,74,0, 73,0,71,0, 69,0,0,0,
                            73,0,77,0, 80,0,85,0, 81,0,78,0, 0,0,0,0
                        ]
                    }),
                    // 5. Deep Void — Cosmic Space Ambient (Drumless Whole-Note Drone)
                    build({
                        name: 'Deep Void', style: 'ambient', voice: 'space_ambient', bpm: 64,
                        chords: [
                            [50, 53, 57, 64], [46, 50, 53, 60], [55, 58, 62, 69], [45, 50, 52, 57],
                            [50, 53, 57, 60], [46, 50, 53, 57], [55, 58, 62, 65], [45, 49, 52, 55]
                        ],
                        bassPattern: [0,-1,-1,-1, -1,-1,-1,-1, -1,-1,-1,-1, -1,-1,-1,-1],
                        percPattern: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                        melodyA: [
                            69,0,0,0, 74,0,0,0, 72,0,0,0, 69,0,0,0,
                            70,0,0,0, 74,0,0,0, 77,0,0,0, 76,0,0,0,
                            74,0,0,0, 79,0,0,0, 77,0,0,0, 74,0,0,0,
                            76,0,0,0, 72,0,0,0, 69,0,0,0, 0,0,0,0
                        ],
                        melodyB: [
                            81,0,0,0, 79,0,0,0, 77,0,0,0, 74,0,0,0,
                            77,0,0,0, 76,0,0,0, 74,0,0,0, 70,0,0,0,
                            79,0,0,0, 77,0,0,0, 76,0,0,0, 74,0,0,0,
                            73,0,0,0, 76,0,0,0, 81,0,0,0, 0,0,0,0
                        ]
                    }),
                    // 6. Quantum Funk — Dry Crisp Clavinet + Syncopated Pocket Groove
                    build({
                        name: 'Quantum Funk', style: 'funk', voice: 'clav_funk', bpm: 106, swing: 0.08,
                        chords: [
                            [50, 53, 57, 64], [55, 59, 62, 69], [52, 55, 59, 62], [45, 49, 52, 55],
                            [50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [45, 49, 52, 57]
                        ],
                        bassPattern: [0,-1,-1,-1, -1,-1,7,-1, -1,-1,0,-1, 10,-1,-1,-1],
                        percPattern: [1,0,0,0, 2,0,0,0, 0,0,1,0, 2,0,0,0],
                        melodyA: [
                            62,62,0,65, 0,69,0,72, 74,0,72,0, 69,67,65,62,
                            67,67,0,71, 0,74,0,76, 74,0,71,0, 67,0,0,0,
                            64,64,0,67, 0,71,0,74, 76,0,74,0, 71,69,67,64,
                            69,0,73,0, 76,0,79,0, 76,0,73,0, 69,0,0,0
                        ],
                        melodyB: [
                            74,0,77,0, 81,0,79,0, 77,0,74,0, 72,0,69,0,
                            79,0,77,0, 74,0,71,0, 74,0,76,0, 79,0,0,0,
                            76,0,79,0, 83,0,81,0, 79,0,76,0, 74,0,72,0,
                            73,0,76,0, 79,0,81,0, 74,0,0,0, 0,0,0,0
                        ]
                    }),
                    // 7. Boss Protocol — Gothic Cathedral Pipe Organ + Timpani
                    build({
                        name: 'Boss Protocol', style: 'darkwave', voice: 'pipe_organ', bpm: 112,
                        chords: [
                            [48, 51, 55, 60], [44, 48, 51, 55], [41, 44, 48, 53], [43, 47, 50, 56],
                            [48, 51, 55, 62], [44, 48, 51, 56], [41, 44, 48, 55], [43, 47, 50, 59]
                        ],
                        bassPattern: [0,-1,-1,-1, -1,-1,-1,-1, 7,-1,-1,-1, -1,-1,-1,-1],
                        percPattern: [6,0,0,0, 0,0,0,0, 6,0,0,0, 0,0,0,0],
                        melodyA: [
                            60,0,61,0, 63,0,67,0, 68,0,67,0, 63,0,61,0,
                            60,0,63,0, 67,0,68,0, 72,0,68,0, 67,0,63,0,
                            65,0,68,0, 72,0,68,0, 65,0,63,0, 60,0,0,0,
                            67,0,68,0, 71,0,74,0, 71,0,68,0, 67,0,62,0
                        ],
                        melodyB: [
                            72,0,0,75, 0,0,79,0, 80,0,79,0, 75,0,72,0,
                            72,0,0,75, 0,0,80,0, 84,0,80,0, 79,0,75,0,
                            77,0,0,75, 0,0,72,0, 71,0,72,0, 74,0,0,0,
                            79,0,77,0, 75,0,74,0, 71,0,67,0, 72,0,0,0
                        ]
                    }),
                    // 8. TetroGrid Korobeiniki — Folk Accordion Musette Duet (Drumless)
                    build({
                        name: 'TetroGrid Folk', style: 'chiptune', voice: 'reed_duet', bpm: 124,
                        chords: [
                            [52, 56, 59, 64], [57, 60, 64, 69], [50, 53, 57, 62], [52, 56, 59, 64],
                            [57, 60, 64, 69], [50, 53, 57, 62], [52, 56, 59, 64], [57, 60, 64, 69]
                        ],
                        bassPattern:    [0,-1,-1,-1, 7,-1,-1,-1, 0,-1,-1,-1, 7,-1,-1,-1],
                        harmonyPattern: [1,-1,-1,-1, -1,-1,-1,-1, 2,-1,-1,-1, -1,-1,-1,-1],
                        percPattern:    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                        melodyA: [
                            76,0,71,72, 74,0,72,71, 69,0,69,72, 76,0,74,72,
                            71,0,71,72, 74,0,76,0, 72,0,69,0, 69,0,0,0,
                            0,74,0,77, 81,0,79,77, 76,0,0,72, 76,0,74,72,
                            71,0,71,72, 74,0,76,0, 72,0,69,0, 69,0,0,0
                        ],
                        melodyB: [
                            76,0,0,0, 72,0,0,0, 74,0,0,0, 71,0,0,0,
                            72,0,0,0, 69,0,0,0, 68,0,0,0, 71,0,0,0,
                            76,0,0,0, 72,0,0,0, 74,0,0,0, 71,0,0,0,
                            72,0,76,0, 81,0,0,0, 80,0,0,0, 0,0,0,0
                        ]
                    }),
                    // 9. Cyber Bros Overworld — Wooden Marimba + Pizzicato Walking Bass
                    build({
                        name: 'Cyber Bros Marimba', style: 'funk', voice: 'wood_marimba', bpm: 104, swing: 0.06,
                        chords: [
                            [48, 52, 55, 60], [53, 57, 60, 64], [55, 59, 62, 65], [48, 52, 55, 60],
                            [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 67], [48, 52, 55, 60]
                        ],
                        bassPattern: [0,-1,-1,-1, 7,-1,-1,-1, 3,-1,-1,-1, 7,-1,-1,-1],
                        percPattern: [0,0,0,0, 3,0,0,0, 0,0,0,0, 3,0,0,0],
                        melodyA: [
                            76,76,0,76, 0,72,76,0, 79,0,0,0, 67,0,0,0,
                            72,0,0,67, 0,0,64,0, 0,69,0,71, 0,70,69,0,
                            67,0,76,0, 79,0,81,0, 77,79,0,76, 0,72,74,71,
                            72,0,0,67, 0,0,64,0, 0,69,0,71, 0,70,69,0
                        ],
                        melodyB: [
                            67,0,76,0, 79,0,81,0, 77,79,0,76, 0,72,74,71,
                            0,0,79,78, 77,75,0,76, 0,68,69,72, 0,69,72,74,
                            0,0,79,78, 77,75,0,76, 0,84,0,84, 84,0,0,0,
                            0,0,75,0, 74,0,0,72, 0,0,0,0, 0,0,0,0
                        ]
                    }),
                    // 10. Heroic Legend — Warm French Horn Brass + String Choir + Timpani
                    build({
                        name: 'Heroic Legend Brass', style: 'synthwave', voice: 'french_horn', bpm: 106,
                        chords: [
                            [46, 50, 53, 58], [46, 50, 53, 58], [44, 48, 51, 55], [46, 50, 53, 58],
                            [51, 55, 58, 62], [53, 57, 60, 65], [50, 53, 57, 62], [46, 50, 53, 58]
                        ],
                        bassPattern: [0,-1,-1,-1, -1,-1,-1,-1, 7,-1,-1,-1, -1,-1,-1,-1],
                        percPattern: [6,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                        melodyA: [
                            70,0,0,0, 65,0,0,70, 70,72,74,75, 77,0,0,0,
                            77,0,77,79, 80,0,82,0, 82,0,0,82, 80,79,77,0,
                            79,0,0,77, 75,0,0,0, 75,77,79,0, 77,0,75,0,
                            74,0,74,75, 77,0,0,0, 74,0,72,0, 74,0,0,0
                        ],
                        melodyB: [
                            70,0,0,0, 65,0,70,0, 77,0,74,0, 70,0,0,0,
                            79,0,0,77, 75,0,72,0, 77,0,75,0, 74,0,0,0,
                            82,0,80,0, 79,0,77,0, 75,0,74,0, 72,0,0,0,
                            77,0,79,0, 82,0,84,0, 82,0,0,0, 0,0,0,0
                        ]
                    }),
                    // 11. Cyber Fortress — Melodic Twin-Lead Rock Synth
                    build({
                        name: 'Cyber Fortress Lead', style: 'synthwave', voice: 'twin_lead', bpm: 126,
                        chords: [
                            [50, 53, 57, 62], [46, 50, 53, 58], [48, 52, 55, 60], [50, 53, 57, 62],
                            [53, 57, 60, 65], [48, 52, 55, 60], [46, 50, 53, 58], [45, 49, 52, 57]
                        ],
                        bassPattern:    [0,-1,-1,-1, 7,-1,-1,-1, 0,-1,-1,-1, 7,-1,-1,-1],
                        harmonyPattern: [1,-1,-1,-1, -1,-1,-1,-1, 2,-1,-1,-1, -1,-1,-1,-1],
                        percPattern:    [1,0,0,0, 2,0,0,0, 1,0,0,0, 2,0,0,0],
                        melodyA: [
                            74,0,74,0, 77,0,79,0, 81,0,79,0, 77,0,74,0,
                            74,0,77,0, 81,0,84,0, 81,0,79,0, 77,0,74,0,
                            72,0,74,0, 77,0,79,0, 77,0,74,0, 72,0,69,0,
                            74,0,77,0, 79,0,81,0, 79,0,77,0, 74,0,0,0
                        ],
                        melodyB: [
                            81,0,84,0, 86,0,84,0, 81,0,79,0, 77,0,74,0,
                            77,0,79,0, 81,0,84,0, 81,0,79,0, 76,0,72,0,
                            74,0,77,0, 82,0,81,0, 79,0,77,0, 74,0,72,0,
                            69,0,73,0, 76,0,81,0, 79,0,76,0, 74,0,0,0
                        ]
                    }),
                    // 12. Gothic Castle — Baroque Plucked Harpsichord (Drumless)
                    build({
                        name: 'Gothic Harpsichord', style: 'darkwave', voice: 'harpsichord', bpm: 112,
                        chords: [
                            [50, 53, 57, 62], [48, 52, 55, 60], [46, 50, 53, 58], [45, 49, 52, 57],
                            [50, 53, 57, 64], [55, 58, 62, 67], [46, 50, 53, 58], [45, 49, 52, 55]
                        ],
                        bassPattern:    [0,-1,-1,-1, 7,-1,-1,-1, 3,-1,-1,-1, 7,-1,-1,-1],
                        harmonyPattern: [1,-1,-1,-1, 2,-1,-1,-1, 1,-1,-1,-1, 2,-1,-1,-1],
                        percPattern:    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                        melodyA: [
                            74,0,74,0, 77,76,74,73, 74,0,76,0, 77,0,81,0,
                            79,0,77,0, 76,0,74,0, 76,0,72,0, 69,0,0,0,
                            74,0,77,0, 81,0,82,0, 81,0,79,0, 77,0,74,0,
                            73,0,76,0, 81,0,79,0, 76,0,73,0, 74,0,0,0
                        ],
                        melodyB: [
                            86,0,84,0, 82,0,81,0, 79,0,77,0, 76,0,74,0,
                            79,0,82,0, 86,0,84,0, 81,0,79,0, 77,0,0,0,
                            82,0,81,0, 79,0,77,0, 76,0,74,0, 72,0,70,0,
                            69,0,73,0, 76,0,81,0, 85,0,81,0, 74,0,0,0
                        ]
                    }),
                    // 13. Cyber Velocity — 16-Bit Arcade YM2612 FM Brass
                    build({
                        name: 'Cyber Velocity 16-Bit', style: 'funk', voice: 'fm_brass', bpm: 118, swing: 0.05,
                        chords: [
                            [51, 55, 58, 62], [53, 56, 60, 63], [55, 58, 62, 67], [46, 50, 53, 58],
                            [44, 48, 51, 55], [46, 50, 53, 58], [48, 51, 55, 58], [46, 50, 53, 56]
                        ],
                        bassPattern: [0,-1,-1,-1, 7,-1,-1,-1, 0,-1,-1,-1, 10,-1,-1,-1],
                        percPattern: [1,0,0,0, 2,0,0,0, 1,0,0,0, 2,0,0,0],
                        melodyA: [
                            75,0,77,0, 79,0,0,79, 77,0,75,0, 74,0,0,0,
                            75,0,77,0, 79,0,0,82, 80,0,79,0, 77,0,0,0,
                            79,0,82,0, 84,0,82,0, 79,0,77,0, 75,0,74,0,
                            70,0,74,0, 77,0,79,0, 77,0,75,0, 74,0,0,0
                        ],
                        melodyB: [
                            80,0,82,0, 84,0,0,82, 80,0,79,0, 77,0,0,0,
                            79,0,80,0, 82,0,0,80, 79,0,77,0, 75,0,0,0,
                            84,0,82,0, 79,0,77,0, 75,0,77,0, 79,0,82,0,
                            84,0,82,0, 79,0,77,0, 75,0,0,0, 0,0,0,0
                        ]
                    }),
                    // 14. Original Lolo: Castle 8-Bit (Pure 3-Voice NES 2A03 — Drumless, Zero Pulsing)
                    build({
                        name: 'Lolo Castle 8-Bit', style: 'nes2a03', voice: 'lolo_nes', bpm: 98,
                        root: 57,
                        chords: [
                            [57, 60, 64, 69], [53, 57, 60, 65], [50, 53, 57, 62], [52, 56, 59, 62],
                            [57, 60, 64, 69], [55, 59, 62, 67], [53, 57, 60, 64], [52, 56, 59, 62]
                        ],
                        bassPattern:    [0,-1,-1,-1, 7,-1,-1,-1, 3,-1,-1,-1, 7,-1,-1,-1],
                        harmonyPattern: [1,-1,-1,-1, -1,-1,-1,-1, 2,-1,-1,-1, -1,-1,-1,-1],
                        percPattern:    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                        melodyA: [
                            69,0,72,0, 76,0,72,0, 69,0,71,0, 72,0,69,0,
                            77,0,76,0, 74,0,72,0, 69,0,72,0, 77,0,0,0,
                            74,0,77,0, 81,0,77,0, 74,0,72,0, 69,0,74,0,
                            76,0,74,0, 72,0,71,0, 68,0,71,0, 76,0,0,0
                        ],
                        melodyB: [
                            81,0,79,0, 76,0,72,0, 69,0,72,0, 76,0,81,0,
                            79,0,77,0, 74,0,71,0, 67,0,71,0, 74,0,79,0,
                            77,0,76,0, 72,0,69,0, 65,0,69,0, 72,0,76,0,
                            74,0,72,0, 71,0,68,0, 71,0,74,0, 76,0,0,0
                        ]
                    }),
                    // 15. Original Lolo: Castle (Music Box & String Ensemble — Drumless)
                    build({
                        name: 'Lolo Castle Music Box', style: 'ambient', voice: 'music_box', bpm: 96,
                        root: 57,
                        chords: [
                            [57, 60, 64, 69], [53, 57, 60, 65], [50, 53, 57, 62], [52, 56, 59, 62],
                            [57, 60, 64, 69], [55, 59, 62, 67], [53, 57, 60, 64], [52, 56, 59, 62]
                        ],
                        bassPattern: [0,-1,-1,-1, -1,-1,-1,-1, -1,-1,-1,-1, -1,-1,-1,-1],
                        percPattern: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                        melodyA: [
                            69,0,72,0, 76,0,72,0, 69,0,71,0, 72,0,69,0,
                            77,0,76,0, 74,0,72,0, 69,0,72,0, 77,0,0,0,
                            74,0,77,0, 81,0,77,0, 74,0,72,0, 69,0,74,0,
                            76,0,74,0, 72,0,71,0, 68,0,71,0, 76,0,0,0
                        ],
                        melodyB: [
                            81,0,79,0, 76,0,72,0, 69,0,72,0, 76,0,81,0,
                            79,0,77,0, 74,0,71,0, 67,0,71,0, 74,0,79,0,
                            77,0,76,0, 72,0,69,0, 65,0,69,0, 72,0,76,0,
                            74,0,72,0, 71,0,68,0, 71,0,74,0, 76,0,0,0
                        ]
                    })
                ];
            }

            getCurrentTrackMeta() {
                if (!this.tracks || !this.tracks.length) {
                    this.tracks = this.buildStudioTracks();
                }
                const track = this.tracks[this.currentBgmTrack] || this.tracks[14] || this.tracks[0];
                const step128 = this.bgmStep % 128;
                const bar = Math.floor(step128 / 16);
                const sectionNames = track.sectionNames || ['INTRO', 'HOOK A', 'ANTHEM B', 'DROP'];
                const section = sectionNames[Math.min(3, Math.floor(bar / 2))];
                const reactiveMult = (this.reactiveEnabled && this.tensionState === 'overdrive') ? 1.06 : 1.0;
                const liveBpm = this.isCombatTempo
                    ? Math.min(185, Math.floor(track.bpm * 1.2))
                    : Math.round(track.bpm * reactiveMult);
                return {
                    index: this.currentBgmTrack,
                    name: track.name,
                    style: track.style,
                    bpm: liveBpm,
                    section,
                    step: step128,
                    tensionState: this.tensionState,
                    reactiveEnabled: this.reactiveEnabled,
                    sfxStyle: this.sfxStyle
                };
            }

            nextTrack() {
                if (!this.tracks || !this.tracks.length) this.tracks = this.buildStudioTracks();
                const nextIdx = (this.currentBgmTrack + 1) % this.tracks.length;
                if (this.bgmEnabled) this.startBGM(nextIdx);
                else this.currentBgmTrack = nextIdx;
                this.saveSettings();
                return this.currentBgmTrack;
            }

            prevTrack() {
                if (!this.tracks || !this.tracks.length) this.tracks = this.buildStudioTracks();
                const prevIdx = (this.currentBgmTrack - 1 + this.tracks.length) % this.tracks.length;
                if (this.bgmEnabled) this.startBGM(prevIdx);
                else this.currentBgmTrack = prevIdx;
                this.saveSettings();
                return this.currentBgmTrack;
            }

            startBGM(trackIndex = this.currentBgmTrack) {
                this.tracks = this.buildStudioTracks();
                const parsed = parseInt(trackIndex, 10);
                this.currentBgmTrack = Number.isFinite(parsed) && parsed >= 0 && parsed < this.tracks.length ? parsed : 14;
                this.stopBGM();
                if (!this.bgmEnabled) return;

                this.init();
                if (this.ctx && this.ctx.state === 'suspended') {
                    try { this.ctx.resume(); } catch (e) { }
                }

                const currentTrack = this.tracks[this.currentBgmTrack] || this.tracks[14] || this.tracks[0];
                const reactiveMult = (this.reactiveEnabled && this.tensionState === 'overdrive') ? 1.06 : 1.0;
                this.stepDuration = (60 / (currentTrack.bpm * reactiveMult) / 4);
                this._lastSidechainTime = -1;

                if (this.ctx) {
                    const now = this.ctx.currentTime || 0;
                    this._ensureSessionBuses(now);
                    const dotted8th = Math.min(0.48, Math.max(0.11, (60 / currentTrack.bpm) * 0.75));
                    if (this.delayL) this.delayL.delayTime.setValueAtTime(dotted8th, now);
                    if (this.delayR) this.delayR.delayTime.setValueAtTime(dotted8th * 0.98, now);
                }

                this.bgmStep = 0;
                this.nextNoteTime = (this.ctx ? this.ctx.currentTime : 0) + 0.05;

                const schedulerTick = () => {
                    if (!this.bgmEnabled || !this.ctx) return;
                    const ct = this.ctx.currentTime || 0;
                    if (this.nextNoteTime < ct) {
                        this.nextNoteTime = ct + 0.02;
                    }
                    while (this.nextNoteTime < ct + this.lookahead) {
                        const stepIdx = this.bgmStep;
                        const swingShift = (stepIdx % 2 === 1 && currentTrack.swing) ? (this.stepDuration * currentTrack.swing) : 0;
                        this.scheduleStep(currentTrack, stepIdx, this.nextNoteTime + swingShift, this.stepDuration);
                        this.nextNoteTime += this.stepDuration;
                        this.bgmStep++;
                    }
                };
                schedulerTick.__gmAllowWhilePaused = true;
                this.bgmTimer = setInterval(schedulerTick, this.scheduleInterval);
            }

            setCombatTempo(isCombat = true) {
                this.isCombatTempo = isCombat;
                if (this.tracks && this.tracks[this.currentBgmTrack]) {
                    const baseBpm = this.tracks[this.currentBgmTrack].bpm;
                    const targetBpm = isCombat ? Math.min(185, Math.floor(baseBpm * 1.2)) : baseBpm;
                    this.stepDuration = (60 / targetBpm / 4);
                }
            }

            schedulePadChord(time, dur, chordOrObj, voice) {
                if (!this.ctx || !chordOrObj) return;
                if (voice === 'lolo_nes' || voice === 'retro_duo' || voice === 'clav_funk' || voice === 'reed_duet' || voice === 'wood_marimba' || voice === 'harpsichord') return;
                const chordNotes = Array.isArray(chordOrObj) ? chordOrObj : chordOrObj.notes;
                if (!chordNotes || !chordNotes.length) return;
                const bus = this.bgmSessionBus || this.bgmBus;
                const totalDur = Math.max(0.45, dur * 0.96);
                const detunes = [-4, 4];
                const pans = [-0.42, -0.14, 0.14, 0.42];
                const voiceLevel = voice === 'space_ambient' ? 0.018 : (voice === 'pipe_organ' ? 0.014 : 0.011);

                const padHp = this.ctx.createBiquadFilter();
                padHp.type = 'highpass';
                padHp.frequency.setValueAtTime(220, time);

                // Steady constant warm lowpass (ZERO rhythmic wah-wah filter swell)
                const padFilter = this.ctx.createBiquadFilter();
                padFilter.type = 'lowpass';
                const steadyCutoff = voice === 'space_ambient' ? 1050 : (voice === 'pipe_organ' ? 1800 : 1300);
                padFilter.frequency.setValueAtTime(steadyCutoff, time);

                const padGain = this.ctx.createGain();
                padGain.gain.setValueAtTime(0.0001, time);
                padGain.gain.linearRampToValueAtTime(voiceLevel, time + Math.min(0.28, totalDur * 0.25));
                padGain.gain.setValueAtTime(voiceLevel, time + totalDur * 0.72);
                padGain.gain.exponentialRampToValueAtTime(0.0001, time + totalDur);

                padHp.connect(padFilter);
                padFilter.connect(padGain);
                padGain.connect(bus);
                this.sendBgmFx(padGain, voice === 'space_ambient' ? 0.20 : 0.14, 0);

                chordNotes.slice(0, 4).forEach((midi, idx) => {
                    let m = midi;
                    while (m < 55) m += 12;
                    while (m > 74) m -= 12;
                    const freq = Math.max(80, mtof(m));

                    const oscA = this.ctx.createOscillator();
                    oscA.type = voice === 'pipe_organ' ? 'sawtooth' : 'triangle';
                    oscA.frequency.setValueAtTime(freq, time);
                    oscA.detune.setValueAtTime(detunes[0], time);

                    const oscB = this.ctx.createOscillator();
                    oscB.type = (voice === 'jazz_rhodes' || voice === 'grand_epiano' || voice === 'space_ambient' || voice === 'music_box') ? 'sine' : 'triangle';
                    oscB.frequency.setValueAtTime(voice === 'pipe_organ' ? freq * 2 : freq, time);
                    oscB.detune.setValueAtTime(detunes[1], time);

                    const gB = this.ctx.createGain();
                    gB.gain.setValueAtTime(voice === 'pipe_organ' ? 0.35 : 0.55, time);
                    oscB.connect(gB);

                    this.connectStereo(oscA, pans[idx % pans.length], padHp);
                    this.connectStereo(gB, -pans[idx % pans.length], padHp);
                    oscA.start(time);
                    oscB.start(time);
                    oscA.stop(time + totalDur + 0.02);
                    oscB.stop(time + totalDur + 0.02);
                });
            }

            scheduleStudioBass(time, dur, midiNote, voice) {
                if (!this.ctx || !midiNote) return;
                const freq = Math.max(28, mtof(midiNote));
                const bus = this.bgmSessionBus || this.bgmBus;
                const gateDur = Math.max(0.08, dur * 0.92);

                if (voice === 'lolo_nes' || voice === 'retro_duo' || voice === 'reed_duet') {
                    // Clean sustained NES 2A03 / acoustic triangle walking bass
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(freq, time);
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.072, time + 0.006);
                    gain.gain.setValueAtTime(0.064, time + gateDur * 0.72);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + gateDur);
                    osc.connect(gain);
                    gain.connect(bus);
                    osc.start(time);
                    osc.stop(time + gateDur + 0.015);
                } else if (voice === 'clav_funk' || voice === 'fm_brass') {
                    // Crisp smooth FM upright/electric bass
                    const car = this.ctx.createOscillator();
                    const mod = this.ctx.createOscillator();
                    const modGain = this.ctx.createGain();
                    const gain = this.ctx.createGain();
                    car.type = 'triangle';
                    mod.type = 'sine';
                    car.frequency.setValueAtTime(freq, time);
                    mod.frequency.setValueAtTime(freq * 2, time);
                    modGain.gain.setValueAtTime(freq * 2.2, time);
                    modGain.gain.exponentialRampToValueAtTime(Math.max(8, freq * 0.2), time + Math.min(0.28, gateDur * 0.6));
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.060, time + 0.006);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + gateDur);
                    mod.connect(modGain);
                    modGain.connect(car.frequency);
                    car.connect(gain);
                    gain.connect(bus);
                    car.start(time);
                    mod.start(time);
                    car.stop(time + gateDur + 0.015);
                    mod.stop(time + gateDur + 0.015);
                } else if (voice === 'pipe_organ' || voice === 'harpsichord' || voice === 'french_horn' || voice === 'warm_analog' || voice === 'twin_lead') {
                    // Rich warm sustained analog / cello pedal bass (no spiky resonant sweep)
                    const osc1 = this.ctx.createOscillator();
                    const sub = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();
                    osc1.type = 'triangle';
                    sub.type = 'sine';
                    osc1.frequency.setValueAtTime(freq, time);
                    sub.frequency.setValueAtTime(Math.max(28, freq * 0.5), time);
                    filter.type = 'lowpass';
                    filter.frequency.setValueAtTime(Math.max(180, freq * 2.8), time);
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.056, time + 0.015);
                    gain.gain.setValueAtTime(0.050, time + gateDur * 0.72);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + gateDur);
                    osc1.connect(filter);
                    sub.connect(filter);
                    filter.connect(gain);
                    gain.connect(bus);
                    osc1.start(time);
                    sub.start(time);
                    osc1.stop(time + gateDur + 0.02);
                    sub.stop(time + gateDur + 0.02);
                } else {
                    // Pure Fretless / Pizzicato Sine Warm Sub Bass ('jazz_rhodes', 'grand_epiano', 'crystal_flute', 'space_ambient', 'wood_marimba', 'music_box')
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(freq, time);
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.068, time + 0.014);
                    gain.gain.setValueAtTime(0.058, time + gateDur * 0.65);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + gateDur);
                    osc.connect(gain);
                    gain.connect(bus);
                    osc.start(time);
                    osc.stop(time + gateDur + 0.02);
                }
            }

            scheduleStudioLead(time, dur, midiNote, voice) {
                if (!this.ctx || !midiNote) return;
                const freq = Math.max(40, mtof(midiNote));
                const bus = this.bgmSessionBus || this.bgmBus;
                const gateDur = Math.max(0.08, dur * 0.90);

                if (voice === 'lolo_nes' || voice === 'retro_duo') {
                    // Authentic NES 2A03 25%-Pulse Melody Channel (clean staccato gate, dry + tiny air)
                    const osc = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();
                    this._setPulseOsc(osc, 0.25);
                    osc.frequency.setValueAtTime(freq, time);
                    filter.type = 'lowpass';
                    filter.frequency.setValueAtTime(Math.max(1200, freq * 4.8), time);
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.042, time + 0.005);
                    gain.gain.setValueAtTime(0.036, time + gateDur * 0.68);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + gateDur);
                    osc.connect(filter);
                    filter.connect(gain);
                    this.connectStereo(gain, -0.06, bus);
                    this.sendBgmFx(gain, 0.03, 0);
                    osc.start(time);
                    osc.stop(time + gateDur + 0.015);
                } else if (voice === 'music_box') {
                    // Celesta Music Box: crystalline bell fundamental + delicate 3x bell chime
                    const car = this.ctx.createOscillator();
                    const chime = this.ctx.createOscillator();
                    const chimeGain = this.ctx.createGain();
                    const gain = this.ctx.createGain();
                    car.type = 'sine';
                    chime.type = 'sine';
                    car.frequency.setValueAtTime(freq, time);
                    chime.frequency.setValueAtTime(freq * 3, time);
                    chimeGain.gain.setValueAtTime(0.018, time);
                    chimeGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.09);
                    const decayDur = Math.max(0.28, gateDur * 1.1);
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.044, time + 0.005);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + decayDur);
                    car.connect(gain);
                    chime.connect(chimeGain);
                    chimeGain.connect(gain);
                    this.connectStereo(gain, 0.06, bus);
                    this.sendBgmFx(gain, 0.16, 0.08);
                    car.start(time);
                    chime.start(time);
                    car.stop(time + decayDur + 0.02);
                    chime.stop(time + 0.11);
                } else if (voice === 'jazz_rhodes') {
                    // Warm 2-Op FM Rhodes Tine Piano
                    const car = this.ctx.createOscillator();
                    const mod = this.ctx.createOscillator();
                    const modGain = this.ctx.createGain();
                    const gain = this.ctx.createGain();
                    car.type = 'sine';
                    mod.type = 'sine';
                    car.frequency.setValueAtTime(freq, time);
                    mod.frequency.setValueAtTime(freq * 2, time);
                    modGain.gain.setValueAtTime(freq * 1.5, time);
                    modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.10), time + 0.15);
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.044, time + 0.008);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.25, gateDur));
                    mod.connect(modGain);
                    modGain.connect(car.frequency);
                    car.connect(gain);
                    this.connectStereo(gain, -0.08, bus);
                    this.sendBgmFx(gain, 0.12, 0.06);
                    car.start(time);
                    mod.start(time);
                    car.stop(time + Math.max(0.28, gateDur + 0.03));
                    mod.stop(time + Math.max(0.28, gateDur + 0.03));
                } else if (voice === 'grand_epiano') {
                    // Intimate Solo Grand E-Piano (sine + soft 2x/3x harmonic hammer + warm decay)
                    const f1 = this.ctx.createOscillator();
                    const f2 = this.ctx.createOscillator();
                    const f3 = this.ctx.createOscillator();
                    const g2 = this.ctx.createGain();
                    const g3 = this.ctx.createGain();
                    const gain = this.ctx.createGain();
                    f1.type = 'sine'; f2.type = 'sine'; f3.type = 'triangle';
                    f1.frequency.setValueAtTime(freq, time);
                    f2.frequency.setValueAtTime(freq * 2, time);
                    f3.frequency.setValueAtTime(freq * 3, time);
                    g2.gain.setValueAtTime(0.32, time);
                    g2.gain.exponentialRampToValueAtTime(0.04, time + 0.22);
                    g3.gain.setValueAtTime(0.14, time);
                    g3.gain.exponentialRampToValueAtTime(0.005, time + 0.10);
                    const pDur = Math.max(0.35, gateDur * 1.15);
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.048, time + 0.006);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + pDur);
                    f1.connect(gain); f2.connect(g2); g2.connect(gain); f3.connect(g3); g3.connect(gain);
                    this.connectStereo(gain, 0.04, bus);
                    this.sendBgmFx(gain, 0.16, 0);
                    f1.start(time); f2.start(time); f3.start(time);
                    f1.stop(time + pDur + 0.02); f2.stop(time + pDur + 0.02); f3.stop(time + pDur + 0.02);
                } else if (voice === 'crystal_flute') {
                    // Breathy Crystal Flute with gentle slow attack & smooth pitch vibrato
                    const osc1 = this.ctx.createOscillator();
                    const osc2 = this.ctx.createOscillator();
                    const vib = this.ctx.createOscillator();
                    const vibG = this.ctx.createGain();
                    const gain = this.ctx.createGain();
                    osc1.type = 'sine'; osc2.type = 'triangle';
                    osc1.frequency.setValueAtTime(freq, time);
                    osc2.frequency.setValueAtTime(freq * 2, time);
                    const g2 = this.ctx.createGain();
                    g2.gain.setValueAtTime(0.16, time);
                    vib.type = 'sine'; vib.frequency.setValueAtTime(4.8, time);
                    vibG.gain.setValueAtTime(0.0001, time);
                    vibG.gain.linearRampToValueAtTime(5.0, time + Math.min(0.28, gateDur * 0.8));
                    vib.connect(vibG); vibG.connect(osc1.detune);
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.046, time + Math.min(0.045, gateDur * 0.3));
                    gain.gain.setValueAtTime(0.040, time + gateDur * 0.72);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + gateDur);
                    osc1.connect(gain); osc2.connect(g2); g2.connect(gain);
                    this.connectStereo(gain, 0.08, bus);
                    this.sendBgmFx(gain, 0.18, 0.09);
                    osc1.start(time); osc2.start(time); vib.start(time);
                    osc1.stop(time + gateDur + 0.03); osc2.stop(time + gateDur + 0.03); vib.stop(time + gateDur + 0.03);
                } else if (voice === 'space_ambient') {
                    // Pure shimmering glass bell + octave harmonic
                    const osc = this.ctx.createOscillator();
                    const oct = this.ctx.createOscillator();
                    const octG = this.ctx.createGain();
                    const gain = this.ctx.createGain();
                    osc.type = 'sine'; oct.type = 'sine';
                    osc.frequency.setValueAtTime(freq, time);
                    oct.frequency.setValueAtTime(freq * 2, time);
                    octG.gain.setValueAtTime(0.22, time);
                    const aDur = Math.max(0.45, gateDur * 1.1);
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.040, time + 0.055);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + aDur);
                    osc.connect(gain); oct.connect(octG); octG.connect(gain);
                    this.connectStereo(gain, -0.05, bus);
                    this.sendBgmFx(gain, 0.24, 0.14);
                    osc.start(time); oct.start(time);
                    osc.stop(time + aDur + 0.03); oct.stop(time + aDur + 0.03);
                } else if (voice === 'clav_funk') {
                    // Crisp Funk Clavinet pluck (2-op FM + snappy 200ms envelope)
                    const car = this.ctx.createOscillator();
                    const mod = this.ctx.createOscillator();
                    const modG = this.ctx.createGain();
                    const gain = this.ctx.createGain();
                    car.type = 'triangle'; mod.type = 'sine';
                    car.frequency.setValueAtTime(freq, time);
                    mod.frequency.setValueAtTime(freq * 3, time);
                    modG.gain.setValueAtTime(freq * 2.6, time);
                    modG.gain.exponentialRampToValueAtTime(Math.max(10, freq * 0.25), time + 0.09);
                    const cDur = Math.min(0.24, gateDur);
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.048, time + 0.003);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + cDur);
                    mod.connect(modG); modG.connect(car.frequency); car.connect(gain);
                    this.connectStereo(gain, 0.06, bus);
                    car.start(time); mod.start(time);
                    car.stop(time + cDur + 0.015); mod.stop(time + cDur + 0.015);
                } else if (voice === 'pipe_organ') {
                    // Gothic Cathedral Pipe Organ Principal + 2x Octave Rank
                    const p1 = this.ctx.createOscillator();
                    const p2 = this.ctx.createOscillator();
                    const g2 = this.ctx.createGain();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();
                    p1.type = 'sawtooth'; p2.type = 'triangle';
                    p1.frequency.setValueAtTime(freq, time);
                    p2.frequency.setValueAtTime(freq * 2, time);
                    p1.detune.setValueAtTime(-3, time); p2.detune.setValueAtTime(3, time);
                    g2.gain.setValueAtTime(0.45, time);
                    filter.type = 'lowpass'; filter.frequency.setValueAtTime(Math.max(400, freq * 3.0), time);
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.036, time + 0.018);
                    gain.gain.setValueAtTime(0.034, time + gateDur * 0.78);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + gateDur);
                    p1.connect(filter); p2.connect(g2); g2.connect(filter); filter.connect(gain);
                    gain.connect(bus);
                    this.sendBgmFx(gain, 0.20, 0);
                    p1.start(time); p2.start(time);
                    p1.stop(time + gateDur + 0.02); p2.stop(time + gateDur + 0.02);
                } else if (voice === 'reed_duet') {
                    // Folk Accordion Musette Reed Duet (±6¢ detuned pulse/triangle)
                    const o1 = this.ctx.createOscillator();
                    const o2 = this.ctx.createOscillator();
                    const flt = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();
                    this._setPulseOsc(o1, 0.25); o2.type = 'triangle';
                    o1.frequency.setValueAtTime(freq, time); o2.frequency.setValueAtTime(freq, time);
                    o1.detune.setValueAtTime(-6, time); o2.detune.setValueAtTime(6, time);
                    flt.type = 'lowpass'; flt.frequency.setValueAtTime(Math.max(900, freq * 3.4), time);
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.038, time + 0.012);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + gateDur);
                    o1.connect(flt); o2.connect(flt); flt.connect(gain);
                    this.connectStereo(gain, -0.08, bus);
                    this.sendBgmFx(gain, 0.06, 0);
                    o1.start(time); o2.start(time);
                    o1.stop(time + gateDur + 0.015); o2.stop(time + gateDur + 0.015);
                } else if (voice === 'wood_marimba') {
                    // Wooden Marimba Bar Strike (warm sine + fast 4x woody transient)
                    const bar = this.ctx.createOscillator();
                    const mallet = this.ctx.createOscillator();
                    const mG = this.ctx.createGain();
                    const gain = this.ctx.createGain();
                    bar.type = 'sine'; mallet.type = 'triangle';
                    bar.frequency.setValueAtTime(freq, time);
                    mallet.frequency.setValueAtTime(freq * 4, time);
                    mG.gain.setValueAtTime(0.28, time);
                    mG.gain.exponentialRampToValueAtTime(0.001, time + 0.025);
                    const mDur = Math.min(0.28, gateDur * 1.1);
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.056, time + 0.003);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + mDur);
                    bar.connect(gain); mallet.connect(mG); mG.connect(gain);
                    this.connectStereo(gain, 0.05, bus);
                    this.sendBgmFx(gain, 0.08, 0);
                    bar.start(time); mallet.start(time);
                    bar.stop(time + mDur + 0.015); mallet.stop(time + 0.035);
                } else if (voice === 'harpsichord') {
                    // Baroque Plucked Harpsichord (bright 2x metallic pluck with crisp taper)
                    const o1 = this.ctx.createOscillator();
                    const o2 = this.ctx.createOscillator();
                    const flt = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();
                    o1.type = 'sawtooth'; o2.type = 'triangle';
                    o1.frequency.setValueAtTime(freq, time); o2.frequency.setValueAtTime(freq * 2, time);
                    const g2 = this.ctx.createGain(); g2.gain.setValueAtTime(0.35, time);
                    flt.type = 'lowpass';
                    flt.frequency.setValueAtTime(Math.max(800, freq * 4.2), time);
                    flt.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 1.5), time + Math.min(0.24, gateDur));
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.042, time + 0.003);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.32, gateDur * 1.05));
                    o1.connect(flt); o2.connect(g2); g2.connect(flt); flt.connect(gain);
                    this.connectStereo(gain, -0.05, bus);
                    this.sendBgmFx(gain, 0.08, 0);
                    o1.start(time); o2.start(time);
                    o1.stop(time + gateDur + 0.02); o2.stop(time + gateDur + 0.02);
                } else if (voice === 'french_horn' || voice === 'fm_brass') {
                    // Noble Brass Horn / 16-Bit FM Brass Swell
                    const o1 = this.ctx.createOscillator();
                    const o2 = this.ctx.createOscillator();
                    const flt = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();
                    o1.type = 'sawtooth'; o2.type = 'triangle';
                    o1.frequency.setValueAtTime(freq, time); o2.frequency.setValueAtTime(freq, time);
                    o1.detune.setValueAtTime(-4, time); o2.detune.setValueAtTime(4, time);
                    flt.type = 'lowpass';
                    flt.frequency.setValueAtTime(Math.max(200, freq * 1.4), time);
                    flt.frequency.linearRampToValueAtTime(Math.max(300, freq * (voice === 'fm_brass' ? 3.4 : 2.5)), time + Math.min(0.06, gateDur * 0.35));
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.040, time + (voice === 'french_horn' ? 0.036 : 0.015));
                    gain.gain.setValueAtTime(0.036, time + gateDur * 0.72);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + gateDur);
                    o1.connect(flt); o2.connect(flt); flt.connect(gain);
                    this.connectStereo(gain, 0.06, bus);
                    this.sendBgmFx(gain, 0.14, 0.08);
                    o1.start(time); o2.start(time);
                    o1.stop(time + gateDur + 0.025); o2.stop(time + gateDur + 0.025);
                } else {
                    // Smooth Legato Analog Lead ('warm_analog' & 'twin_lead')
                    const osc1 = this.ctx.createOscillator();
                    const osc2 = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();
                    osc1.type = 'triangle';
                    osc2.type = voice === 'twin_lead' ? 'sawtooth' : 'sine';
                    osc1.frequency.setValueAtTime(freq, time);
                    osc2.frequency.setValueAtTime(freq, time);
                    osc1.detune.setValueAtTime(-4, time);
                    osc2.detune.setValueAtTime(4, time);

                    filter.type = 'lowpass';
                    filter.frequency.setValueAtTime(Math.max(240, freq * 2.8), time);

                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.042, time + 0.018);
                    gain.gain.setValueAtTime(0.038, time + gateDur * 0.72);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + gateDur);

                    this.connectStereo(osc1, -0.14, filter);
                    this.connectStereo(osc2, 0.14, filter);
                    filter.connect(gain);
                    gain.connect(bus);
                    this.sendBgmFx(gain, 0.14, 0.09);

                    osc1.start(time);
                    osc2.start(time);
                    osc1.stop(time + gateDur + 0.025);
                    osc2.stop(time + gateDur + 0.025);
                }
            }

            scheduleStudioHarmony(time, dur, midiNote, voice, pan = 0.12) {
                if (!this.ctx || !midiNote) return;
                const freq = Math.max(60, mtof(midiNote));
                const bus = this.bgmSessionBus || this.bgmBus;
                const hDur = Math.max(0.08, dur * 0.88);
                const osc = this.ctx.createOscillator();
                const filter = this.ctx.createBiquadFilter();
                const gain = this.ctx.createGain();

                if (voice === 'lolo_nes' || voice === 'retro_duo' || voice === 'reed_duet') {
                    osc.type = 'square';
                } else {
                    osc.type = 'triangle';
                }
                osc.frequency.setValueAtTime(freq, time);
                filter.type = 'lowpass';
                filter.frequency.setValueAtTime(Math.max(300, freq * 2.6), time);

                const level = (voice === 'lolo_nes' || voice === 'retro_duo') ? 0.018 : 0.022;
                gain.gain.setValueAtTime(0.0001, time);
                gain.gain.linearRampToValueAtTime(level, time + 0.010);
                gain.gain.setValueAtTime(level * 0.85, time + hDur * 0.70);
                gain.gain.exponentialRampToValueAtTime(0.0001, time + hDur);

                osc.connect(filter);
                filter.connect(gain);
                this.connectStereo(gain, pan, bus);
                osc.start(time);
                osc.stop(time + hDur + 0.015);
            }

            scheduleStudioArp(time, dur, midiNote, style, pan = 0) {
                return this.scheduleStudioHarmony(time, dur, midiNote, style, pan);
            }

            scheduleTimpani(time) {
                if (!this.ctx) return;
                const bus = this.bgmSessionBus || this.bgmBus;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(115, time);
                osc.frequency.exponentialRampToValueAtTime(58, time + 0.16);
                gain.gain.setValueAtTime(0.0001, time);
                gain.gain.linearRampToValueAtTime(0.09, time + 0.008);
                gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.28);
                osc.connect(gain);
                gain.connect(bus);
                this.sendBgmFx(gain, 0.14, 0);
                osc.start(time);
                osc.stop(time + 0.30);
            }

            scheduleStudioKick(time, style) {
                if (!this.ctx) return;
                const bus = this.bgmSessionBus || this.bgmBus;
                const kOsc = this.ctx.createOscillator();
                const kGain = this.ctx.createGain();
                kOsc.type = style === 'nes2a03' ? 'triangle' : 'sine';

                const startHz = style === 'nes2a03' ? 125 : (style === 'acid' || style === 'darkwave' ? 152 : (style === 'lofi' || style === 'ambient' ? 102 : 136));
                const endHz = style === 'nes2a03' ? 46 : (style === 'lofi' || style === 'ambient' ? 36 : 40);
                const kickDur = style === 'nes2a03' ? 0.085 : 0.19;

                kOsc.frequency.setValueAtTime(startHz, time);
                kOsc.frequency.exponentialRampToValueAtTime(endHz, time + 0.075);
                kGain.gain.setValueAtTime(0.0001, time);
                kGain.gain.linearRampToValueAtTime(style === 'nes2a03' ? 0.12 : (style === 'lofi' || style === 'ambient' ? 0.14 : 0.19), time + 0.002);
                kGain.gain.exponentialRampToValueAtTime(0.0001, time + kickDur);
                kOsc.connect(kGain);
                kGain.connect(bus);
                kOsc.start(time);
                kOsc.stop(time + kickDur + 0.015);

                if (style !== 'nes2a03') {
                    const cOsc = this.ctx.createOscillator();
                    const cGain = this.ctx.createGain();
                    cOsc.type = 'triangle';
                    cOsc.frequency.setValueAtTime(840, time);
                    cOsc.frequency.exponentialRampToValueAtTime(110, time + 0.012);
                    cGain.gain.setValueAtTime(0.0001, time);
                    cGain.gain.linearRampToValueAtTime(style === 'lofi' || style === 'ambient' ? 0.024 : 0.065, time + 0.001);
                    cGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.016);
                    cOsc.connect(cGain);
                    cGain.connect(bus);
                    cOsc.start(time);
                    cOsc.stop(time + 0.02);

                    this.triggerSidechain(time, style === 'ambient' || style === 'lofi' ? 0.86 : 0.78, 0.13);
                }
            }

            scheduleStudioSnare(time, style, isGhost = false) {
                if (!this.ctx) return;
                const bus = this.bgmSessionBus || this.bgmBus;
                const ampScale = isGhost ? 0.32 : 1.0;

                if (style !== 'nes2a03') {
                    const sOsc = this.ctx.createOscillator();
                    const sGain = this.ctx.createGain();
                    sOsc.type = 'triangle';
                    sOsc.frequency.setValueAtTime(style === 'lofi' ? 260 : 205, time);
                    sOsc.frequency.exponentialRampToValueAtTime(90, time + 0.05);
                    sGain.gain.setValueAtTime(0.0001, time);
                    sGain.gain.linearRampToValueAtTime(0.048 * ampScale, time + 0.002);
                    sGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.07);
                    sOsc.connect(sGain);
                    sGain.connect(bus);
                    sOsc.start(time);
                    sOsc.stop(time + 0.075);
                }

                const noise = this.getNoiseSource();
                if (noise) {
                    const filter = this.ctx.createBiquadFilter();
                    const nGain = this.ctx.createGain();
                    filter.type = (style === 'chiptune' || style === 'nes2a03') ? 'highpass' : 'bandpass';
                    filter.frequency.setValueAtTime(style === 'nes2a03' ? 2200 : (style === 'chiptune' ? 3200 : 2000), time);
                    nGain.gain.setValueAtTime(0.0001, time);
                    nGain.gain.linearRampToValueAtTime((style === 'nes2a03' ? 0.036 : 0.044) * ampScale, time + 0.002);
                    nGain.gain.exponentialRampToValueAtTime(0.0001, time + (isGhost || style === 'nes2a03' ? 0.055 : 0.10));
                    noise.connect(filter);
                    filter.connect(nGain);
                    nGain.connect(bus);
                    if (!isGhost && style !== 'nes2a03') this.sendBgmFx(nGain, 0.12, 0);
                    noise.start(time);
                    noise.stop(time + 0.11);
                }

                if (!isGhost && (style === 'synthwave' || style === 'funk' || style === 'darkwave')) {
                    [-0.42, 0.42].forEach((pan, idx) => {
                        const clap = this.getNoiseSource();
                        if (!clap) return;
                        const ct = time + idx * 0.010;
                        const flt = this.ctx.createBiquadFilter();
                        const cg = this.ctx.createGain();
                        flt.type = 'bandpass';
                        flt.frequency.setValueAtTime(1650 + idx * 350, ct);
                        cg.gain.setValueAtTime(0.0001, ct);
                        cg.gain.linearRampToValueAtTime(0.022, ct + 0.002);
                        cg.gain.exponentialRampToValueAtTime(0.0001, ct + 0.10);
                        clap.connect(flt);
                        flt.connect(cg);
                        this.connectStereo(cg, pan, bus);
                        this.sendBgmFx(cg, 0.14, 0);
                        clap.start(ct);
                        clap.stop(ct + 0.11);
                    });
                }
            }

            scheduleStudioHat(time, style, open = false, pan = 0) {
                const noise = this.getNoiseSource();
                if (!noise || !this.ctx) return;
                const bus = this.bgmSessionBus || this.bgmBus;
                const hp = this.ctx.createBiquadFilter();
                const lp = this.ctx.createBiquadFilter();
                const hGain = this.ctx.createGain();
                const hatDur = open ? (style === 'funk' ? 0.12 : 0.095) : 0.026;

                hp.type = 'highpass';
                hp.frequency.setValueAtTime(style === 'lofi' ? 6200 : 7800, time);
                lp.type = 'lowpass';
                lp.frequency.setValueAtTime(13000, time);

                hGain.gain.setValueAtTime(0.0001, time);
                hGain.gain.linearRampToValueAtTime(open ? 0.015 : 0.009, time + 0.0015);
                hGain.gain.exponentialRampToValueAtTime(0.0001, time + hatDur);

                noise.connect(hp);
                hp.connect(lp);
                lp.connect(hGain);
                this.connectStereo(hGain, pan, bus);
                if (open && style !== 'nes2a03') this.sendBgmFx(hGain, 0.08, 0);
                noise.start(time);
                noise.stop(time + hatDur + 0.01);
            }

            scheduleTomOrCrash(time, kind, step128) {
                if (!this.ctx) return;
                const bus = this.bgmSessionBus || this.bgmBus;
                if (kind === 'crash') {
                    const crash = this.getNoiseSource();
                    if (!crash) return;
                    const hp = this.ctx.createBiquadFilter();
                    const lp = this.ctx.createBiquadFilter();
                    const cg = this.ctx.createGain();
                    hp.type = 'highpass';
                    hp.frequency.setValueAtTime(5200, time);
                    lp.type = 'lowpass';
                    lp.frequency.setValueAtTime(12500, time);
                    cg.gain.setValueAtTime(0.0001, time);
                    cg.gain.linearRampToValueAtTime(0.028, time + 0.008);
                    cg.gain.exponentialRampToValueAtTime(0.0001, time + 0.72);
                    crash.connect(hp);
                    hp.connect(lp);
                    lp.connect(cg);
                    cg.connect(bus);
                    this.sendBgmFx(cg, 0.16, 0);
                    crash.start(time);
                    crash.stop(time + 0.75);
                } else {
                    const tomPitch = 210 - (step128 % 4) * 32;
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(Math.max(70, tomPitch), time);
                    osc.frequency.exponentialRampToValueAtTime(Math.max(40, tomPitch * 0.45), time + 0.12);
                    gain.gain.setValueAtTime(0.0001, time);
                    gain.gain.linearRampToValueAtTime(0.075, time + 0.003);
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);
                    osc.connect(gain);
                    this.connectStereo(gain, ((step128 % 4) - 1.5) * 0.35, bus);
                    this.sendBgmFx(gain, 0.10, 0);
                    osc.start(time);
                    osc.stop(time + 0.14);
                }
            }

            scheduleStep(track, stepIndex, time, duration) {
                const len = track.bass.length || 128;
                const idx = stepIndex % len;
                const voice = track.voice || 'warm_analog';

                // 0. Steady Sustained Chord Pads (merged across identical bars, zero wah-wah pulsing)
                if (track.padTriggers && track.padTriggers[idx]) {
                    const padObj = track.padTriggers[idx];
                    const steps = (padObj && !Array.isArray(padObj) && padObj.steps) ? padObj.steps : 16;
                    this.schedulePadChord(time, duration * (steps - 0.5), padObj, voice);
                }

                // 1. Sustained Chord-Locked Bassline (holds across rests up to 16 steps)
                const bassMidi = track.bass[idx];
                if (bassMidi > 0) {
                    let bassHoldSteps = 1;
                    while (bassHoldSteps < 16 && track.bass[(idx + bassHoldSteps) % len] === 0) {
                        bassHoldSteps++;
                    }
                    this.scheduleStudioBass(time, duration * bassHoldSteps, bassMidi, voice);
                }

                // 2. Unique Expressive Lead Instrument Voice
                const leadMidi = track.lead[idx];
                if (leadMidi > 0) {
                    let holdSteps = 1;
                    while (holdSteps < 8 && track.lead[(idx + holdSteps) % len] === 0) {
                        holdSteps++;
                    }
                    this.scheduleStudioLead(time, duration * Math.min(6, holdSteps), leadMidi, voice);
                }

                // 3. Sparse Sustained Harmony Counter-Line (only on duet/baroque tracks)
                const harmMidi = track.harmony ? track.harmony[idx] : 0;
                if (harmMidi > 0) {
                    let hHold = 1;
                    while (hHold < 12 && track.harmony[(idx + hHold) % len] === 0) {
                        hHold++;
                    }
                    this.scheduleStudioHarmony(time, duration * Math.min(8, hHold), harmMidi, voice, 0.14);
                }

                // 4. Minimal Musical Percussion (only what track explicitly defines; no forced loops)
                const percHit = track.perc ? track.perc[idx] : 0;
                if (percHit === 1) {
                    this.scheduleStudioKick(time, track.style || 'synthwave');
                } else if (percHit === 2) {
                    this.scheduleStudioSnare(time, track.style || 'synthwave', false);
                } else if (percHit === 5) {
                    this.scheduleStudioSnare(time, track.style || 'synthwave', true);
                } else if (percHit === 3 || percHit === 4) {
                    this.scheduleStudioHat(time, track.style || 'synthwave', percHit === 4, idx % 2 === 0 ? -0.15 : 0.15);
                } else if (percHit === 6) {
                    this.scheduleTimpani(time);
                } else if (percHit === 7) {
                    this.scheduleTomOrCrash(time, 'tom', idx);
                }
            }

            stopBGM() {
                if (this._tapeStopTimer) {
                    clearTimeout(this._tapeStopTimer);
                    this._tapeStopTimer = null;
                }
                if (this.bgmTimer) {
                    clearInterval(this.bgmTimer);
                    this.bgmTimer = null;
                }
                if (this.ctx) {
                    const t = Number.isFinite(this.ctx.currentTime) ? this.ctx.currentTime : 0;
                    const oldSession = this.bgmSessionBus;
                    this.bgmSessionBus = null;
                    this.padBassBus = null;
                    this.duckBus = null;
                    if (oldSession) {
                        try {
                            oldSession.gain.linearRampToValueAtTime(0.0001, t + 0.065);
                            setTimeout(() => {
                                try { oldSession.disconnect(); } catch (e) { }
                            }, 85);
                        } catch (e) { }
                    }
                    try {
                        if (this.bgmDelayWet) {
                            this.bgmDelayWet.gain.linearRampToValueAtTime(0.0001, t + 0.04);
                            this.bgmDelayWet.gain.setTargetAtTime(0.22, t + 0.08, 0.03);
                        }
                        if (this.bgmReverbWet) {
                            this.bgmReverbWet.gain.linearRampToValueAtTime(0.0001, t + 0.04);
                            this.bgmReverbWet.gain.setTargetAtTime(0.18, t + 0.08, 0.03);
                        }
                    } catch (e) { }
                }
            }
        }

        const audio = new CyberAudioEngine();


window.CyberAudioEngine = CyberAudioEngine;
window.audio = audio;

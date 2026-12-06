/* Reactive Gameplay Stems & Telemetry Controller for Cyber Studio Audio Engine */
(function () {
    'use strict';

    const getAudio = () => (typeof window !== 'undefined' ? window.audio : null);

    const isBossStage = (game, levelData) => {
        if (!game) return Boolean(levelData && levelData.isBossChamber);
        const data = levelData || game.activeLevelData;
        const isCampaignBoss = game.currentMode === 'campaign' && (((Number(game.currentLevelIndex) || 0) + 1) % 10 === 0);
        return Boolean(isCampaignBoss || (data && data.isBossChamber));
    };

    const isVaultOpenOnBoard = (game) => {
        if (!game || !Array.isArray(game.grid)) return false;
        const openTile = typeof window !== 'undefined' && typeof window.TILE_CHEST_OPENED !== 'undefined'
            ? window.TILE_CHEST_OPENED
            : null;
        if (openTile === null) return false;
        for (let r = 0; r < game.grid.length; r++) {
            const row = game.grid[r];
            if (Array.isArray(row) && row.includes(openTile)) return true;
        }
        return false;
    };

    const syncSelectBgm = () => {
        if (typeof document === 'undefined') return;
        const audio = getAudio();
        if (!audio) return;
        const sel = document.getElementById('select-bgm');
        if (sel && sel.value !== String(audio.currentBgmTrack)) {
            sel.value = String(audio.currentBgmTrack);
        }
    };

    const syncReactiveToggleUi = () => {
        if (typeof document === 'undefined') return;
        const audio = getAudio();
        if (!audio) return;
        const label = document.getElementById('label-reactive-bgm');
        const btn = document.getElementById('btn-reactive-bgm-toggle');
        const enabled = Boolean(audio.reactiveEnabled);
        if (label) {
            label.textContent = enabled ? 'Reactive: ON' : 'Reactive: OFF';
        }
        if (btn) {
            btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
            btn.classList.toggle('opacity-60', !enabled);
        }
        const sfxLabel = document.getElementById('label-sfx-style');
        const sfxBtn = document.getElementById('btn-sfx-style-toggle');
        const isLolo = audio.sfxStyle === 'lolo';
        if (sfxLabel) {
            sfxLabel.textContent = isLolo ? 'SFX: Lolo 8-Bit' : 'SFX: Cyber DSP';
        }
        if (sfxBtn) {
            sfxBtn.setAttribute('aria-pressed', isLolo ? 'true' : 'false');
        }
    };

    let _applyingMeta = false;
    const syncBgmMeta = () => {
        if (typeof document === 'undefined' || _applyingMeta) return;
        const audio = getAudio();
        if (!audio || typeof audio.getCurrentTrackMeta !== 'function') return;
        const metaEl = document.getElementById('bgm-live-meta');
        if (!metaEl) return;

        const meta = audio.getCurrentTrackMeta();
        if (!meta) return;

        const base = `${meta.bpm} BPM • ${meta.section}`;
        let suffix = '';
        if (audio.reactiveEnabled) {
            if (meta.tensionState === 'overdrive') suffix = ' • OVERDRIVE';
            else if (meta.tensionState === 'boss') suffix = ' • BOSS';
        }
        const expected = `${base}${suffix}`;
        if (metaEl.textContent !== expected) {
            _applyingMeta = true;
            try {
                metaEl.textContent = expected;
            } finally {
                _applyingMeta = false;
            }
        }
    };
    syncBgmMeta.__gmAllowWhilePaused = true;

    const syncStateFromGame = (game, levelData) => {
        const audio = getAudio();
        if (!game || !audio || typeof audio.setReactiveState !== 'function') return;
        const boss = isBossStage(game, levelData);
        const state = boss ? 'boss' : (isVaultOpenOnBoard(game) ? 'overdrive' : 'calm');
        audio.setReactiveState(state);
        syncSelectBgm();
        syncBgmMeta();
    };

    const wrapGameEnginePrototype = () => {
        const Engine = typeof window !== 'undefined' ? window.GameEngine : null;
        if (!Engine || !Engine.prototype) return false;
        const proto = Engine.prototype;
        if (proto.__caineReactiveAudioWrapped) return true;
        proto.__caineReactiveAudioWrapped = true;

        if (typeof proto.initLevelFromData === 'function') {
            const origInitLevelFromData = proto.initLevelFromData;
            proto.initLevelFromData = function (...args) {
                const res = origInitLevelFromData.apply(this, args);
                try {
                    const audio = getAudio();
                    if (audio && typeof audio.setReactiveState === 'function') {
                        const boss = isBossStage(this, args[0]);
                        audio.setReactiveState(boss ? 'boss' : 'calm');
                        syncSelectBgm();
                        syncBgmMeta();
                    }
                } catch (e) { }
                return res;
            };
        }

        if (typeof proto.openChest === 'function') {
            const origOpenChest = proto.openChest;
            proto.openChest = function (...args) {
                const res = origOpenChest.apply(this, args);
                try {
                    const audio = getAudio();
                    if (audio && audio.tensionState !== 'boss' && typeof audio.setReactiveState === 'function') {
                        audio.setReactiveState('overdrive');
                        syncSelectBgm();
                        syncBgmMeta();
                    }
                } catch (e) { }
                return res;
            };
        }

        if (typeof proto.collectPearl === 'function') {
            const origCollectPearl = proto.collectPearl;
            proto.collectPearl = function (...args) {
                const res = origCollectPearl.apply(this, args);
                try {
                    const audio = getAudio();
                    if (audio && audio.tensionState !== 'boss' && audio.tensionState !== 'overdrive' && typeof audio.setReactiveState === 'function') {
                        audio.setReactiveState('overdrive');
                        syncSelectBgm();
                        syncBgmMeta();
                    }
                } catch (e) { }
                return res;
            };
        }

        if (typeof proto.killLolo === 'function') {
            const origKillLolo = proto.killLolo;
            proto.killLolo = function (...args) {
                const wasDead = Boolean(this.isDead);
                const skip = Boolean(this.isSimulatingInEditor || this.isEditorMode);
                const res = origKillLolo.apply(this, args);
                try {
                    const audio = getAudio();
                    if (!wasDead && !skip && audio && typeof audio.triggerTapeStop === 'function') {
                        audio.triggerTapeStop();
                    }
                } catch (e) { }
                return res;
            };
        }

        if (typeof proto.nextLevel === 'function') {
            const origNextLevel = proto.nextLevel;
            proto.nextLevel = function (...args) {
                const wasCompleted = Boolean(this.isStageCompleted);
                const res = origNextLevel.apply(this, args);
                try {
                    const audio = getAudio();
                    if (!wasCompleted && audio && typeof audio.playHarmonicVictoryStinger === 'function') {
                        audio.playHarmonicVictoryStinger();
                    }
                } catch (e) { }
                return res;
            };
        }

        return true;
    };

    let _uiBound = false;
    const bindReactiveUi = () => {
        if (_uiBound || typeof document === 'undefined') return;
        _uiBound = true;

        const btnToggle = document.getElementById('btn-reactive-bgm-toggle');
        if (btnToggle) {
            btnToggle.addEventListener('click', () => {
                const audio = getAudio();
                if (!audio) return;
                audio.reactiveEnabled = !audio.reactiveEnabled;
                if (typeof audio.saveSettings === 'function') {
                    audio.saveSettings();
                }
                if (typeof audio.setReactiveState === 'function') {
                    audio.setReactiveState(audio.tensionState || 'calm');
                }
                syncReactiveToggleUi();
                syncSelectBgm();
                syncBgmMeta();
                if (typeof btnToggle.blur === 'function') btnToggle.blur();
            });
        }

        const btnSfxStyle = document.getElementById('btn-sfx-style-toggle');
        if (btnSfxStyle) {
            btnSfxStyle.addEventListener('click', () => {
                const audio = getAudio();
                if (!audio) return;
                audio.sfxStyle = audio.sfxStyle === 'lolo' ? 'cyber' : 'lolo';
                if (typeof audio.saveSettings === 'function') {
                    audio.saveSettings();
                }
                syncReactiveToggleUi();
                if (typeof audio.playHeart === 'function') {
                    audio.playHeart();
                }
                if (typeof btnSfxStyle.blur === 'function') btnSfxStyle.blur();
            });
        }

        const recordManualTrackChoice = () => {
            const audio = getAudio();
            if (!audio) return;
            audio.userPreferredTrack = audio.currentBgmTrack;
            syncBgmMeta();
        };

        const selectBgm = document.getElementById('select-bgm');
        if (selectBgm) {
            selectBgm.addEventListener('change', () => {
                const audio = getAudio();
                if (!audio) return;
                const parsed = parseInt(selectBgm.value, 10);
                if (Number.isFinite(parsed)) {
                    audio.userPreferredTrack = parsed;
                } else {
                    audio.userPreferredTrack = audio.currentBgmTrack;
                }
                syncBgmMeta();
            });
        }

        ['btn-bgm-prev', 'btn-bgm-next', 'btn-header-music-next'].forEach((id) => {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('click', recordManualTrackChoice);
            }
        });

        const metaEl = document.getElementById('bgm-live-meta');
        if (metaEl && typeof MutationObserver === 'function') {
            const observer = new MutationObserver(() => {
                syncBgmMeta();
            });
            observer.observe(metaEl, { childList: true, characterData: true, subtree: true });
        }

        setInterval(syncBgmMeta, 300);
        syncReactiveToggleUi();
        syncBgmMeta();
    };

    const boot = () => {
        wrapGameEnginePrototype();
        bindReactiveUi();
        if (typeof window !== 'undefined' && window.game) {
            syncStateFromGame(window.game, window.game.activeLevelData);
        }
        syncReactiveToggleUi();
        syncBgmMeta();
    };

    boot();
    if (typeof document !== 'undefined' && document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot, { once: true });
    }

    if (typeof window !== 'undefined') {
        window.CaineReactiveAudio = {
            boot,
            wrapGameEnginePrototype,
            syncStateFromGame,
            syncReactiveToggleUi,
            syncBgmMeta
        };
    }
})();

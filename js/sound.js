export class SoundFX {
    constructor() {
        this.ctx = null;
        this.enabled = true;
    }

    _ensureCtx() {
        if (!this.enabled) return null;
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return null;
            this.ctx = new AudioCtx();
        }
        if (this.ctx.state === "suspended") {
            this.ctx.resume().catch(() => {});
        }
        return this.ctx;
    }

    _tone(freq, dur, type = "triangle", gainVal = 0.18, endFreq = null, delay = 0) {
        const ctx = this._ensureCtx();
        if (!ctx) return;
        const t0 = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t0);
        if (endFreq !== null) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
        }
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(gainVal, t0 + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
    }

    playMove() {
        this._tone(185, 0.085, "triangle", 0.22, 95);
        this._tone(420, 0.035, "sine", 0.06, 210);
    }

    playCapture() {
        this._tone(140, 0.11, "sawtooth", 0.16, 55);
        this._tone(310, 0.06, "triangle", 0.14, 120);
    }

    playCastle() {
        this._tone(190, 0.075, "triangle", 0.2, 100, 0);
        this._tone(235, 0.08, "triangle", 0.2, 115, 0.09);
    }

    playPromote() {
        this._tone(440, 0.09, "sine", 0.14, 520, 0);
        this._tone(660, 0.14, "sine", 0.16, 880, 0.06);
    }

    playCheck() {
        this._tone(580, 0.13, "sine", 0.18, 420, 0);
        this._tone(780, 0.1, "triangle", 0.12, 540, 0.02);
    }

    playGameOver() {
        this._tone(392, 0.14, "triangle", 0.15, null, 0);
        this._tone(330, 0.14, "triangle", 0.15, null, 0.12);
        this._tone(262, 0.28, "triangle", 0.18, null, 0.24);
    }

    playVictory() {
        this._tone(523.25, 0.11, "triangle", 0.16, null, 0);
        this._tone(659.25, 0.11, "triangle", 0.16, null, 0.09);
        this._tone(783.99, 0.13, "triangle", 0.17, null, 0.18);
        this._tone(1046.5, 0.28, "sine", 0.19, null, 0.27);
    }
}

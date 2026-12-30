/* Vectorin engine — the only copy. The instrument and tests/dsp-test.js both use this file. */
(function (root) {
'use strict';
function createEngine() {
class VectorinEngine {
  constructor(rate, post) {
    this.post = post || (() => {});
    this.sr = rate;
    this.invSr = 1 / this.sr;
    this.CEIL = Math.pow(10, -1.0 / 20);
    this.p = { trimDb: 3.5, masterVol: 0.8, cutoff: 0.58, space: 0.72, drive: 0.22, density: 0.68, piano: 0.85, strings: 0.78, brass: 0.68, synth: 0.76, perc: 0.65, bass: 0.82, tick: 1 };
    this.sm = Object.assign({}, this.p);
    this.sc = 1 - Math.exp(-1 / (this.sr * 0.012));
    this.panic = false; this.pGain = 1.0; this.pCoeff = 1 - Math.exp(-1 / (this.sr * 0.002));
    this.dcX1L=0; this.dcY1L=0; this.dcX1R=0; this.dcY1R=0; this.dcR = 1 - (2*Math.PI*16)/this.sr;
    this.limLen = Math.max(32, Math.floor(this.sr * 0.0035));
    this.limL = new Float32Array(this.limLen); this.limR = new Float32Array(this.limLen);
    this.limIdx = 0; this.limEnv = 1.0; this.prevL = 0; this.prevR = 0;
    this.limRel = Math.exp(-1 / (this.sr * 0.06));
    this.MAXP = 6;
    this.pp = new Float64Array(this.MAXP); this.pf = new Float64Array(this.MAXP);
    this.pe = new Float32Array(this.MAXP); this.pv = new Float32Array(this.MAXP);
    this.pd = new Float32Array(this.MAXP); this.pn = 0;
    this.padPL = new Float64Array(4); this.padPR = new Float64Array(4);
    this.padF = new Float64Array(4); this.padTF = new Float64Array(4);
    this.padE = 0; this.padOn = false;
    this.subP = 0; this.subF = 73.4; this.subE = 0;
    this.ostP = 0; this.ostF = 73.4; this.ostE = 0; this.mfLpL = 0; this.mfBpL = 0; this.mfLpR = 0; this.mfBpR = 0;
    this.bP1 = 0; this.bP2 = 0; this.bF = 146.8; this.bE = 0; this.bLp = 0;
    this.kP = 0; this.kF = 88; this.kE = 0; this.tP = 0; this.tE = 0;
    this.revB = [new Float32Array(Math.floor(this.sr*0.0297)), new Float32Array(Math.floor(this.sr*0.0371)), new Float32Array(Math.floor(this.sr*0.0411)), new Float32Array(Math.floor(this.sr*0.0437))];
    this.revI = [0,0,0,0]; this.revLp = new Float32Array(4);
    this.intensity = 0.5;
    this.recording = false;
    this.recCap = 2048; this.recPos = 0;
    this.recL = new Float32Array(this.recCap); this.recR = new Float32Array(this.recCap);
    this.peak = 0; this.meters = new Float32Array(6); this.msgTick = 0;
  }
  message(m) {
    if (!m) return;
      if (m.t === 'param') this.p[m.k] = m.v;
      else if (m.t === 'piano') {
        if (this.panic) return;
        const i = this.pn; this.pn = (this.pn + 1) % this.MAXP;
        this.pf[i] = m.f; this.pe[i] = 1; this.pv[i] = m.v;
        this.pd[i] = Math.exp(-1 / (this.sr * (m.d || 1.45)));
        if (m.v > this.meters[0]) this.meters[0] = m.v;
      } else if (m.t === 'chord') {
        if (this.panic) return;
        this.intensity = m.int || 0.5;
        for (let i=0;i<4;i++) { this.padTF[i] = m.fs[i%m.fs.length]; if (this.padF[i]<20) this.padF[i]=this.padTF[i]; }
        this.padOn = true; this.subF = m.sub; this.subE = 0.65 + this.intensity*0.35;
        this.bF = m.fs[0]*0.5; this.bE = this.intensity > 0.36 ? this.intensity : 0;
      } else if (m.t === 'ost') {
        if (this.panic) return; this.ostF = m.f; this.ostE = Math.max(this.ostE, m.v); if (m.v>this.meters[1]) this.meters[1]=m.v;
      } else if (m.t === 'perc') {
        if (this.panic) return; this.kF = m.b ? 88 : 128; this.kE = Math.max(this.kE, m.v); if (m.v>this.meters[4]) this.meters[4]=m.v;
      } else if (m.t === 'tick') {
        if (!this.panic && this.p.tick) this.tE = Math.max(this.tE, m.v);
      } else if (m.t === 'panic') {
        this.panic = true;
      } else if (m.t === 'resume') {
        this.killAll(); this.panic = false; this.pGain = 1.0;
      } else if (m.t === 'rec') {
        if (m.on) { this.recording = true; this.recPos = 0; }
        else {
          if (this.recPos > 0) this.flushRec();
          this.recording = false;
        }
      }
  }
  killAll() {
    this.pe.fill(0); this.padE=0; this.padOn=false; this.subE=0; this.ostE=0; this.bE=0; this.kE=0; this.tE=0;
    this.mfLpL=0; this.mfBpL=0; this.mfLpR=0; this.mfBpR=0; this.dcX1L=0; this.dcY1L=0; this.dcX1R=0; this.dcY1R=0;
    this.limL.fill(0); this.limR.fill(0); this.limEnv=1; this.prevL=0; this.prevR=0; this.peak=0; this.meters.fill(0);
    for (let i=0;i<4;i++) { this.revB[i].fill(0); this.revLp[i]=0; }
  }
  flushRec() {
    const outL = this.recL.slice(0, this.recPos);
    const outR = this.recR.slice(0, this.recPos);
    this.post({ t: 'recChunk', l: outL, r: outR }, [outL.buffer, outR.buffer]);
    this.recPos = 0;
  }
  render(oL, oR) {
    const n = oL.length;
    const sm = this.sm, p = this.p, sc = this.sc, invSr = this.invSr;
    for (let i=0;i<n;i++) {
      sm.trimDb += (p.trimDb-sm.trimDb)*sc; sm.masterVol += (p.masterVol-sm.masterVol)*sc;
      sm.cutoff += (p.cutoff-sm.cutoff)*sc; sm.space += (p.space-sm.space)*sc;
      sm.drive += (p.drive-sm.drive)*sc; sm.density += (p.density-sm.density)*sc;
      sm.piano += (p.piano-sm.piano)*sc; sm.strings += (p.strings-sm.strings)*sc;
      sm.brass += (p.brass-sm.brass)*sc; sm.synth += (p.synth-sm.synth)*sc;
      sm.perc += (p.perc-sm.perc)*sc; sm.bass += (p.bass-sm.bass)*sc;
      if (this.panic) { this.pGain *= (1-this.pCoeff); if (this.pGain<0.0002){ this.pGain=0; this.killAll(); } }

      let pL=0, pR=0;
      for (let v=0;v<this.MAXP;v++){
        const e=this.pe[v];
        if (e>0.0004){
          this.pp[v]+=this.pf[v]*invSr; if(this.pp[v]>=1)this.pp[v]-=1;
          const ph=this.pp[v], tri=4*Math.abs(ph-0.5)-1;
          const s=(Math.sin(ph*6.2831853)*0.65+tri*0.35)*e*this.pv[v]*0.22;
          if(v&1){pL+=s*0.38;pR+=s*0.62;} else {pL+=s*0.62;pR+=s*0.38;}
          this.pe[v]=e*this.pd[v];
        }
      }
      pL*=sm.piano; pR*=sm.piano;

      const pTgt = this.padOn ? (0.28 + this.intensity*0.42) : 0;
      this.padE += (pTgt - this.padE) * (invSr * 0.9);
      let sL=0, sR=0;
      for (let k=0;k<4;k++){
        this.padF[k]+=(this.padTF[k]-this.padF[k])*0.0015;
        this.padPL[k]+=this.padF[k]*invSr; if(this.padPL[k]>=1)this.padPL[k]-=1;
        this.padPR[k]+=this.padF[k]*(k&1?0.997:1.003)*invSr; if(this.padPR[k]>=1)this.padPR[k]-=1;
        sL+=Math.sin(this.padPL[k]*6.2831853);
        sR+=(this.padPR[k]*2-1)*0.45+Math.sin(this.padPR[k]*6.2831853)*0.55;
      }
      sL*=this.padE*0.11*sm.synth; sR*=this.padE*0.11*sm.synth;

      let ost=0;
      if (this.ostE>0.0005){
        this.ostP+=this.ostF*invSr; if(this.ostP>=1)this.ostP-=1;
        ost=(this.ostP*2-1)*this.ostE*0.18*sm.strings*(0.4+sm.density*0.85);
        this.ostE*=0.99982;
      }
      let brs=0;
      if (this.bE>0.001){
        this.bP1+=this.bF*invSr; if(this.bP1>=1)this.bP1-=1;
        this.bP2+=this.bF*1.006*invSr; if(this.bP2>=1)this.bP2-=1;
        brs=((this.bP1*2-1)+(this.bP2*2-1))*0.11*this.bE*sm.brass*(0.2+sm.density*1.15);
        this.bE*=0.99994;
      }
      let sub=0;
      if (this.subE>0.0005){
        this.subP+=this.subF*invSr; if(this.subP>=1)this.subP-=1;
        sub=Math.sin(this.subP*6.2831853)*this.subE*0.24*sm.bass; this.subE*=0.99997;
      }
      let k=0;
      if (this.kE>0.0005){
        this.kP+=this.kF*invSr; if(this.kP>=1)this.kP-=1;
        k=Math.sin(this.kP*6.2831853)*this.kE*0.34*sm.perc;
        this.kF=Math.max(34,this.kF*0.9996); this.kE*=0.99965;
      }
      let tk=0;
      if (this.tE>0.001 && p.tick){
        this.tP+=2100*invSr; if(this.tP>=1)this.tP-=1;
        tk=Math.sin(this.tP*6.2831853)*this.tE*0.05*sm.synth; this.tE*=0.996;
      }
      // Harmonic richness from density & dramatic master resonant LP filter (130 Hz - 11 kHz)
      let hL=(pL+sL*(0.45+sm.density*0.75)+ost+brs), hR=(pR+sR*(0.45+sm.density*0.75)+ost+brs);
      const cutHz=130*Math.pow(85,sm.cutoff);
      const fCut=Math.min(0.65, 2*Math.sin(Math.PI*Math.min(cutHz, this.sr*0.22)*invSr));
      this.mfLpL+=fCut*this.mfBpL; const hpL=hL-this.mfLpL-0.52*this.mfBpL; this.mfBpL+=fCut*hpL; hL=this.mfLpL;
      this.mfLpR+=fCut*this.mfBpR; const hpR=hR-this.mfLpR-0.52*this.mfBpR; this.mfBpR+=fCut*hpR; hR=this.mfLpR;
      let mL=hL+sub+k+tk, mR=hR+sub+k+tk;
      // Audible warm tape saturation
      const drv=1+sm.drive*4.8, cmp=1/Math.pow(drv,0.52);
      mL=Math.tanh(mL*drv)*cmp; mR=Math.tanh(mR*drv)*cmp;
      // Dramatic cavernous reverb sweep (0% dry -> 88% space!)
      const wi=(mL+mR)*0.5, fb=0.28+sm.space*0.65;
      let rL=0, rR=0;
      for (let c=0;c<4;c++){
        const buf=this.revB[c], idx=this.revI[c], outR=buf[idx];
        this.revLp[c]+=(outR-this.revLp[c])*(0.22+sm.cutoff*0.45);
        buf[idx]=wi+this.revLp[c]*fb; this.revI[c]=(idx+1)%buf.length;
        if(c&1)rR+=outR; else rL+=outR;
      }
      const wm=Math.pow(sm.space,1.15)*0.88;
      mL=mL*(1-wm*0.45)+rL*wm*0.48; mR=mR*(1-wm*0.45)+rR*wm*0.48;

      // DC Blocker
      const yL=mL-this.dcX1L+this.dcR*this.dcY1L; this.dcX1L=mL; this.dcY1L=yL;
      const yR=mR-this.dcX1R+this.dcR*this.dcY1R; this.dcX1R=mR; this.dcY1R=yR;
      // Trim + Master + Panic
      const gain=Math.pow(10,sm.trimDb/20)*sm.masterVol*this.pGain;
      const inL=yL*gain, inR=yR*gain;
      // 4x oversampled lookahead limiter (-1 dBTP)
      let pk=Math.max(Math.abs(inL),Math.abs(inR));
      for (let q=1;q<=3;q++){
        const f=q*0.25;
        const aL=Math.abs(this.prevL+(inL-this.prevL)*f), aR=Math.abs(this.prevR+(inR-this.prevR)*f);
        if(aL>pk)pk=aL; if(aR>pk)pk=aR;
      }
      this.prevL=inL; this.prevR=inR;
      const tgt=pk>this.CEIL?(this.CEIL/pk):1.0;
      this.limEnv = tgt<this.limEnv ? tgt : tgt+(this.limEnv-tgt)*this.limRel;
      const dL=this.limL[this.limIdx], dR=this.limR[this.limIdx];
      this.limL[this.limIdx]=inL; this.limR[this.limIdx]=inR;
      this.limIdx=(this.limIdx+1)%this.limLen;
      let fL=dL*this.limEnv, fR=dR*this.limEnv;
      if(fL>this.CEIL)fL=this.CEIL; else if(fL<-this.CEIL)fL=-this.CEIL;
      if(fR>this.CEIL)fR=this.CEIL; else if(fR<-this.CEIL)fR=-this.CEIL;
      oL[i]=Number.isFinite(fL)?fL:0; oR[i]=Number.isFinite(fR)?fR:0;
      const ap=Math.max(Math.abs(oL[i]),Math.abs(oR[i])); if(ap>this.peak)this.peak=ap;
      if(Math.abs(sL)>this.meters[3])this.meters[3]=Math.abs(sL)*2.6;
      if(Math.abs(brs)>this.meters[2])this.meters[2]=Math.abs(brs)*2.6;
      if(Math.abs(sub)>this.meters[5])this.meters[5]=Math.abs(sub)*2.6;

      if (this.recording) {
        this.recL[this.recPos]=oL[i]; this.recR[this.recPos]=oR[i]; this.recPos++;
        if (this.recPos >= this.recCap) this.flushRec();
      }
    }
    this.msgTick++;
    if (this.msgTick >= 15) {
      this.msgTick = 0;
      this.post({ t:'meter', peak: this.peak, m: [this.meters[0],this.meters[1],this.meters[2],this.meters[3],this.meters[4],this.meters[5]] });
      this.peak *= 0.85;
      for (let i=0;i<6;i++) this.meters[i] *= 0.72;
    }
  }
}
return VectorinEngine;
}
// AudioWorklet source built from the same function (works from file:// too)
function workletSource() {
  return `const Engine = (${createEngine})();
class VectorinProcessor extends AudioWorkletProcessor {
  constructor() { super(); this.engine = new Engine(sampleRate, (m, t) => this.port.postMessage(m, t)); this.port.onmessage = e => this.engine.message(e.data); }
  process(inputs, outputs) { const o = outputs[0]; if (o && o.length > 1) this.engine.render(o[0], o[1]); return true; }
}
registerProcessor('vectorin-processor', VectorinProcessor);`;
}
const api = { createEngine, workletSource };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.VectorinCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

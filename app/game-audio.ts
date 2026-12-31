"use client";
import type { GameSound } from "../lib/game-feedback";
let context: AudioContext | undefined, noise: AudioBuffer | undefined;
export function unlockAudio() {
  try {
    const Audio = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!Audio) return;
    if (!context || context.state === "closed") { context = new Audio(); noise = undefined; }
    if (context.state !== "running") void context.resume().catch(()=>{});
  } catch {}
}
export function gameSound(kind: GameSound) {
  const ctx = context;
  if (!ctx || ctx.state !== "running" || document.hidden) return;
  try {
    const t = ctx.currentTime;
    function tone(hz:number, end:number, start:number, duration:number, volume=.06, type:OscillatorType="sine") {
      const o=ctx!.createOscillator(), g=ctx!.createGain(), a=t+start;
      o.type=type; o.frequency.setValueAtTime(hz,a);o.frequency.exponentialRampToValueAtTime(end,a+duration);
      g.gain.setValueAtTime(.001,a);g.gain.exponentialRampToValueAtTime(volume,a+.007);g.gain.exponentialRampToValueAtTime(.001,a+duration);
      o.connect(g).connect(ctx!.destination);o.start(a);o.stop(a+duration+.005);
    }
    function paper(start=0, duration=.11, frequency=1250, volume=.11) {
      if (!noise) {noise=ctx!.createBuffer(1,Math.ceil(ctx!.sampleRate*.24),ctx!.sampleRate);const samples=noise.getChannelData(0);for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;}
      const s=ctx!.createBufferSource(), filter=ctx!.createBiquadFilter(),g=ctx!.createGain(),a=t+start;
      s.buffer=noise;filter.type="bandpass";filter.frequency.setValueAtTime(frequency,a);filter.Q.value=.75;
      g.gain.setValueAtTime(.001,a);g.gain.exponentialRampToValueAtTime(volume,a+.015);g.gain.exponentialRampToValueAtTime(.001,a+duration);
      s.connect(filter).connect(g).connect(ctx!.destination);s.start(a);s.stop(a+duration);
    }
    switch(kind) {
      case "draw": paper(); tone(220,125,.065,.08,.035,"triangle");break;
      case "flip": paper(0,.075,2300,.075);break;
      case "discard": paper(0,.09,1050);tone(160,65,.045,.1,.045,"triangle");break;
      case "replace": paper();paper(.10,.10,1750);break;
      case "swap": paper(0,.14,1700);paper(.09,.14,900);tone(350,520,.08,.13,.04);break;
      case "match": paper(0,.08);[523,659,784].forEach((n,i)=>tone(n,n,i*.075,.18,.065,"triangle"));break;
      case "miss": tone(260,140,0,.19,.055,"triangle");paper(.1,.08,800);paper(.22,.08,800);break;
      case "knock": tone(110,52,0,.13,.12,"triangle");tone(110,52,.15,.13,.1,"triangle");break;
      case "peek": paper(0,.08,2100);tone(430,740,.03,.18,.045);break;
      case "king": tone(440,660,0,.16,.06);tone(784,880,.12,.17,.05);break;
      case "turn": tone(560,750,0,.14,.065);tone(880,990,.17,.18,.055);break;
      case "win": [523,659,784,1047].forEach((n,i)=>tone(n,n,i*.10,.28,.06,"triangle"));break;
      case "finish": [392,494,587].forEach((n,i)=>tone(n,n,i*.10,.23,.04,"triangle"));break;
      default: tone(560,830,0,.16,.055);
    }
  } catch {}
}

"use client";
import type { GameSound } from "../lib/game-feedback";

// Approved Soft Felt sample: trimmed silent tail, MP3 mono 24 kHz, 1056 bytes.
const DEAL_MP3 = "//NExAAQuZoAAUBAAP/RE0T//Tl3f93eCAaA0DyQaB4ZIuLi48OAFw/YOBSQ7D9gbh+xBlO+7wlS7wLn2CBwuc/E44HyjgfLnyC3h/8QODAAAACCSRNr3gwMCIAf//Cf//NExBAWUbruV4JAAtyeqT/cDnAUgmi06fF6EwKEF0DgkH7Sq8gPzREJCMeWyoc//57c3ilSiPS///mB/9UKGLSHnfw+IAyCZdF3/4Mh4HEAjRbAy0pqAKqIsJILw/Zk//NExAkUUaLm58EYAMzZjGkSkUBB7/C5YIDu4pHDBXxZB1eVQaQaBGoWJWDGy/dYUwdZ09E4ghMmsIXFCdjiQE2F6+gVuNkKFZR6jk0+8Vk5QRVOQyoO7rmWUwKcHrpp//NExAoTyT7zBgmGMLIwkX4nU7B6eTKJQQpxVMcCcS3nypNtyMFoxGrP0iXF5nw1QKdJCpY8tjmnyLmuaRi2KtdAqUD2vETJHPbgP4rZJK7U99UN3smYQgCnINj+LHuR//NExA0VcZLjDgGGGIhLwSMxKNNYvI2cb1rVj9SWmx5kBDZRrRKnSyZt2Jqup5rDM7H5PZjodxEjFA02BQ4+DSnjiKFJMKAaBFcvrpAaxR5ZSXGa9aloiHT5I4MNBjIg//NExAoUWG7myt6wJhNngz9wQxJ7JxY6xox4A3hoHIDg4TMrj8Iw5Ba5RMu/LLFSMWbdeNy8EwYAAnww5hdFwVMCdDBOy5us+sm9nj6GrXCLfdd9SouGMISxwg6IKuAD//NExAsR4XLWoVgYAKhVJK3RcJ/53C1V5+X6/LL9d58b9gxTjVS9eqTH+qrfz6THVXDNinjCvZox7AJGSS0ERKWWxiK9m+1jWoq/yzzyBAFUpkVWGsw59Z/xHxL+o7NN//NExBYX6pa5iY84AU5zAoNjXU7zR4gD0aZ0e+RKi8ePE6DY9Dl/Lg5KuZecdnf7C00wSnFgTCL70dP+PGDUfInkB0SXZdKzht//6s8iyDUxXr+PsdblgFL06F01Udmd//NExAkSCQJEAdlIAEPy2CJV9NLoCjVPhD0Oxx7oBk1lyYdwWDRETQRFqFSEhMwehRdqoyW+Rlu/J1eLNUgGXCJiw0swWBp+bxD/yyqDSwo7iSGcZ/hucF3G3dVGpkIx//NExBMQQNokAMMGOJNAkZGakpDsZJjGhk0/Ihjjqhqoa9qqpMGBU6RYF+4J0vFLxVWjzwl6v////+2KSgMRUTwJIjQkaDGJNZEocaiaolZEpZ2EgKIixWsBEcf2hUCg//NExCUOcGYEDmJMACx3V1/qH/LKWr6//tPBN3jH/2HXukxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq";
let context: AudioContext | undefined;
let deal: AudioBuffer | undefined;
let loading: Promise<void> | undefined;

export function unlockAudio(): void {
  try {
    const Audio = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!Audio) return;
    if (!context || context.state === "closed") {
      context = new Audio();
      deal = undefined;
      loading = undefined;
    }
    const ctx = context;
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
    if (!deal && !loading) {
      const bytes = Uint8Array.from(atob(DEAL_MP3), c => c.charCodeAt(0));
      loading = ctx.decodeAudioData(bytes.buffer).then(buffer => {
        if (context === ctx) deal = buffer;
      }).catch(() => {}).finally(() => {
        if (context === ctx) loading = undefined;
      });
    }
  } catch {}
}

export function gameSound(kind: GameSound): void {
  if (kind !== "deal" || !context || !deal || context.state !== "running" || document.hidden) return;
  try {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = deal;
    source.playbackRate.value = 0.97 + Math.random() * 0.06;
    gain.gain.value = 0.46 + Math.random() * 0.08;
    source.connect(gain).connect(context.destination);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start();
  } catch {}
}

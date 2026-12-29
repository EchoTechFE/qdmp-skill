const api = window.xhs.miniTool;
const result = document.getElementById("result");
const motion = document.getElementById("motion");
const resume = document.getElementById("resume");
let busy = false;
let observing = false;
let resumeFrames = 0;
let resumeLast;
let resumeGaps = 0;

function pause(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

function onResumeFrame() {
  const now = Date.now();
  if (resumeLast && now - resumeLast > 1500) resumeGaps++;
  resumeLast = now;
  resumeFrames++;
  if (resumeFrames === 1 || resumeFrames % 4 === 0) {
    resume.textContent = "持续收帧 " + resumeFrames + " · 长暂停后续采 " + resumeGaps;
  }
}

document.getElementById("run").addEventListener("click", async () => {
  if (busy || observing) return;
  busy = true;
  result.textContent = "正在验收，请转动手机";
  let primary = 0;
  let control = 0;
  let invalid = 0;
  let changed = false;
  let previous;
  function first(frame) {
    const { x, y, z } = frame;
    if (![x, y, z].every(Number.isFinite)) { invalid++; return; }
    primary++;
    const sample = [x, y, z];
    if (previous && sample.some((value, index) => Math.abs(value - previous[index]) > 0.05)) changed = true;
    previous = sample;
    if (primary % 4 === 1) motion.textContent = "X " + x.toFixed(2) + " · Y " + y.toFixed(2) + " · Z " + z.toFixed(2);
  }
  function second() { control++; }
  try {
    api.onGyroscopeChange(first);
    api.onGyroscopeChange(first);
    api.onGyroscopeChange(second);
    await pause(240);
    const quietBeforeStart = primary === 0 && control === 0;
    const started = await api.startGyroscope({ interval: "ui" });
    await pause(1900);
    const uiFrames = primary;
    const deduplicated = uiFrames > 1 && primary === control;
    api.offGyroscopeChange(first);
    const controlBeforeOff = control;
    await pause(900);
    const offOne = primary === uiFrames && control > controlBeforeOff;
    const stopped = await api.stopGyroscope();
    const afterStop = control;
    await pause(850);
    const quietAfterStop = control === afterStop;
    await api.startGyroscope();
    await pause(1900);
    const normalFrames = control - afterStop;
    const keptListener = normalFrames > 1;
    const supportedRates = normalFrames > 1 && uiFrames > normalFrames;
    api.offGyroscopeChange();
    const afterOffAll = control;
    await pause(850);
    const offAll = control === afterOffAll;
    await api.stopGyroscope();
    const evidence = {
      build: "GYRO-MIGRATION-2", started: started.errMsg, stopped: stopped.errMsg,
      quietBeforeStart, uiFrames, normalFrames, supportedRates, deduplicated, offOne, offAll,
      quietAfterStop, keptListener, invalid, changed,
    };
    console.log("[gyro-migration-acceptance] " + JSON.stringify(evidence));
    result.textContent = JSON.stringify(evidence);
  } catch (error) {
    result.textContent = error?.errMsg || error?.message || "陀螺仪验收失败";
    console.log("[gyro-migration-acceptance] " + JSON.stringify({ build: "GYRO-MIGRATION-2", failed: true, errCode: error?.errCode }));
  } finally {
    try { api.offGyroscopeChange(); } catch {}
    try { await api.stopGyroscope(); } catch {}
    busy = false;
  }
});

document.getElementById("observe").addEventListener("click", async () => {
  if (busy || observing) return;
  observing = true;
  resumeFrames = 0;
  resumeGaps = 0;
  resumeLast = undefined;
  try {
    api.onGyroscopeChange(onResumeFrame);
    await api.startGyroscope();
    resume.textContent = "等待数据，收到后切到后台 3 秒再返回";
  } catch (error) {
    observing = false;
    api.offGyroscopeChange(onResumeFrame);
    resume.textContent = error?.errMsg || "启动失败";
  }
});

document.getElementById("halt").addEventListener("click", async () => {
  if (!observing) return;
  observing = false;
  await api.stopGyroscope();
  api.offGyroscopeChange(onResumeFrame);
  console.log("[gyro-migration-acceptance] " + JSON.stringify({ build: "GYRO-MIGRATION-2", resumeFrames, resumeGaps }));
  resume.textContent = "已停止 · 收帧 " + resumeFrames + " · 长暂停后续采 " + resumeGaps;
});

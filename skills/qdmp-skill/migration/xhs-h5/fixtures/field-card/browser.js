/* global createWorkflow */
(function () {
  const root = document.querySelector("[data-tool]");
  const fields = Array.from(root.querySelectorAll("[data-field]"));
  const outputs = Array.from(root.querySelectorAll("[data-output]"));
  const state = {};
  for (const field of fields) state[field.dataset.field] = field.value;
  for (const output of outputs) state[output.dataset.output] = output.textContent;
  const canvas = document.getElementById("card");
  const host = {
    now: Date.now,
    supportsVersion(launch, minimum) {
      const value = launch && launch.miniToolEnv && launch.miniToolEnv.buildVersion;
      return /^[1-9]\d{6,}$/.test(String(value)) && Math.floor(Number(value) / 1000) >= minimum;
    },
    confirm(message) { return window.confirm(message); },
    refresh() {
      for (const field of fields) if (field.value !== state[field.dataset.field]) field.value = state[field.dataset.field];
      for (const output of outputs) output.textContent = state[output.dataset.output] || "";
    },
    renderCard(observation) {
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#164938";
      ctx.fillRect(0, 0, 300, 180);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText(observation.title, 18, 48, 264);
      ctx.font = "14px sans-serif";
      const note = Array.from(observation.note);
      for (let line = 0; line < 3; line++) ctx.fillText(note.slice(line * 18, (line + 1) * 18).join(""), 18, 82 + line * 21, 264);
      ctx.fillStyle = "#c1e8d3";
      ctx.fillText("散步观察 · " + observation.seconds + " 秒", 18, 158, 264);
      return canvas.toDataURL("image/png");
    },
  };
  const workflow = createWorkflow(state, host);
  for (const field of fields) field.addEventListener("input", () => workflow.update(field.dataset.field, field.value));
  for (const button of root.querySelectorAll("[data-action]")) {
    button.addEventListener("click", () => workflow.run(button.dataset.action));
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) workflow.suspend(); });
  window.addEventListener("pagehide", () => workflow.suspend());
  workflow.run("init");
}());

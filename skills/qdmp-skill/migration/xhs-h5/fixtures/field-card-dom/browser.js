(function () {
  const state = {};
  state.title = document.getElementById("title").value;
  state.note = document.getElementById("note").value;
  state.checkResult = document.getElementById("output-checkResult").textContent;
  state.status = document.getElementById("output-status").textContent;
  state.ranking = document.getElementById("output-ranking").textContent;
  const canvas = document.getElementById("card");
  const host = {
    now: Date.now,
    supportsVersion(launch, minimum) {
      const value = launch && launch.miniToolEnv && launch.miniToolEnv.buildVersion;
      return /^[1-9]\d{6,}$/.test(String(value)) && Math.floor(Number(value) / 1000) >= minimum;
    },
    confirm(message) { return window.confirm(message); },
    refresh() {
      document.getElementById("title").value = state.title;
      document.getElementById("note").value = state.note;
      document.getElementById("output-checkResult").textContent = state.checkResult;
      document.getElementById("output-status").textContent = state.status;
      document.getElementById("output-ranking").textContent = state.ranking;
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
  document.getElementById("title").addEventListener("input", event => workflow.update("title", event.target.value));
  document.getElementById("note").addEventListener("input", event => workflow.update("note", event.target.value));
  document.getElementById("action-inspectLaunch").addEventListener("click", () => workflow.run("inspectLaunch"));
  document.getElementById("action-inspectWindow").addEventListener("click", () => workflow.run("inspectWindow"));
  document.getElementById("action-vibrateShortCheck").addEventListener("click", () => workflow.run("vibrateShortCheck"));
  document.getElementById("action-vibrateLongCheck").addEventListener("click", () => workflow.run("vibrateLongCheck"));
  document.getElementById("action-holdScreen").addEventListener("click", () => workflow.run("holdScreen"));
  document.getElementById("action-releaseScreen").addEventListener("click", () => workflow.run("releaseScreen"));
  document.getElementById("action-verifyRemove").addEventListener("click", () => workflow.run("verifyRemove"));
  document.getElementById("action-clearDrafts").addEventListener("click", () => workflow.run("clearDrafts"));
  document.getElementById("action-location").addEventListener("click", () => workflow.run("location"));
  document.getElementById("action-start").addEventListener("click", () => workflow.run("start"));
  document.getElementById("action-finish").addEventListener("click", () => workflow.run("finish"));
  document.getElementById("action-saveDraft").addEventListener("click", () => workflow.run("saveDraft"));
  document.getElementById("action-loadDraft").addEventListener("click", () => workflow.run("loadDraft"));
  document.getElementById("action-storageInfo").addEventListener("click", () => workflow.run("storageInfo"));
  document.getElementById("action-removeDraft").addEventListener("click", () => workflow.run("removeDraft"));
  document.getElementById("action-saveImage").addEventListener("click", () => workflow.run("saveImage"));
  document.getElementById("action-saveMediaProbe").addEventListener("click", () => workflow.run("saveMediaProbe"));
  document.getElementById("action-archive").addEventListener("click", () => workflow.run("archive"));
  document.getElementById("action-removeArchive").addEventListener("click", () => workflow.run("removeArchive"));
  document.getElementById("action-cloudSave").addEventListener("click", () => workflow.run("cloudSave"));
  document.getElementById("action-cloudRestore").addEventListener("click", () => workflow.run("cloudRestore"));
  document.getElementById("action-cloudUpdate").addEventListener("click", () => workflow.run("cloudUpdate"));
  document.getElementById("action-cloudRemove").addEventListener("click", () => workflow.run("cloudRemove"));
  document.getElementById("action-caption").addEventListener("click", () => workflow.run("caption"));
  document.getElementById("action-post").addEventListener("click", () => workflow.run("post"));
  document.getElementById("action-comment").addEventListener("click", () => workflow.run("comment"));
  document.getElementById("action-shareCard").addEventListener("click", () => workflow.run("shareCard"));
  document.getElementById("action-shareImage").addEventListener("click", () => workflow.run("shareImage"));
  document.getElementById("action-submitRank").addEventListener("click", () => workflow.run("submitRank"));
  document.getElementById("action-rankList").addEventListener("click", () => workflow.run("rankList"));
  document.getElementById("action-myRank").addEventListener("click", () => workflow.run("myRank"));
  document.getElementById("action-reward").addEventListener("click", () => workflow.run("reward"));
  document.getElementById("action-setupReward").addEventListener("click", () => workflow.run("setupReward"));
  window.addEventListener("pagehide", () => workflow.suspend());
  workflow.run("init");
}());

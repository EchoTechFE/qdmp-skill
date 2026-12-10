const api = window.xhs.miniTool;
const note = document.getElementById("note");
const result = document.getElementById("result");

async function saveDraft() {
  await api.setStorage({ key: "field-card.draft", data: JSON.stringify({ note: note.value }) });
  result.textContent = "已保存草稿";
}

async function restoreDraft() {
  const draft = await api.getStorage({ key: "field-card.draft" });
  if (!draft.data) {
    result.textContent = "没有草稿";
    return;
  }
  note.value = JSON.parse(draft.data).note;
  result.textContent = "已恢复草稿";
}

document.getElementById("save").addEventListener("click", saveDraft);
document.getElementById("restore").addEventListener("click", restoreDraft);
document.getElementById("capacity").addEventListener("click", async () => {
  const info = await api.getStorageInfo();
  result.textContent = "已用 " + info.usedBytes + " 字节";
});
note.addEventListener("input", () => { result.textContent = ""; });

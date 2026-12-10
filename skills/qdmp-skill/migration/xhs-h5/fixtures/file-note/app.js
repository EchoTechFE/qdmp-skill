const tool = window.xhs.miniTool;
const note = document.getElementById("note");
const result = document.getElementById("result");
let filePath = "";

async function createNote() {
  const launch = await tool.getLaunchOptions();
  const root = launch.miniToolEnv?.userDataPath;
  if (!root) throw new Error("缺少可用文件目录");
  const dirPath = root + "/card-" + Date.now();
  await tool.mkdir({ dirPath });
  const target = dirPath + "/note.txt";
  const written = await tool.writeFile({ filePath: target, data: note.value, encoding: "utf8" });
  filePath = target;
  result.textContent = "已写入 " + written.writtenBytes + " 字节";
}

async function appendNote() {
  const written = await tool.appendFile({ filePath, data: note.value, encoding: "utf8" });
  result.textContent = "已追加 " + written.writtenBytes + " 字节";
}

async function readNote() {
  const item = await tool.readFile({ filePath, encoding: "utf8" });
  result.textContent = "读回 " + item.bytesRead + " 字节：" + item.data;
}

async function removeNote() {
  await tool.unlink({ filePath });
  filePath = "";
  result.textContent = "已确认本次文件删除";
}

document.getElementById("make").addEventListener("click", createNote);
document.getElementById("append").addEventListener("click", appendNote);
document.getElementById("read").addEventListener("click", readNote);
document.getElementById("remove").addEventListener("click", removeNote);

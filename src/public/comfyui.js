const el = {
  status: document.getElementById("cfStatus"),
  workflowSelect: document.getElementById("cfWorkflowSelect"),
  sourceBadge: document.getElementById("cfSourceBadge"),
  workflowHint: document.getElementById("cfWorkflowHint"),
  loraList: document.getElementById("cfLoraList"),
  loraPrompt: document.getElementById("cfLoraPrompt"),
  paramList: document.getElementById("cfParamList"),
  saveBtn: document.getElementById("cfSaveBtn"),
  resetBtn: document.getElementById("cfResetBtn"),
  reloadBtn: document.getElementById("cfReloadBtn"),
  testPrompt: document.getElementById("cfTestPrompt"),
  testSeed: document.getElementById("cfTestSeed"),
  testBtn: document.getElementById("cfTestBtn"),
  testState: document.getElementById("cfTestState"),
  testResult: document.getElementById("cfTestResult")
};

let payload = null;
let availableLoras = [];

function setStatus(text = "", error = false) {
  el.status.textContent = text;
  el.status.style.color = error ? "var(--danger)" : "";
}

async function request(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `HTTP ${response.status}`);
  }
  return data;
}

function basename(value = "") {
  const parts = String(value).split(/[\\/]/u);
  return parts[parts.length - 1] || String(value);
}

function optionList(current, values = []) {
  const set = new Set(values.filter(Boolean));
  if (current) {
    set.add(current);
  }
  return [...set].sort((a, b) => a.localeCompare(b, "en"));
}

async function loadWorkflows(activeName = "") {
  setStatus("讀取工作流清單…");
  const data = await request("/api/comfyui/workflows");
  el.workflowSelect.innerHTML = "";
  for (const item of data.items || []) {
    const option = document.createElement("option");
    option.value = item.name;
    const loras = Array.isArray(item.loras) && item.loras.length
      ? `｜LoRA: ${item.loras.map(basename).join(" + ")}`
      : "";
    option.textContent = `${item.name}${item.customized ? "（已自訂）" : ""}${loras}`;
    el.workflowSelect.appendChild(option);
  }
  const target = activeName || data.active || (data.items?.[0]?.name ?? "");
  if (target) {
    el.workflowSelect.value = target;
  }
  setStatus(`ComfyUI ${data.endpoint}｜參數模式 ${data.paramMode}`);
  return el.workflowSelect.value;
}

function renderLoras() {
  el.loraList.innerHTML = "";
  const slots = Array.isArray(payload?.loras) ? payload.loras : [];
  if (!slots.length) {
    el.loraList.innerHTML = '<p class="cf-empty">這個工作流沒有 LoRA 節點。</p>';
    return;
  }
  for (const slot of slots) {
    const row = document.createElement("div");
    row.className = "lora-row";
    row.dataset.nodeId = slot.nodeId;
    row.dataset.slot = slot.slot;
    row.dataset.kind = slot.kind || "power";

    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.checked = Boolean(slot.on);
    toggle.dataset.role = "on";
    toggle.title = "啟用這個 LoRA";
    if (slot.kind === "standard") {
      toggle.checked = true;
      toggle.disabled = true;
      toggle.title = "標準 LoraLoader 節點固定啟用";
    }

    const wrap = document.createElement("div");
    const select = document.createElement("select");
    select.dataset.role = "lora";
    for (const name of optionList(slot.lora, availableLoras)) {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      select.appendChild(option);
    }
    if (slot.lora) {
      select.value = slot.lora;
    }
    const meta = document.createElement("div");
    meta.className = "lora-meta";
    meta.textContent = `節點 ${slot.nodeId} · ${slot.slot}`;
    wrap.append(select, meta);

    const strength = document.createElement("input");
    strength.type = "number";
    strength.step = "0.05";
    strength.min = "-2";
    strength.max = "2";
    strength.value = Number(slot.strength ?? 1);
    strength.dataset.role = "strength";
    strength.title = "強度";

    row.append(toggle, wrap, strength);
    el.loraList.appendChild(row);
  }
}

function renderParams() {
  el.paramList.innerHTML = "";
  const params = Array.isArray(payload?.params) ? payload.params : [];
  if (!params.length) {
    el.paramList.innerHTML = '<p class="cf-empty">這個工作流沒有可調數值參數。</p>';
    return;
  }
  for (const param of params) {
    const label = document.createElement("label");
    label.className = "cf-field";
    label.dataset.name = param.name;
    label.textContent = `${param.label || param.name}`;

    let input;
    if (Array.isArray(param.options) && param.options.length) {
      input = document.createElement("select");
      for (const option of param.options) {
        const item = document.createElement("option");
        item.value = String(option);
        item.textContent = String(option);
        input.appendChild(item);
      }
      input.value = String(param.value ?? "");
    } else if (param.type === "number") {
      input = document.createElement("input");
      input.type = "number";
      input.step = String(param.value ?? "").includes(".") ? "0.1" : "1";
      input.value = param.value ?? "";
    } else {
      input = document.createElement("input");
      input.type = "text";
      input.value = param.value ?? "";
    }
    input.dataset.role = "value";
    input.dataset.type = param.type || "string";
    label.appendChild(input);
    el.paramList.appendChild(label);
  }
}

async function loadWorkflow(name) {
  if (!name) {
    return;
  }
  setStatus(`讀取 ${name}…`);
  const data = await request(`/api/comfyui/workflow?name=${encodeURIComponent(name)}`);
  if (data.error) {
    throw new Error(data.error);
  }
  payload = data;
  availableLoras = Array.isArray(data.availableLoras) ? data.availableLoras : [];
  el.sourceBadge.textContent = data.source === "user" ? "自訂（data/）" : "出廠（defaults/）";
  el.sourceBadge.className = `cf-badge${data.source === "user" ? " customized" : ""}`;
  el.workflowHint.textContent = [
    data.description,
    `節點數 ${data.nodeCount}`,
    data.editedAt ? `上次儲存 ${data.editedAt}` : ""
  ].filter(Boolean).join("｜");
  renderLoras();
  if (el.loraPrompt) {
    el.loraPrompt.value = data.loraPrompt || "";
  }
  renderParams();
  setStatus(`已載入 ${data.name}`);
}

function collectLoras() {
  return [...el.loraList.querySelectorAll(".lora-row")].map((row) => ({
    nodeId: row.dataset.nodeId,
    slot: row.dataset.slot,
    kind: row.dataset.kind,
    on: row.querySelector('[data-role="on"]').checked,
    lora: row.querySelector('[data-role="lora"]').value,
    strength: Number(row.querySelector('[data-role="strength"]').value)
  }));
}

function collectParams() {
  return [...el.paramList.querySelectorAll(".cf-field")].map((label) => {
    const input = label.querySelector('[data-role="value"]');
    return {
      name: label.dataset.name,
      value: input.dataset.type === "number" ? Number(input.value) : input.value
    };
  });
}

async function save() {
  if (!payload?.name) {
    return;
  }
  el.saveBtn.disabled = true;
  setStatus("儲存中…");
  try {
    const data = await request("/api/comfyui/workflow", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: payload.name,
        loras: collectLoras(),
        params: collectParams(),
        loraPrompt: el.loraPrompt ? el.loraPrompt.value : ""
      })
    });
    payload = { ...data, availableLoras };
    el.sourceBadge.textContent = "自訂（data/）";
    el.sourceBadge.className = "cf-badge customized";
    await loadWorkflows(payload.name);
    await loadWorkflow(payload.name);
    setStatus("已儲存到 data/comfyui-workflows");
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    el.saveBtn.disabled = false;
  }
}

async function reset() {
  if (!payload?.name || payload.source === "builtin") {
    setStatus("builtin 沒有可還原的預設檔。", true);
    return;
  }
  setStatus("還原中…");
  try {
    await request(`/api/comfyui/workflow?name=${encodeURIComponent(payload.name)}`, { method: "DELETE" });
    await loadWorkflow(payload.name);
    await loadWorkflows(payload.name);
    setStatus("已還原出廠設定");
  } catch (error) {
    setStatus(error.message, true);
  }
}

async function runTest() {
  if (!payload?.name) {
    return;
  }
  const prompt = el.testPrompt.value.trim();
  if (!prompt) {
    setStatus("請輸入測試 prompt。", true);
    return;
  }
  el.testBtn.disabled = true;
  el.testState.textContent = "出圖中…（anima 約 30 秒）";
  el.testResult.innerHTML = "";
  try {
    const started = Date.now();
    const data = await request("/api/comfyui/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: payload.name,
        prompt,
        seed: el.testSeed.value === "" ? undefined : Number(el.testSeed.value),
        loras: collectLoras(),
        params: collectParams(),
        loraPrompt: el.loraPrompt ? el.loraPrompt.value : ""
      })
    });
    for (const image of data.images || []) {
      const img = document.createElement("img");
      img.src = image.dataUrl;
      img.alt = image.fileName || "ComfyUI 測試圖";
      img.title = `${image.fileName || ""}${image.metadata?.seed ? `｜seed ${image.metadata.seed}` : ""}`;
      el.testResult.appendChild(img);
    }
    el.testState.textContent = `完成，${Math.round((Date.now() - started) / 1000)} 秒`;
  } catch (error) {
    el.testState.textContent = error.message;
  } finally {
    el.testBtn.disabled = false;
  }
}

el.workflowSelect.addEventListener("change", () => {
  loadWorkflow(el.workflowSelect.value).catch((error) => setStatus(error.message, true));
});
el.saveBtn.addEventListener("click", save);
el.resetBtn.addEventListener("click", reset);
el.reloadBtn.addEventListener("click", () => {
  loadWorkflow(el.workflowSelect.value).catch((error) => setStatus(error.message, true));
});
el.testBtn.addEventListener("click", runTest);

(async () => {
  try {
    const name = await loadWorkflows();
    await loadWorkflow(name);
  } catch (error) {
    setStatus(error.message, true);
  }
})();

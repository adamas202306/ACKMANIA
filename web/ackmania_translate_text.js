import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const IS_KO = (() => {
    try {
        const nav = (typeof navigator !== "undefined" && (navigator.language || navigator.languages?.[0])) || "";
        return /^ko\b/i.test(String(nav).trim());
    } catch {
        return false;
    }
})();
const T = (ko, en) => (IS_KO ? ko : en);


async function call(path, data) {
    const opts = { headers: { "X-ACKMANIA-Settings": "1" } };
    if (data !== undefined) {
        opts.method = "POST";
        opts.headers["Content-Type"] = "application/json";
        opts.body = JSON.stringify(data);
    }
    const r = await api.fetchApi("/ackmania/translate/settings" + path, opts);
    let d;
    try { d = await r.json(); } catch { throw Error(T("설정 모듈을 확인하고 ComfyUI를 재시작하세요.", "Check the settings module and restart ComfyUI.")); }
    if (!r.ok) throw Error(d.error || "Translation settings failed");
    return d;
}

function el(tag, parent, text) {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    parent?.append(e);
    return e;
}

function styleBtn(btn, kind = "secondary") {
    const map = {
        primary: "background:#2f6aa8;color:#fff;border:1px solid #4a89cc;",
        danger: "background:#8b2626;color:#fff;border:1px solid #a83838;",
        secondary: "background:var(--comfy-input-bg,#3a3a3a);color:var(--input-text,#eee);border:1px solid var(--border-color,#5a5a5a);",
    };
    btn.type = "button";
    btn.style.cssText = `${map[kind] || map.secondary}border-radius:6px;padding:6px 14px;font:600 12px "Segoe UI",Arial,sans-serif;cursor:pointer;margin-right:6px;`;
    return btn;
}

function positionDialogOverNode(d, node) {
    const rect = app.canvas?.canvas?.getBoundingClientRect();
    const ds = app.canvas?.ds;
    const scale = ds?.scale || 1;
    const ox = ds?.offset?.[0] || 0;
    const oy = ds?.offset?.[1] || 0;
    const nw = node?.size?.[0] || 390;
    const nh = node?.size?.[1] || 310;
    const cx = (rect && node?.pos) ? rect.left + (node.pos[0] + nw / 2 + ox) * scale : window.innerWidth / 2;
    const cy = (rect && node?.pos) ? rect.top + (node.pos[1] + nh / 2 + oy) * scale : window.innerHeight / 2;
    const w = d.offsetWidth || 580;
    const h = d.offsetHeight || 520;
    const left = Math.max(12, Math.min(window.innerWidth - w - 12, Math.round(cx - w / 2)));
    const top = Math.max(12, Math.min(window.innerHeight - h - 12, Math.round(cy - h / 2)));
    d.style.margin = "0";
    d.style.position = "fixed";
    d.style.left = `${left}px`;
    d.style.top = `${top}px`;
}

const NODE_REFRESHERS = new Set();
let PROMPT_LIST_CACHE = [{ idx: 1, title: "Default Translation", system_prompt: "" }];

async function refreshGlobalPromptList() {
    try {
        const st = await call("/status");
        if (Array.isArray(st.system_prompts) && st.system_prompts.length) {
            PROMPT_LIST_CACHE = st.system_prompts;
        }
    } catch {}
    for (const fn of NODE_REFRESHERS) fn(PROMPT_LIST_CACHE);
}

async function dialog(node) {
    const d = el("dialog", document.body);
    d.style.cssText = "width:580px;max-width:94vw;max-height:90vh;overflow:auto;background:var(--comfy-menu-bg,#252525);color:var(--input-text,#ddd);border:1px solid var(--border-color,#666);border-radius:8px;padding:16px;font:12px 'Segoe UI',Arial,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,0.55);";
    el("h3", d, T("번역 엔진 설정 / System Prompt", "Translation Engine Settings / System Prompt")).style.marginTop = "0";
    const info = el("p", d, T("설정 읽는 중…", "Loading settings…"));
    const fields = {};

    function field(key, title, type = "text") {
        const l = el("label", d, title);
        l.style.display = "block";
        const e = el(type === "textarea" ? "textarea" : "input", l);
        if (type !== "textarea") e.type = type;
        e.style.cssText = "box-sizing:border-box;width:100%;padding:6px 8px;margin:4px 0 8px;background:var(--comfy-input-bg,#333);color:var(--input-text,#ddd);border:1px solid var(--border-color,#666);border-radius:4px";
        if (type === "password") { e.autocomplete = "off"; e.spellcheck = false; }
        fields[key] = e;
        return e;
    }

    field("deepl_key", T("DeepL API Free 키 (빈칸: 기존 키 유지)", "DeepL API Free Key (blank: keep current)"), "password");
    const backend = el("select", d);
    backend.style.cssText = "margin-bottom:8px;padding:5px 8px;background:var(--comfy-input-bg,#333);color:var(--input-text,#ddd);border:1px solid var(--border-color,#666);border-radius:4px";
    for (const b of ["ollama", "llama.cpp"]) el("option", backend, b).value = b;

    for (const [k, t] of [
        ["base_url", T("접속 URL", "Base URL")],
        ["api", T("Chat API 경로", "Chat API Path")],
        ["models_api", T("Models API 경로", "Models API Path")],
        ["model", T("모델 ID (서버에 모델이 하나면 빈칸 가능)", "Model ID (blank if server exposes one model)")],
    ]) field(k, t);
    field("api_key", T("localhost API 키 (인증 없음: none / 빈칸: 기존 값 유지)", "localhost API Key (no auth: none / blank: keep current)"), "password");

    const spBox = el("div", d);
    spBox.style.cssText = "margin:8px 0 12px;padding:10px;border:1px solid var(--border-color,#555);border-radius:6px;background:rgba(0,0,0,0.18)";
    el("div", spBox, T("localhost System Prompt 목록 (Translator = localhost 전용)", "localhost System Prompt List (Translator = localhost only)")).style.cssText = "font-weight:bold;margin-bottom:6px";

    const spBar = el("div", spBox);
    spBar.style.cssText = "display:flex;gap:6px;align-items:center;margin-bottom:8px";
    const spSelect = el("select", spBar);
    spSelect.style.cssText = "flex:1;padding:5px 8px;background:var(--comfy-input-bg,#333);color:var(--input-text,#ddd);border:1px solid var(--border-color,#666);border-radius:4px";
    const spAdd = styleBtn(el("button", spBar, T("+ 신규", "+ New")), "primary");
    spAdd.style.padding = "5px 10px"; spAdd.style.marginRight = "0";
    const spDel = styleBtn(el("button", spBar, T("삭제", "Delete")), "danger");
    spDel.style.padding = "5px 10px"; spDel.style.marginRight = "0";

    const titleLbl = el("label", spBox, "Title");
    titleLbl.style.display = "block";
    const spTitle = el("input", titleLbl);
    spTitle.type = "text";
    spTitle.style.cssText = "box-sizing:border-box;width:100%;padding:6px 8px;margin:4px 0 6px;background:var(--comfy-input-bg,#333);color:var(--input-text,#ddd);border:1px solid var(--border-color,#666);border-radius:4px";

    const promptLbl = el("label", spBox, "System Prompt");
    promptLbl.style.display = "block";
    const spText = el("textarea", promptLbl);
    spText.rows = 5;
    spText.style.cssText = "box-sizing:border-box;width:100%;padding:6px 8px;margin:4px 0 2px;background:var(--comfy-input-bg,#333);color:var(--input-text,#ddd);border:1px solid var(--border-color,#666);border-radius:4px";

    const row = el("div", d);
    row.style.cssText = "display:flex;align-items:center;gap:6px;margin-top:8px";
    const save = styleBtn(el("button", row, T("저장", "Save")), "primary");
    const test = styleBtn(el("button", row, T("저장된 설정으로 연결 확인", "Test Saved Connection")), "secondary");
    const close = styleBtn(el("button", row, T("닫기", "Close")), "secondary");
    close.style.marginLeft = "auto";
    close.style.marginRight = "0";

    const message = el("p", d, "");
    message.style.cssText = "white-space:pre-wrap;margin:10px 0 0;font-size:11.5px;color:#9cd49c";

    let data, busy = false, promptList = [], activePromptIdx = 1;
    function controls() {
        for (const x of [save, test, close, backend, spSelect, spAdd, spDel, spTitle, spText, ...Object.values(fields)]) x.disabled = busy;
    }
    function syncPromptEditorToList() {
        const item = promptList.find((p) => p.idx === activePromptIdx);
        if (!item) return;
        item.title = spTitle.value;
        item.system_prompt = spText.value;
    }
    function renderPromptSelect() {
        spSelect.innerHTML = "";
        for (const p of promptList) {
            const opt = el("option", spSelect, `[${p.idx}] ${p.title}`);
            opt.value = String(p.idx);
        }
        const current = promptList.find((p) => p.idx === activePromptIdx) || promptList[0];
        if (current) {
            activePromptIdx = current.idx;
            spSelect.value = String(current.idx);
            spTitle.value = current.title || "";
            spText.value = current.system_prompt || "";
        }
        spDel.disabled = busy || promptList.length <= 1;
    }
    spSelect.onchange = () => { syncPromptEditorToList(); activePromptIdx = Number(spSelect.value) || promptList[0]?.idx || 1; renderPromptSelect(); };
    spTitle.oninput = () => { syncPromptEditorToList(); const opt = [...spSelect.options].find((o) => Number(o.value) === activePromptIdx); if (opt) opt.textContent = `[${activePromptIdx}] ${spTitle.value}`; };
    spText.oninput = syncPromptEditorToList;
    spAdd.onclick = () => { syncPromptEditorToList(); const nextIdx = promptList.reduce((m, p) => Math.max(m, Number(p.idx) || 0), 0) + 1; promptList.push({ idx: nextIdx, title: `Prompt ${nextIdx}`, system_prompt: "" }); activePromptIdx = nextIdx; renderPromptSelect(); spTitle.focus(); };
    spDel.onclick = () => { if (promptList.length <= 1) return; promptList = promptList.filter((p) => p.idx !== activePromptIdx); activePromptIdx = promptList[0].idx; renderPromptSelect(); };
    function loadLocal() {
        if (!data) return;
        const c = data.local[backend.value];
        for (const k of ["base_url", "api", "models_api", "model"]) fields[k].value = c[k] || "";
        fields.api_key.value = "";
        fields.api_key.placeholder = c.key_configured ? T("등록됨 — 다시 표시하지 않음", "Configured — hidden") : "none";
    }
    backend.value = node.widgets.find((w) => w.name === "local_backend")?.value || "ollama";
    backend.onchange = loadLocal;
    async function refresh() {
        data = await call("/status");
        info.textContent = IS_KO ? `설정: trans_config.json / DeepL: ${data.deepl_configured ? "등록됨" : "미등록"}${data.deepl_source === "environment" ? " (환경변수 우선)" : ""}` : `Config: trans_config.json / DeepL: ${data.deepl_configured ? "Configured" : "Not set"}${data.deepl_source === "environment" ? " (env override)" : ""}`;
        promptList = (Array.isArray(data.system_prompts) && data.system_prompts.length) ? data.system_prompts.map((p) => ({ ...p })) : [{ idx: 1, title: "Default Translation", system_prompt: "" }];
        const nodeIdx = Number(node.widgets.find((w) => w.name === "system_prompt_idx")?.value) || promptList[0].idx;
        activePromptIdx = promptList.some((p) => p.idx === nodeIdx) ? nodeIdx : promptList[0].idx;
        renderPromptSelect();
        loadLocal();
        positionDialogOverNode(d, node);
    }
    async function action(fn) {
        busy = true; controls(); message.textContent = T("처리 중…", "Working…");
        try { await fn(); } catch (e) { message.textContent = e.message; }
        finally { busy = false; controls(); }
    }
    save.onclick = () => action(async () => {
        syncPromptEditorToList();
        const local = {};
        for (const k of ["base_url", "api", "models_api", "model", "api_key"]) local[k] = fields[k].value;
        await call("/save", { deepl_key: fields.deepl_key.value, local_backend: backend.value, local, system_prompts: promptList });
        fields.deepl_key.value = ""; fields.api_key.value = "";
        await refresh(); await refreshGlobalPromptList();
        message.textContent = T("저장 완료. Translator = localhost 선택 시 개별 적용됩니다.", "Saved. Applied per node when Translator = localhost.");
    });
    test.onclick = () => action(async () => {
        const provider = node.widgets.find((w) => w.name === "provider")?.value || "DeepL API Free";
        const x = await call("/check", { provider, local_backend: backend.value });
        message.textContent = x.model ? T("localhost 연결 확인: ", "localhost connected: ") + x.model : (IS_KO ? `DeepL 연결 확인: ${x.character_count} / ${x.character_limit}자` : `DeepL connected: ${x.character_count} / ${x.character_limit} chars`);
    });
    close.onclick = () => d.close();
    d.addEventListener("cancel", (e) => { if (busy) e.preventDefault(); });
    d.onclose = () => { fields.deepl_key.value = ""; fields.api_key.value = ""; d.remove(); };
    d.showModal();
    positionDialogOverNode(d, node);
    try { await refresh(); } catch (e) { message.textContent = e.message; }
}

app.registerExtension({
    name: "ACKMANIA.TranslateText.UI.V23",
    async beforeRegisterNodeDef(NodeType, nodeData) {
        if (nodeData.name !== "ACKMANIATranslateText") return;
        const original = NodeType.prototype.onNodeCreated;
        NodeType.prototype.onNodeCreated = function () {
            original?.apply(this, arguments);
            const node = this;
            for (const [name, label] of [["from_language", "From translate"], ["to_language", "To translate"], ["text_input", "Text input"], ["provider", "Translator"], ["local_backend", "Local backend"]]) {
                const w = node.widgets?.find((x) => x.name === name);
                if (w) w.label = label;
            }
            const providerWidget = node.widgets?.find((w) => w.name === "provider");
            const localBackendWidget = node.widgets?.find((w) => w.name === "local_backend");
            const idxWidget = node.widgets?.find((w) => w.name === "system_prompt_idx");
            if (idxWidget) {
                idxWidget.computeSize = () => [0, -4];
                idxWidget.draw = () => {};
                idxWidget.serializeValue = () => Number(idxWidget.value) || 1;
                if (idxWidget.inputEl) idxWidget.inputEl.style.display = "none";
            }
            const spCombo = node.addWidget("combo", "System Prompt", "[1] Default Translation", (val) => {
                const m = /^\[(\d+)\]/.exec(String(val || ""));
                if (idxWidget && m) {
                    idxWidget.value = Number(m[1]);
                    idxWidget.callback?.(idxWidget.value);
                    node.setDirtyCanvas(true, true);
                }
            }, { values: ["[1] Default Translation"], serialize: false });
            spCombo.options = { ...spCombo.options, serialize: false };

            const syncLocalOnlyControls = () => {
                const isLocal = (providerWidget?.value === "localhost");
                if (localBackendWidget) localBackendWidget.disabled = !isLocal;
                spCombo.disabled = !isLocal;
                node.setDirtyCanvas(true, true);
            };

            const syncCombo = (list) => {
                const items = Array.isArray(list) && list.length ? list : PROMPT_LIST_CACHE;
                spCombo.options.values = items.map((p) => `[${p.idx}] ${p.title}`);
                const curIdx = Number(idxWidget?.value) || items[0].idx;
                const matched = items.find((p) => p.idx === curIdx) || items[0];
                if (idxWidget) idxWidget.value = matched.idx;
                spCombo.value = `[${matched.idx}] ${matched.title}`;
                syncLocalOnlyControls();
            };
            NODE_REFRESHERS.add(syncCombo);
            const origRemoved = node.onRemoved;
            node.onRemoved = function () { NODE_REFRESHERS.delete(syncCombo); return origRemoved?.apply(this, arguments); };
            const origConfigure = node.onConfigure;
            node.onConfigure = function () { const res = origConfigure?.apply(this, arguments); syncCombo(PROMPT_LIST_CACHE); return res; };
            const button = node.addWidget("button", T("번역 설정 / API 키", "Translation Settings / API Key"), null, () => dialog(node), { serialize: false });
            button.options = { ...button.options, serialize: false };
            for (const name of ["provider", "local_backend"]) {
                const w = node.widgets.find((x) => x.name === name);
                const prior = w?.callback;
                if (w) w.callback = function () {
                    prior?.apply(this, arguments);
                    syncLocalOnlyControls();
                    if (providerWidget?.value !== "localhost") {
                        button.label = T("번역 설정 / API 키", "Translation Settings / API Key");
                        return;
                    }
                    button.label = T("localhost 연결 확인 중…", "Checking localhost…");
                    call("/check", { provider: "localhost", local_backend: localBackendWidget?.value || "ollama" })
                        .then((x) => { button.label = T("번역 설정 / API 키 — 연결됨", "Settings / API Key — Connected"); button.tooltip = x.model; node.setDirtyCanvas(true, true); })
                        .catch((e) => { button.label = T("번역 설정 / API 키 — 연결 실패", "Settings / API Key — Failed"); button.tooltip = e.message; node.setDirtyCanvas(true, true); });
                };
            }
            syncCombo(PROMPT_LIST_CACHE);
            refreshGlobalPromptList();
            node.setSize([390, 310]);
        };
    },
});

import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const IS_KO = /^ko\b/i.test((typeof navigator !== "undefined" && navigator.language) || "");

function displayName(obj) {
    if (!obj) return "";
    if (IS_KO) return obj.kor || obj.eng || obj.id || "";
    return obj.eng || obj.kor || obj.id || "";
}

function positionDialogOverNode(d, node) {
    const rect = app.canvas?.canvas?.getBoundingClientRect();
    const ds = app.canvas?.ds;
    const scale = ds?.scale || 1;
    const ox = ds?.offset?.[0] || 0;
    const oy = ds?.offset?.[1] || 0;
    const nw = node?.size?.[0] || 380;
    const nh = node?.size?.[1] || 560;
    const cx = (rect && node?.pos) ? rect.left + (node.pos[0] + nw / 2 + ox) * scale : window.innerWidth / 2;
    const cy = (rect && node?.pos) ? rect.top + (node.pos[1] + nh / 2 + oy) * scale : window.innerHeight / 2;
    const w = d.offsetWidth || 760;
    const h = d.offsetHeight || 560;
    const left = Math.max(12, Math.min(window.innerWidth - w - 12, Math.round(cx - w / 2)));
    const top = Math.max(12, Math.min(window.innerHeight - h - 12, Math.round(cy - h / 2)));
    d.style.margin = "0";
    d.style.position = "fixed";
    d.style.left = `${left}px`;
    d.style.top = `${top}px`;
}

const NODE_CONFIGS = {
    ACKMANProfileAssetSelector: {
        kind: "profile",
        datasets: [{ key: "single", label: "single-asset.json", schema: "sex" }],
        tabs: ["Man", "Woman"],
        defaultTab: "Woman",
        filterItem(item, tab) {
            return tab === "Man" ? (item.sex === 1 || item.sex === 3) : (item.sex === 2 || item.sex === 3);
        },
        slotKey(tab, cat, item) {
            if (item && typeof item.id === "string" && item.id.startsWith("SAWo_")) {
                return `${tab}::SAWo`;
            }
            return `${tab}::${cat}`;
        },
        badgeLabel(entry) {
            const prefix = entry.tab === "Man" ? "M-" : "W-";
            return `${prefix}${entry.cat}`;
        },
        badgeClass(entry) {
            return entry.tab === "Man" ? "ack-badge-blue" : "ack-badge-orange";
        },
    },
    ACKMANPoseAssetSelector: {
        kind: "pose",
        datasets: [{ key: "couple", label: "couple-asset.json", schema: "sex" }],
        tabs: ["Couple", "Man", "Woman"],
        defaultTab: "Couple",
        filterItem(item, tab) {
            const target = tab === "Man" ? 1 : tab === "Woman" ? 2 : 3;
            return item.sex === target;
        },
        slotKey(tab, cat) {
            return `${tab}::${cat}`;
        },
        badgeLabel(entry) {
            const prefix = entry.tab === "Man" ? "M-" : entry.tab === "Woman" ? "W-" : "C-";
            return `${prefix}${displayName(entry)}`;
        },
        badgeClass(entry) {
            return entry.tab === "Man" ? "ack-badge-blue" : "ack-badge-orange";
        },
    },
    ACKMANSceneLightSelector: {
        kind: "scene_light",
        datasets: [
            { key: "scenes", label: "Profile-Scenes.json (Scene)", schema: "sub" },
            { key: "lc", label: "Profile-LC.json (Light & Color)", schema: "sub" },
            { key: "effect", label: "Profile-Effect.json (Effect)", schema: "sub" },
        ],
        tabs: ["Scene", "Light & Color", "Effect"],
        defaultTab: "Scene",
        filterItem(item, tab) {
            return item.group === tab;
        },
        slotKey(tab, cat) {
            return `${tab}::${cat}`;
        },
        badgeLabel(entry) {
            return displayName(entry);
        },
        badgeClass() {
            return "ack-badge-orange";
        },
    },
};

const CATALOG_CACHE = {};

async function fetchCatalog(kind, force = false) {
    if (!force && CATALOG_CACHE[kind]) return CATALOG_CACHE[kind];
    const resp = await api.fetchApi(`/ackmania/assets/catalog/${kind}`);
    if (!resp.ok) throw new Error(`Failed to load ${kind} catalog`);
    const data = await resp.json();
    CATALOG_CACHE[kind] = Array.isArray(data.items) ? data.items : [];
    return CATALOG_CACHE[kind];
}

function injectStyles() {
    if (document.getElementById("ackmania-asset-v8-style")) return;
    const style = document.createElement("style");
    style.id = "ackmania-asset-v8-style";
    style.textContent = `
.ack-as-root{display:flex;flex-direction:column;gap:6px;width:100%;height:100%;box-sizing:border-box;padding:4px;overflow:hidden;contain:layout style;font:12px/1.25 "Segoe UI",Arial,sans-serif;color:var(--input-text,#ddd);background:transparent;user-select:none}
.ack-as-top{display:flex;justify-content:flex-end;align-items:center;gap:6px;flex:0 0 auto}
.ack-as-toggle{display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-weight:600;font-size:11px;color:var(--input-text,#ddd)}
.ack-as-switch{position:relative;width:32px;height:16px;border-radius:999px;background:var(--comfy-input-bg,#3a3a3a);transition:background .15s;border:1px solid var(--border-color,#666);box-sizing:border-box}
.ack-as-switch.on{background:#3a8f42;border-color:#4fb358}
.ack-as-switch::after{content:"";position:absolute;top:1px;left:1px;width:12px;height:12px;border-radius:50%;background:#e6e6e6;transition:transform .15s}
.ack-as-switch.on::after{transform:translateX(16px)}
.ack-as-selected-box{flex:0 0 auto;background:var(--comfy-input-bg,#252525);border:1px solid var(--border-color,#444);border-radius:4px;padding:5px 7px;min-height:76px;max-height:92px;display:flex;flex-direction:column;gap:5px;box-sizing:border-box;overflow:hidden}
.ack-as-selected-head{display:flex;justify-content:space-between;align-items:center;flex:0 0 auto}
.ack-as-selected-title{font-weight:700;font-size:11px;color:var(--fg-color,#e0e0e0)}
.ack-as-clear{background:#8b2626;color:#f5f5f5;border:1px solid #a83838;border-radius:4px;padding:1px 8px;font-size:10px;font-weight:700;cursor:pointer}
.ack-as-clear:hover{background:#a93232}
.ack-as-badges{display:flex;flex-wrap:wrap;align-content:flex-start;gap:4px;flex:1 1 auto;overflow-y:auto;min-height:44px}
.ack-badge{padding:2px 7px;border-radius:999px;font-size:10px;line-height:1.2;font-weight:600;color:#fff;cursor:pointer;border:1px solid rgba(255,255,255,.15);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ack-badge-orange{background:#b85a20}
.ack-badge-blue{background:#246fa3}
.ack-badge:hover{filter:brightness(1.15)}
.ack-as-bar{display:flex;justify-content:space-between;align-items:center;gap:6px;flex:0 0 auto;border-top:1px solid var(--border-color,#444);padding-top:5px}
.ack-as-tabs{display:flex;gap:4px;flex-wrap:wrap}
.ack-as-tab{padding:3px 7px;border-radius:4px;border:1px solid var(--border-color,#555);background:var(--comfy-input-bg,#2b2b2b);color:var(--input-text,#ccc);font-size:11px;font-weight:600;cursor:pointer}
.ack-as-tab.active{background:#3a5b82;color:#fff;border-color:#5b83b3}
.ack-as-cat{flex:1 1 95px;max-width:170px;padding:3px 6px;border:1px solid var(--border-color,#555);border-radius:4px;background:var(--comfy-input-bg,#2b2b2b);color:var(--input-text,#ddd);font-size:11px;font-weight:600}
.ack-as-grid{flex:1 1 auto;min-height:140px;overflow-y:auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:6px;background:var(--comfy-menu-bg,#1d1d1d);border:1px solid var(--border-color,#444);border-radius:4px;align-content:start;box-sizing:border-box}
.ack-as-tile{display:flex;flex-direction:column;align-items:center;gap:4px;padding:4px;border-radius:4px;cursor:pointer;border:1px solid transparent;background:var(--comfy-input-bg,#262626);transition:background .12s,border-color .12s}
.ack-as-tile:hover{background:#30353d;border-color:#555}
.ack-as-tile.selected{background:#264631;border-color:#52b86a}
.ack-as-imgbox{width:100%;aspect-ratio:1/1;border:1px solid var(--border-color,#444);background:#181818;display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative;box-sizing:border-box;border-radius:2px}
.ack-as-imgbox img{width:100%;height:100%;object-fit:cover;display:block}
.ack-as-placeholder{width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#777;font-size:11px;font-weight:600;background:linear-gradient(to top right,transparent calc(50% - 1px),#333 50%,transparent calc(50% + 1px)),linear-gradient(to bottom right,transparent calc(50% - 1px),#333 50%,transparent calc(50% + 1px))}
.ack-as-label{font-size:11px;font-weight:600;color:var(--input-text,#ddd);text-align:center;word-break:keep-all;line-height:1.2}
.ack-as-empty{grid-column:1/-1;text-align:center;color:#888;padding:18px 6px;font-size:11px}
.ack-as-footer{flex:0 0 auto;display:flex;justify-content:flex-end;align-items:center;padding:2px 2px 0}
.ack-as-edit-link{color:#7eb6f5;font-size:11px;text-decoration:underline;cursor:pointer}
.ack-as-edit-link:hover{color:#a8d1ff}
dialog.ack-ed-dlg{width:760px;max-width:94vw;max-height:88vh;padding:16px;background:var(--comfy-menu-bg,#252525);color:var(--input-text,#ddd);border:1px solid var(--border-color,#666);border-radius:8px;box-shadow:0 12px 32px rgba(0,0,0,.55);font:12px/1.35 "Segoe UI",Arial,sans-serif;box-sizing:border-box}
dialog.ack-ed-dlg::backdrop{background:rgba(0,0,0,.55)}
.ack-ed-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;border-bottom:1px solid var(--border-color,#444);padding-bottom:8px}
.ack-ed-body{display:grid;grid-template-columns:240px 1fr;gap:12px;height:460px;max-height:64vh}
.ack-ed-left{display:flex;flex-direction:column;gap:6px;overflow:hidden}
.ack-ed-list{flex:1 1 auto;overflow-y:auto;border:1px solid var(--border-color,#444);border-radius:4px;background:#1a1a1a}
.ack-ed-item{padding:6px 8px;cursor:pointer;border-bottom:1px solid #2b2b2b;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ack-ed-item:hover{background:#2d343e}
.ack-ed-item.active{background:#3a5b82;color:#fff}
.ack-ed-right{display:flex;flex-direction:column;gap:7px;overflow-y:auto;padding-right:4px}
.ack-ed-row{display:flex;flex-direction:column;gap:3px}
.ack-ed-row label{font-size:11px;font-weight:600;color:#bbb}
.ack-ed-row input,.ack-ed-row select,.ack-ed-row textarea{width:100%;box-sizing:border-box;padding:6px 8px;background:var(--comfy-input-bg,#2b2b2b);color:var(--input-text,#eee);border:1px solid var(--border-color,#555);border-radius:4px;font:12px "Segoe UI",Arial,sans-serif}
.ack-ed-imgrow{display:flex;gap:6px;align-items:center}
.ack-ed-imgrow input{flex:1 1 auto}
.ack-ed-preview{width:84px;height:84px;border:1px solid #444;background:#161616;border-radius:4px;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:10px;color:#777}
.ack-ed-preview img{width:100%;height:100%;object-fit:cover}
.ack-ed-actions{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px;border-top:1px solid var(--border-color,#444);padding-top:10px}
.ack-ed-btn{padding:6px 14px;border-radius:6px;border:1px solid #5a5a5a;background:#3a3a3a;color:#eee;font:600 12px "Segoe UI",Arial,sans-serif;cursor:pointer}
.ack-ed-btn:hover{filter:brightness(1.12)}
.ack-ed-btn.primary{background:#2f6aa8;border-color:#4a89cc;color:#fff}
.ack-ed-btn.danger{background:#8b2626;border-color:#a83838;color:#fff}
.ack-ed-msg{font-size:11.5px;color:#9cd49c;min-height:16px}
`;
    document.head.appendChild(style);
}

function hideWidget(widget) {
    if (!widget) return;
    widget.computeSize = () => [0, -4];
    widget.draw = () => {};
    if (widget.inputEl) widget.inputEl.style.display = "none";
}

function parseState(raw, cfg) {
    try {
        const obj = typeof raw === "string" && raw.trim() ? JSON.parse(raw) : {};
        if (obj && typeof obj === "object") {
            return {
                tab: cfg.tabs.includes(obj.tab) ? obj.tab : cfg.defaultTab,
                cat: typeof obj.cat === "string" ? obj.cat : "",
                selected: Array.isArray(obj.selected) ? obj.selected : [],
            };
        }
    } catch {}
    return { tab: cfg.defaultTab, cat: "", selected: [] };
}

async function openProfileEditor(node, cfg, initialTab, onSaved) {
    const dlg = document.createElement("dialog");
    dlg.className = "ack-ed-dlg";
    document.body.append(dlg);

    let activeDs = cfg.datasets[0];
    if (cfg.kind === "scene_light") {
        if (initialTab === "Light & Color") activeDs = cfg.datasets[1];
        else if (initialTab === "Effect") activeDs = cfg.datasets[2];
    }
    let rows = [];
    let selectedIndex = -1;

    const head = document.createElement("div");
    head.className = "ack-ed-head";
    const title = document.createElement("strong");
    title.textContent = "Profile JSON Editor";
    const dsSelect = document.createElement("select");
    dsSelect.style.cssText = "padding:5px 8px;background:#2b2b2b;color:#eee;border:1px solid #555;border-radius:4px";
    for (const ds of cfg.datasets) {
        const opt = document.createElement("option");
        opt.value = ds.key;
        opt.textContent = ds.label;
        dsSelect.append(opt);
    }
    dsSelect.value = activeDs.key;
    if (cfg.datasets.length === 1) dsSelect.disabled = true;
    head.append(title, dsSelect);

    const body = document.createElement("div");
    body.className = "ack-ed-body";

    const left = document.createElement("div");
    left.className = "ack-ed-left";
    const searchRow = document.createElement("div");
    searchRow.style.cssText = "display:flex;gap:6px";
    const searchInput = document.createElement("input");
    searchInput.type = "text";
    searchInput.placeholder = IS_KO ? "검색 (KOR/ENG/CAT/IDX)" : "Search (KOR/ENG/CAT/IDX)";
    searchInput.style.cssText = "flex:1;padding:5px 8px;background:#2b2b2b;color:#eee;border:1px solid #555;border-radius:4px";
    const newBtn = document.createElement("button");
    newBtn.type = "button";
    newBtn.className = "ack-ed-btn primary";
    newBtn.textContent = "+ New";
    searchRow.append(searchInput, newBtn);
    const listEl = document.createElement("div");
    listEl.className = "ack-ed-list";
    left.append(searchRow, listEl);

    const right = document.createElement("div");
    right.className = "ack-ed-right";
    body.append(left, right);

    const msgEl = document.createElement("div");
    msgEl.className = "ack-ed-msg";

    const actions = document.createElement("div");
    actions.className = "ack-ed-actions";
    const leftBtns = document.createElement("div");
    leftBtns.style.cssText = "display:flex;gap:6px";
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "ack-ed-btn danger";
    delBtn.textContent = IS_KO ? "삭제" : "Delete";
    leftBtns.append(delBtn);

    const rightBtns = document.createElement("div");
    rightBtns.style.cssText = "display:flex;gap:6px";
    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "ack-ed-btn primary";
    saveBtn.textContent = IS_KO ? "저장" : "Save";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ack-ed-btn";
    closeBtn.textContent = IS_KO ? "닫기" : "Close";
    rightBtns.append(saveBtn, closeBtn);
    actions.append(leftBtns, msgEl, rightBtns);

    dlg.append(head, body, actions);

    const fields = {};
    let previewBox = null;

    const updatePreview = (imgName) => {
        if (!previewBox) return;
        previewBox.innerHTML = "";
        if (imgName && imgName.trim()) {
            const img = document.createElement("img");
            img.src = api.apiURL(`/ackmania/assets/image?path=${encodeURIComponent(imgName.trim())}&t=${Date.now()}`);
            img.onerror = () => { previewBox.textContent = "No Img"; };
            previewBox.append(img);
        } else {
            previewBox.textContent = "No Img";
        }
    };

    const defaultCatForSub = () => (activeDs.key === "scenes" ? "Scene" : activeDs.key === "effect" ? "Effect" : "Light_Color");

    const buildForm = () => {
        right.innerHTML = "";
        for (const k of Object.keys(fields)) delete fields[k];

        const addField = (key, label, type = "text") => {
            const row = document.createElement("div");
            row.className = "ack-ed-row";
            const lbl = document.createElement("label");
            lbl.textContent = label;
            let el;
            if (type === "textarea") {
                el = document.createElement("textarea");
                el.rows = 4;
            } else if (type === "sex") {
                el = document.createElement("select");
                const opts = cfg.kind === "pose"
                    ? [["1", "1 (Man)"], ["2", "2 (Woman)"], ["3", "3 (Couple)"]]
                    : [["1", "1 (Man)"], ["2", "2 (Woman)"], ["3", "3 (Unisex)"]];
                for (const [v, t] of opts) {
                    const o = document.createElement("option");
                    o.value = v;
                    o.textContent = t;
                    el.append(o);
                }
            } else {
                el = document.createElement("input");
                el.type = "text";
            }
            row.append(lbl, el);
            right.append(row);
            fields[key] = el;
            return el;
        };

        addField("IDX", "IDX");
        if (activeDs.schema === "sex") {
            addField("SEX", "SEX", "sex");
            addField("CAT", "CAT");
        } else {
            addField("CAT", "CAT (Scene / Light_Color / Effect)");
            addField("SUB", "SUB (Category)");
        }
        addField("KOR", "KOR");
        addField("ENG", "ENG");
        addField("DESC", activeDs.schema === "sex" ? "Desc" : "DESC", "textarea");

        const imgRow = document.createElement("div");
        imgRow.className = "ack-ed-row";
        const imgLbl = document.createElement("label");
        imgLbl.textContent = "IMG (assets/Ref/)";
        const imgCtrl = document.createElement("div");
        imgCtrl.className = "ack-ed-imgrow";
        const imgInput = document.createElement("input");
        imgInput.type = "text";
        imgInput.placeholder = "filename.webp";
        const uploadBtn = document.createElement("button");
        uploadBtn.type = "button";
        uploadBtn.className = "ack-ed-btn";
        uploadBtn.textContent = IS_KO ? "이미지 등록" : "Upload Image";
        const fileInput = document.createElement("input");
        fileInput.type = "file";
        fileInput.accept = "image/*";
        fileInput.style.display = "none";

        uploadBtn.onclick = () => fileInput.click();
        fileInput.onchange = async () => {
            const file = fileInput.files?.[0];
            if (!file) return;
            msgEl.textContent = IS_KO ? "이미지 복사 중..." : "Uploading image...";
            try {
                const fd = new FormData();
                fd.append("file", file, file.name);
                const resp = await api.fetchApi("/ackmania/assets/upload_image", { method: "POST", body: fd });
                const res = await resp.json();
                if (!resp.ok) throw new Error(res.error || "Upload failed");
                imgInput.value = res.filename;
                updatePreview(res.filename);
                msgEl.textContent = IS_KO ? `Ref 폴더에 저장됨: ${res.filename}` : `Saved to Ref/: ${res.filename}`;
            } catch (err) {
                msgEl.textContent = err.message;
            } finally {
                fileInput.value = "";
            }
        };
        imgInput.oninput = () => updatePreview(imgInput.value);

        previewBox = document.createElement("div");
        previewBox.className = "ack-ed-preview";
        previewBox.textContent = "No Img";

        imgCtrl.append(imgInput, uploadBtn, fileInput);
        imgRow.append(imgLbl, imgCtrl, previewBox);
        right.append(imgRow);
        fields.IMG = imgInput;
    };

    const fillForm = (row) => {
        if (!row) {
            fields.IDX.value = "";
            if (activeDs.schema === "sex") {
                fields.SEX.value = "3";
                fields.CAT.value = "";
            } else {
                fields.CAT.value = defaultCatForSub();
                fields.SUB.value = "";
            }
            fields.KOR.value = "";
            fields.ENG.value = "";
            fields.DESC.value = "";
            fields.IMG.value = "";
            updatePreview("");
            return;
        }
        fields.IDX.value = row.IDX ?? "";
        if (activeDs.schema === "sex") {
            fields.SEX.value = String(row.SEX ?? 3);
            fields.CAT.value = row.CAT ?? "";
            fields.DESC.value = row.Desc ?? "";
        } else {
            fields.CAT.value = row.CAT ?? defaultCatForSub();
            fields.SUB.value = row.SUB ?? "";
            fields.DESC.value = row.DESC ?? "";
        }
        fields.KOR.value = row.KOR ?? "";
        fields.ENG.value = row.ENG ?? "";
        fields.IMG.value = row.IMG ?? "";
        updatePreview(row.IMG ?? "");
    };

    const renderList = () => {
        listEl.innerHTML = "";
        const q = searchInput.value.trim().toLowerCase();
        rows.forEach((r, idx) => {
            const label = `[${r.SUB || r.CAT || ""}] ${IS_KO ? (r.KOR || r.ENG || r.IDX || idx) : (r.ENG || r.KOR || r.IDX || idx)}`;
            if (q && !`${r.IDX || ""} ${r.CAT || ""} ${r.SUB || ""} ${r.KOR || ""} ${r.ENG || ""}`.toLowerCase().includes(q)) return;
            const div = document.createElement("div");
            div.className = "ack-ed-item" + (idx === selectedIndex ? " active" : "");
            div.textContent = label;
            div.onclick = () => {
                selectedIndex = idx;
                fillForm(rows[idx]);
                renderList();
            };
            listEl.append(div);
        });
    };

    const loadDataset = async () => {
        msgEl.textContent = IS_KO ? "불러오는 중..." : "Loading...";
        buildForm();
        try {
            const resp = await api.fetchApi(`/ackmania/assets/raw/${activeDs.key}`);
            const data = await resp.json();
            if (!resp.ok) throw new Error(data.error || "Failed to load JSON");
            rows = Array.isArray(data.rows) ? data.rows : [];
            selectedIndex = rows.length ? 0 : -1;
            fillForm(selectedIndex >= 0 ? rows[selectedIndex] : null);
            renderList();
            msgEl.textContent = `${data.filename} (${rows.length})`;
            positionDialogOverNode(dlg, node);
        } catch (err) {
            msgEl.textContent = err.message;
        }
    };

    const persistRows = async (statusText) => {
        const resp = await api.fetchApi(`/ackmania/assets/save/${activeDs.key}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ rows }),
        });
        const res = await resp.json();
        if (!resp.ok) throw new Error(res.error || "Save failed");
        delete CATALOG_CACHE[cfg.kind];
        await onSaved();
        msgEl.textContent = statusText;
    };

    dsSelect.onchange = () => {
        activeDs = cfg.datasets.find((d) => d.key === dsSelect.value) || cfg.datasets[0];
        loadDataset();
    };
    searchInput.oninput = renderList;
    newBtn.onclick = () => {
        selectedIndex = -1;
        fillForm(null);
        renderList();
        msgEl.textContent = IS_KO ? "신규 항목 입력 후 저장하세요." : "Fill fields and click Save.";
    };
    saveBtn.onclick = async () => {
        const imgVal = fields.IMG.value.trim() || null;
        let obj;
        if (activeDs.schema === "sex") {
            obj = {
                IDX: fields.IDX.value.trim() || null,
                SEX: Number(fields.SEX.value) || 3,
                CAT: fields.CAT.value.trim(),
                KOR: fields.KOR.value.trim(),
                ENG: fields.ENG.value.trim(),
                Desc: fields.DESC.value.trim(),
                IMG: imgVal,
            };
        } else {
            obj = {
                IDX: fields.IDX.value.trim() || null,
                CAT: fields.CAT.value.trim() || defaultCatForSub(),
                SUB: fields.SUB.value.trim(),
                KOR: fields.KOR.value.trim(),
                ENG: fields.ENG.value.trim(),
                DESC: fields.DESC.value.trim(),
                IMG: imgVal,
            };
        }
        if (selectedIndex >= 0 && selectedIndex < rows.length) rows[selectedIndex] = obj;
        else { rows.push(obj); selectedIndex = rows.length - 1; }
        try {
            await persistRows(IS_KO ? "저장 완료." : "Saved.");
            renderList();
        } catch (err) {
            msgEl.textContent = err.message;
        }
    };
    delBtn.onclick = async () => {
        if (selectedIndex < 0 || selectedIndex >= rows.length) return;
        rows.splice(selectedIndex, 1);
        selectedIndex = rows.length ? Math.min(selectedIndex, rows.length - 1) : -1;
        try {
            await persistRows(IS_KO ? "삭제 완료." : "Deleted.");
            fillForm(selectedIndex >= 0 ? rows[selectedIndex] : null);
            renderList();
        } catch (err) {
            msgEl.textContent = err.message;
        }
    };
    closeBtn.onclick = () => dlg.close();
    dlg.onclose = () => dlg.remove();
    dlg.showModal();
    positionDialogOverNode(dlg, node);
    await loadDataset();
}

app.registerExtension({
    name: "ACKMANIA.AssetSelectors.V8",
    async beforeRegisterNodeDef(NodeType, nodeData) {
        const cfg = NODE_CONFIGS[nodeData.name];
        if (!cfg) return;
        injectStyles();

        const origCreated = NodeType.prototype.onNodeCreated;
        NodeType.prototype.onNodeCreated = function () {
            origCreated?.apply(this, arguments);
            const node = this;
            const enableWidget = node.widgets?.find((w) => w.name === "enable");
            const stateWidget = node.widgets?.find((w) => w.name === "state");
            hideWidget(enableWidget);
            hideWidget(stateWidget);

            let state = parseState(stateWidget?.value, cfg);
            let catalog = [];

            const root = document.createElement("div");
            root.className = "ack-as-root";

            const topRow = document.createElement("div");
            topRow.className = "ack-as-top";
            const toggleBtn = document.createElement("div");
            toggleBtn.className = "ack-as-toggle";
            const switchEl = document.createElement("span");
            switchEl.className = "ack-as-switch";
            const toggleText = document.createElement("span");
            toggleText.textContent = "Enable";
            toggleBtn.append(switchEl, toggleText);
            topRow.append(toggleBtn);
            root.append(topRow);

            const syncEnableUI = () => {
                const on = enableWidget ? Boolean(enableWidget.value) : true;
                switchEl.classList.toggle("on", on);
            };
            toggleBtn.onclick = () => {
                if (enableWidget) {
                    enableWidget.value = !enableWidget.value;
                    enableWidget.callback?.(enableWidget.value);
                }
                syncEnableUI();
                node.setDirtyCanvas(true, true);
            };

            const selBox = document.createElement("div");
            selBox.className = "ack-as-selected-box";
            const selHead = document.createElement("div");
            selHead.className = "ack-as-selected-head";
            const selTitle = document.createElement("span");
            selTitle.className = "ack-as-selected-title";
            selTitle.textContent = "Selected assets.";
            const clearBtn = document.createElement("button");
            clearBtn.className = "ack-as-clear";
            clearBtn.type = "button";
            clearBtn.textContent = "Clear";
            selHead.append(selTitle, clearBtn);
            const badgeWrap = document.createElement("div");
            badgeWrap.className = "ack-as-badges";
            selBox.append(selHead, badgeWrap);
            root.append(selBox);

            const bar = document.createElement("div");
            bar.className = "ack-as-bar";
            const tabsWrap = document.createElement("div");
            tabsWrap.className = "ack-as-tabs";
            const catSelect = document.createElement("select");
            catSelect.className = "ack-as-cat";
            bar.append(tabsWrap, catSelect);
            root.append(bar);

            const grid = document.createElement("div");
            grid.className = "ack-as-grid";
            root.append(grid);

            const footer = document.createElement("div");
            footer.className = "ack-as-footer";
            const editLink = document.createElement("a");
            editLink.className = "ack-as-edit-link";
            editLink.href = "#";
            editLink.textContent = "edit profile";
            footer.append(editLink);
            root.append(footer);

            const saveState = () => {
                if (stateWidget) stateWidget.value = JSON.stringify(state);
                node.setDirtyCanvas(true, true);
            };

            const resolveEntry = (entry) => {
                const found = catalog.find((x) => x.id === entry.id);
                return found ? { ...entry, kor: found.kor, eng: found.eng } : entry;
            };

            const renderBadges = () => {
                badgeWrap.innerHTML = "";
                for (const rawEntry of state.selected) {
                    const entry = resolveEntry(rawEntry);
                    const b = document.createElement("span");
                    b.className = `ack-badge ${cfg.badgeClass(entry)}`;
                    b.textContent = cfg.badgeLabel(entry);
                    b.title = IS_KO ? `${displayName(entry)} (클릭하여 해제)` : `${displayName(entry)} (Click to remove)`;
                    b.onclick = () => {
                        state.selected = state.selected.filter((x) => x.slot !== entry.slot);
                        saveState();
                        renderBadges();
                        renderGrid();
                    };
                    badgeWrap.append(b);
                }
            };

            const renderTabs = () => {
                tabsWrap.innerHTML = "";
                for (const t of cfg.tabs) {
                    const btn = document.createElement("button");
                    btn.type = "button";
                    btn.className = "ack-as-tab" + (state.tab === t ? " active" : "");
                    btn.textContent = t;
                    btn.onclick = () => {
                        if (state.tab === t) return;
                        state.tab = t;
                        renderTabs();
                        renderCats();
                        renderGrid();
                        saveState();
                    };
                    tabsWrap.append(btn);
                }
            };

            const getFilteredByTab = () => catalog.filter((item) => cfg.filterItem(item, state.tab));

            const renderCats = () => {
                const items = getFilteredByTab();
                const cats = [...new Set(items.map((x) => x.cat))];
                catSelect.innerHTML = "";
                if (!cats.length) {
                    const opt = document.createElement("option");
                    opt.value = "";
                    opt.textContent = IS_KO ? "(항목 없음)" : "(Empty)";
                    catSelect.append(opt);
                    state.cat = "";
                    return;
                }
                if (!cats.includes(state.cat)) state.cat = cats[0];
                for (const c of cats) {
                    const opt = document.createElement("option");
                    opt.value = c;
                    opt.textContent = c;
                    catSelect.append(opt);
                }
                catSelect.value = state.cat;
            };

            const renderGrid = () => {
                grid.innerHTML = "";
                const items = getFilteredByTab().filter((x) => x.cat === state.cat);
                if (!items.length) {
                    const empty = document.createElement("div");
                    empty.className = "ack-as-empty";
                    empty.textContent = IS_KO ? "표시할 항목이 없습니다." : "No items to display.";
                    grid.append(empty);
                    return;
                }
                for (const item of items) {
                    const itemSlot = cfg.slotKey(state.tab, state.cat, item);
                    const selectedEntry = state.selected.find((x) => x.slot === itemSlot);
                    const isSelected = Boolean(selectedEntry && selectedEntry.id === item.id);
                    const titleText = displayName(item);
                    const tile = document.createElement("div");
                    tile.className = "ack-as-tile" + (isSelected ? " selected" : "");
                    const imgBox = document.createElement("div");
                    imgBox.className = "ack-as-imgbox";
                    if (item.img) {
                        const img = document.createElement("img");
                        img.loading = "lazy";
                        img.alt = titleText;
                        img.src = api.apiURL(`/ackmania/assets/image?path=${encodeURIComponent(item.img)}`);
                        img.onerror = () => {
                            imgBox.innerHTML = "";
                            const ph = document.createElement("div");
                            ph.className = "ack-as-placeholder";
                            ph.textContent = "IMG";
                            imgBox.append(ph);
                        };
                        imgBox.append(img);
                    } else {
                        const ph = document.createElement("div");
                        ph.className = "ack-as-placeholder";
                        ph.textContent = "IMG";
                        imgBox.append(ph);
                    }
                    const lbl = document.createElement("div");
                    lbl.className = "ack-as-label";
                    lbl.textContent = titleText;
                    tile.append(imgBox, lbl);
                    tile.onclick = () => {
                        if (isSelected) {
                            state.selected = state.selected.filter((x) => x.slot !== itemSlot);
                        } else {
                            state.selected = state.selected.filter((x) => x.slot !== itemSlot);
                            state.selected.push({
                                slot: itemSlot,
                                id: item.id,
                                tab: state.tab,
                                cat: item.cat,
                                kor: item.kor,
                                eng: item.eng,
                            });
                        }
                        saveState();
                        renderBadges();
                        renderGrid();
                    };
                    grid.append(tile);
                }
            };

            const reloadUI = () => {
                state = parseState(stateWidget?.value, cfg);
                syncEnableUI();
                renderTabs();
                renderCats();
                renderBadges();
                renderGrid();
            };

            editLink.onclick = (e) => {
                e.preventDefault();
                openProfileEditor(node, cfg, state.tab, async () => {
                    catalog = await fetchCatalog(cfg.kind, true);
                    reloadUI();
                });
            };

            clearBtn.onclick = () => {
                state.selected = [];
                saveState();
                renderBadges();
                renderGrid();
            };

            catSelect.onchange = () => {
                state.cat = catSelect.value;
                saveState();
                renderGrid();
            };

            node.addDOMWidget("ack_asset_ui", "div", root, {
                serialize: false,
                hideOnZoom: true,
                getMinHeight: () => 400,
            });
            node.setSize([380, 560]);

            const origConfigure = node.onConfigure;
            node.onConfigure = function () {
                const res = origConfigure?.apply(this, arguments);
                reloadUI();
                return res;
            };

            syncEnableUI();
            fetchCatalog(cfg.kind)
                .then((items) => {
                    catalog = items;
                    reloadUI();
                })
                .catch((err) => {
                    grid.innerHTML = `<div class="ack-as-empty">${IS_KO ? "데이터 로드 실패" : "Failed to load data"}: ${err.message}</div>`;
                });
        };
    },
});

import { app } from "../../scripts/app.js";

const IS_KO = /^ko\b/i.test((typeof navigator !== "undefined" && navigator.language) || "");

const SHOT_MODES = [
    { key: "normal", ko: "일반", en: "Normal" },
    { key: "closeup", ko: "클로즈업 샷", en: "Close-up" },
    { key: "fullbody", ko: "전신 샷", en: "Full Body" },
    { key: "widescene", ko: "전경 샷", en: "Wide Scene" },
];

const FOCUS_MODES = [
    { key: "subject", ko: "인물 중심", en: "Subject Focus" },
    { key: "atmosphere", ko: "분위기 중심", en: "Atmosphere Focus" },
];

const INPUT_LABELS = {
    appearance: IS_KO ? "외모/외형" : "Appearance",
    action: IS_KO ? "행동/행위" : "Action",
    emotion: IS_KO ? "표정/감정" : "Emotion",
    scene: IS_KO ? "공간/배경" : "Scene/BG",
    camera: IS_KO ? "카메라 구도" : "Camera",
};

function injectStyles() {
    if (document.getElementById("ackman-textbox-v21-style")) return;
    const style = document.createElement("style");
    style.id = "ackman-textbox-v21-style";
    style.textContent = `
.ack-tb-wrap{display:flex;flex-direction:column;gap:6px;width:100%;height:100%;padding:4px;box-sizing:border-box;overflow:hidden;font:11px/1.2 "Segoe UI",Arial,sans-serif;color:var(--input-text,#ddd);user-select:none}
.ack-tb-track{position:relative;display:grid;align-items:center;flex:0 0 auto;background:var(--comfy-input-bg,#252525);border:1px solid var(--border-color,#4a4a4a);border-radius:6px;padding:2px;box-sizing:border-box;overflow:hidden}
.ack-tb-track.cols-4{grid-template-columns:repeat(4,minmax(0,1fr))}
.ack-tb-track.cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}
.ack-tb-track.locked{opacity:.58;pointer-events:none}
.ack-tb-thumb{position:absolute;top:2px;bottom:2px;left:2px;background:#3a5b82;border:1px solid #5b83b3;border-radius:4px;box-sizing:border-box;transition:transform .16s ease;pointer-events:none}
.ack-tb-track.cols-4 .ack-tb-thumb{width:calc(25% - 1px)}
.ack-tb-track.cols-2 .ack-tb-thumb{width:calc(50% - 2px)}
.ack-tb-opt{position:relative;z-index:1;text-align:center;padding:5px 2px;cursor:pointer;color:var(--input-text,#bbb);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:color .14s}
.ack-tb-opt.active,.ack-tb-opt:hover{color:#fff}
.ack-tb-textarea{flex:1 1 auto;width:100%;min-height:90px;resize:none;box-sizing:border-box;padding:7px 8px;background:var(--comfy-input-bg,#222);color:var(--input-text,#eee);border:1px solid var(--border-color,#4a4a4a);border-radius:4px;font:12px/1.35 "Segoe UI",Arial,sans-serif;user-select:text}
.ack-tb-textarea:focus{outline:none;border-color:#5b83b3}
`;
    document.head.appendChild(style);
}

function hideWidgetKeepSerialized(widget) {
    if (!widget) return;
    widget.computeSize = () => [0, -4];
    widget.draw = () => {};
    widget.hidden = true;
    if (widget.inputEl) {
        widget.inputEl.style.display = "none";
    }
}

function buildSlider(items, colsClass, onPick) {
    const track = document.createElement("div");
    track.className = `ack-tb-track ${colsClass}`;
    const thumb = document.createElement("div");
    thumb.className = "ack-tb-thumb";
    track.append(thumb);

    const optEls = items.map((m, idx) => {
        const el = document.createElement("div");
        el.className = "ack-tb-opt";
        el.textContent = IS_KO ? m.ko : m.en;
        el.onclick = () => onPick(idx);
        track.append(el);
        return el;
    });

    let dragging = false;
    const indexFromClientX = (clientX) => {
        const rect = track.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(0.999, (clientX - rect.left) / Math.max(1, rect.width)));
        return Math.floor(ratio * items.length);
    };
    track.addEventListener("pointerdown", (e) => {
        dragging = true;
        track.setPointerCapture?.(e.pointerId);
        onPick(indexFromClientX(e.clientX));
    });
    track.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        onPick(indexFromClientX(e.clientX));
    });
    const endDrag = () => { dragging = false; };
    track.addEventListener("pointerup", endDrag);
    track.addEventListener("pointercancel", endDrag);

    return {
        track,
        setActive(idx, locked = false) {
            const clamped = Math.max(0, Math.min(items.length - 1, idx));
            thumb.style.transform = `translateX(${clamped * 100}%)`;
            optEls.forEach((el, i) => el.classList.toggle("active", i === clamped));
            track.classList.toggle("locked", locked);
        },
    };
}

app.registerExtension({
    name: "ACKMANIA.TextBox.V21",
    async beforeRegisterNodeDef(NodeType, nodeData) {
        if (nodeData.name !== "ACKMANTextBox") return;
        injectStyles();

        const origCreated = NodeType.prototype.onNodeCreated;
        NodeType.prototype.onNodeCreated = function () {
            origCreated?.apply(this, arguments);
            const node = this;

            if (Array.isArray(node.inputs)) {
                for (const inp of node.inputs) {
                    if (INPUT_LABELS[inp.name]) {
                        inp.label = INPUT_LABELS[inp.name];
                    }
                }
            }

            const shotWidget = node.widgets?.find((w) => w.name === "shot_mode");
            const focusWidget = node.widgets?.find((w) => w.name === "focus_mode");
            const textWidget = node.widgets?.find((w) => w.name === "text");
            hideWidgetKeepSerialized(shotWidget);
            hideWidgetKeepSerialized(focusWidget);
            hideWidgetKeepSerialized(textWidget);

            const wrap = document.createElement("div");
            wrap.className = "ack-tb-wrap";

            const textarea = document.createElement("textarea");
            textarea.className = "ack-tb-textarea";
            textarea.placeholder = IS_KO ? "인물 정의 프롬프트를 입력하세요..." : "Enter subject prompt...";
            textarea.addEventListener("input", () => {
                if (textWidget) {
                    textWidget.value = textarea.value;
                    textWidget.callback?.(textarea.value);
                }
            });

            const syncUI = () => {
                const shotKey = shotWidget?.value || "normal";
                const shotIdx = Math.max(0, SHOT_MODES.findIndex((m) => m.key === shotKey));
                shotSlider.setActive(shotIdx, false);

                let effectiveFocus = focusWidget?.value || "subject";
                let locked = false;
                if (shotKey === "closeup" || shotKey === "fullbody") {
                    effectiveFocus = "subject";
                    locked = true;
                } else if (shotKey === "widescene") {
                    effectiveFocus = "atmosphere";
                    locked = true;
                }
                if (focusWidget && focusWidget.value !== effectiveFocus) {
                    focusWidget.value = effectiveFocus;
                }
                const focusIdx = Math.max(0, FOCUS_MODES.findIndex((m) => m.key === effectiveFocus));
                focusSlider.setActive(focusIdx, locked);

                if (textWidget && textarea.value !== (textWidget.value ?? "")) {
                    textarea.value = textWidget.value ?? "";
                }
            };

            const shotSlider = buildSlider(SHOT_MODES, "cols-4", (idx) => {
                const chosen = SHOT_MODES[idx] || SHOT_MODES[0];
                if (shotWidget && shotWidget.value !== chosen.key) {
                    shotWidget.value = chosen.key;
                    shotWidget.callback?.(chosen.key);
                }
                syncUI();
                node.setDirtyCanvas(true, true);
            });

            const focusSlider = buildSlider(FOCUS_MODES, "cols-2", (idx) => {
                if ((shotWidget?.value || "normal") !== "normal") return;
                const chosen = FOCUS_MODES[idx] || FOCUS_MODES[0];
                if (focusWidget && focusWidget.value !== chosen.key) {
                    focusWidget.value = chosen.key;
                    focusWidget.callback?.(chosen.key);
                }
                syncUI();
                node.setDirtyCanvas(true, true);
            });

            wrap.append(shotSlider.track, focusSlider.track, textarea);

            node.addDOMWidget("ack_tb_ui", "div", wrap, {
                serialize: false,
                hideOnZoom: true,
                getMinHeight: () => 180,
            });

            const origConfigure = node.onConfigure;
            node.onConfigure = function () {
                const res = origConfigure?.apply(this, arguments);
                syncUI();
                return res;
            };

            syncUI();
            node.setSize([380, 310]);
        };
    },
});

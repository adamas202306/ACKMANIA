import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

function getUILang() {
    try {
        const lang = (navigator.language || (navigator.languages && navigator.languages[0]) || "").toLowerCase();
        return lang.startsWith("ko") ? "ko" : "en";
    } catch {
        return "en";
    }
}

function matchesNodeId(rawId, nodeId) {
    if (rawId == null || nodeId == null) return false;
    const target = String(nodeId);
    const actual = String(rawId);
    return actual === target || actual.endsWith(`:${target}`);
}

const I18N = {
    ko: {
        selectLabel: "입력 선택",
        placeholder: "실행 시 선택된 입력값이 여기에 표시됩니다.",
        noConn: "연결된 입력 없음",
        activePrefix: "입력",
        inputLabels: { input_1: "입력 1", input_2: "입력 2", input_3: "입력 3" },
        outputLabel: "출력",
    },
    en: {
        selectLabel: "Input",
        placeholder: "Selected input value will appear here on execution.",
        noConn: "No input connected",
        activePrefix: "Input",
        inputLabels: { input_1: "input_1", input_2: "input_2", input_3: "input_3" },
        outputLabel: "output",
    },
};

app.registerExtension({
    name: "ACKMAN.MonitoringNode",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== "ACKMANMonitoringNode") return;

        const origCreated = nodeType.prototype.onNodeCreated;
        const origConnChange = nodeType.prototype.onConnectionsChange;
        const origConfigure = nodeType.prototype.onConfigure;
        const origExecuted = nodeType.prototype.onExecuted;
        const origResize = nodeType.prototype.onResize;
        const origRemoved = nodeType.prototype.onRemoved;

        nodeType.prototype.onNodeCreated = function () {
            origCreated?.apply(this, arguments);
            const node = this;
            const lang = getUILang();
            const t = I18N[lang];

            if (Array.isArray(node.inputs)) {
                for (const inp of node.inputs) {
                    if (inp && t.inputLabels[inp.name]) {
                        inp.label = t.inputLabels[inp.name];
                    }
                }
            }
            if (Array.isArray(node.outputs) && node.outputs[0]) {
                node.outputs[0].label = t.outputLabel;
            }

            const selWidget = node.widgets?.find(w => w.name === "selected_input");
            if (selWidget) {
                selWidget.computeSize = () => [0, -4];
                selWidget.draw = () => {};
                selWidget.serializeValue = () => Number(selWidget.value || 1);
                if (selWidget.inputEl) selWidget.inputEl.style.display = "none";
            }

            const container = document.createElement("div");
            container.style.cssText = [
                "display:flex",
                "flex-direction:column",
                "gap:8px",
                "width:100%",
                "height:100%",
                "box-sizing:border-box",
                "padding:4px 2px 2px 2px",
                "font-family:sans-serif",
            ].join(";");

            const header = document.createElement("div");
            header.style.cssText = [
                "display:flex",
                "align-items:center",
                "justify-content:space-between",
                "gap:8px",
                "flex:0 0 auto",
            ].join(";");

            const label = document.createElement("span");
            label.textContent = t.selectLabel;
            label.style.cssText = "font-size:11px;color:#bbb;font-weight:600;white-space:nowrap;";
            header.appendChild(label);

            const toggleGroup = document.createElement("div");
            toggleGroup.style.cssText = [
                "display:inline-flex",
                "background:#1e1e1e",
                "border:1px solid #444",
                "border-radius:6px",
                "overflow:hidden",
            ].join(";");

            const buttons = [];
            for (let i = 1; i <= 3; i++) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.textContent = String(i);
                btn.dataset.slot = String(i);
                btn.style.cssText = [
                    "min-width:34px",
                    "height:24px",
                    "border:none",
                    "border-right:1px solid #333",
                    "background:transparent",
                    "color:#ccc",
                    "font-size:12px",
                    "font-weight:700",
                    "cursor:pointer",
                    "transition:background 0.12s,color 0.12s",
                ].join(";");
                if (i === 3) btn.style.borderRight = "none";
                btn.onclick = () => {
                    if (btn.disabled) return;
                    if (selWidget) {
                        selWidget.value = i;
                        selWidget.callback?.(i);
                    }
                    syncToggleUI();
                    node.graph?.change?.();
                    node.setDirtyCanvas(true, true);
                };
                buttons.push(btn);
                toggleGroup.appendChild(btn);
            }
            header.appendChild(toggleGroup);
            container.appendChild(header);

            const preview = document.createElement("textarea");
            preview.readOnly = true;
            preview.spellcheck = false;
            preview.placeholder = t.placeholder;
            preview.style.cssText = [
                "flex:1 1 auto",
                "width:100%",
                "min-height:90px",
                "resize:none",
                "box-sizing:border-box",
                "background:#181818",
                "color:#e8e8e8",
                "border:1px solid #3c3c3c",
                "border-radius:6px",
                "padding:8px",
                "font-family:Consolas,Monaco,monospace",
                "font-size:12px",
                "line-height:1.45",
                "white-space:pre-wrap",
                "word-break:break-word",
                "overflow-y:auto",
                "overflow-x:hidden",
                "outline:none",
            ].join(";");
            container.appendChild(preview);

            function applyOutputMessage(output) {
                if (!output || !Array.isArray(output.text)) return;
                preview.value = output.text[0] ?? "";
                preview.scrollTop = 0;
            }

            const onApiExecuted = (ev) => {
                const detail = ev?.detail;
                if (!detail) return;
                if (matchesNodeId(detail.node, node.id) || matchesNodeId(detail.display_node, node.id)) {
                    applyOutputMessage(detail.output);
                }
            };
            api.addEventListener("executed", onApiExecuted);
            node._ackOnApiExecuted = onApiExecuted;
            node._ackApplyOutput = applyOutputMessage;

            function getConnectedSlots() {
                const slots = [];
                for (let slotNum = 1; slotNum <= 3; slotNum++) {
                    const inp = node.inputs?.find(i => i && i.name === `input_${slotNum}`);
                    if (inp && inp.link != null) slots.push(slotNum);
                }
                return slots;
            }

            function syncToggleUI() {
                const connected = getConnectedSlots();
                let current = Number(selWidget?.value || 1);
                if (connected.length > 0 && !connected.includes(current)) {
                    current = connected[0];
                    if (selWidget) {
                        selWidget.value = current;
                        selWidget.callback?.(current);
                    }
                }

                buttons.forEach((btn, idx) => {
                    const slotNum = idx + 1;
                    const isConn = connected.includes(slotNum);
                    const isSelected = slotNum === current && (isConn || connected.length === 0);
                    btn.disabled = !isConn;
                    if (!isConn) {
                        btn.style.background = "#181818";
                        btn.style.color = "#555";
                        btn.style.cursor = "not-allowed";
                        btn.title = t.noConn;
                    } else if (isSelected) {
                        btn.style.background = "#2b6cb0";
                        btn.style.color = "#ffffff";
                        btn.style.cursor = "pointer";
                        btn.title = `${t.activePrefix} ${slotNum}`;
                    } else {
                        btn.style.background = "#242424";
                        btn.style.color = "#d0d0d0";
                        btn.style.cursor = "pointer";
                        btn.title = `${t.activePrefix} ${slotNum}`;
                    }
                });
            }

            function syncContainerHeight() {
                const h = Math.max(150, (node.size?.[1] || 240) - 96);
                container.style.height = `${h}px`;
            }

            const domWidget = node.addDOMWidget("monitoring_ui", "custom", container, {
                serialize: false,
                hideOnZoom: false,
            });
            domWidget.computeSize = (width) => [Math.max(260, width || 300), 180];

            node._ackSyncMonitoring = syncToggleUI;
            node._ackPreviewEl = preview;
            node._ackSyncHeight = syncContainerHeight;

            if (!node.size || node.size[0] < 320 || node.size[1] < 240) {
                node.setSize([340, 260]);
            }
            syncToggleUI();
            syncContainerHeight();
        };

        nodeType.prototype.onConnectionsChange = function () {
            origConnChange?.apply(this, arguments);
            this._ackSyncMonitoring?.();
            requestAnimationFrame(() => this._ackSyncMonitoring?.());
        };

        nodeType.prototype.onConfigure = function () {
            origConfigure?.apply(this, arguments);
            setTimeout(() => {
                this._ackSyncMonitoring?.();
                this._ackSyncHeight?.();
            }, 0);
        };

        nodeType.prototype.onResize = function () {
            origResize?.apply(this, arguments);
            this._ackSyncHeight?.();
        };

        nodeType.prototype.onExecuted = function (message) {
            origExecuted?.apply(this, arguments);
            this._ackApplyOutput?.(message);
        };

        nodeType.prototype.onRemoved = function () {
            if (this._ackOnApiExecuted) {
                api.removeEventListener("executed", this._ackOnApiExecuted);
                this._ackOnApiExecuted = null;
            }
            origRemoved?.apply(this, arguments);
        };
    },
});

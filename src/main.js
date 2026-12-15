"use strict";

const { Plugin, PluginSettingTab, Setting } = require("obsidian");
const path = require("node:path");
const { createAdapter, providerIssue } = require("./claudian");
const { createTransport } = require("./transport");
const { listenForTitles } = require("./titles");

const chinese = () => document.documentElement.lang.toLowerCase().startsWith("zh");
const statuses = {
    idle: ["未连接", "Disconnected", "muted"],
    connected: ["已连接", "Connected", "success"],
    partial: ["部分可用", "Partially available", "warning"],
    unsupported: ["接口不兼容", "Incompatible interface", "warning"],
    unavailable: ["暂时不可用", "Temporarily unavailable", "error"]
};

const features = {
    host: ["Obsidian 接入", "Obsidian connection"],
    platform: ["本机联动", "Local integration"],
    disabled: ["Claudian 连接", "Claudian connection"],
    provider: ["Claudian 连接", "Claudian connection"],
    activity: ["部分会话的已读回执和等待状态", "Read receipts and waits for affected chats"],
    waits: ["等待授权和回答", "Pending approvals and questions"],
    titles: ["会话标题", "Chat titles"],
    tabs: ["自定义标签名", "Custom tab names"],
    pipe: ["悬停标题", "Hover titles"],
    storage: ["本机回执和等待状态", "Local receipts and waits"]
};
const guidance = {
    disabled: ["请在当前仓库中安装并启用 Claudian。", "Install and enable Claudian in this vault."],
    platform: ["需要 Windows 桌面版 Obsidian 和本机应用数据目录。",
        "Use Obsidian on Windows with a local application data folder."],
    storage: ["无法读取或写入本机状态。请检查可用空间和文件权限，Bridge 会自动重试。",
        "Can't read or write local state. Check free space and file permissions. Bridge will retry."],
    pipe: ["本机标题通道暂时不可用。Bridge 会自动重试，稍后请再次悬停。",
        "The local title channel is unavailable. Bridge will retry. Hover again later."],
    missing: ["接口缺失或返回格式已变化。请检查 Claudian 和 Bridge 的更新。",
        "An interface is missing or changed. Check for Claudian and Bridge updates."],
    temporary: ["接口调用失败。Bridge 会自动重试。", "An interface call failed. Bridge will retry."],
    hover: ["上次查询失败。请再次悬停以重试。", "The last lookup failed. Hover again to retry."],
    host: ["无法访问 Obsidian 接口。请检查 Obsidian 和 Bridge 的更新。",
        "Can't access an Obsidian interface. Check for Obsidian and Bridge updates."]
};

class BridgeSettings extends PluginSettingTab {
    constructor(app, plugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display() {
        const { containerEl } = this;
        containerEl.empty();
        this.connection = new Setting(containerEl);
        this.badge = this.connection.controlEl.createSpan({ attr: { role: "status" } });
        this.details = containerEl.createDiv();
        this.lastDisplay = null;
        this.updateStatus();
    }

    updateStatus() {
        if (!this.connection) return;
        const { status, version, issues } = this.plugin;
        const language = chinese() ? 0 : 1;
        const key = JSON.stringify([status, version, issues, language]);
        if (key === this.lastDisplay) return;
        this.lastDisplay = key;
        const [zh, en, color] = statuses[status];
        this.connection.setName(version ? "Claudian " + version : "Claudian");
        this.badge.style.color = "var(--text-" + color + ")";
        this.badge.setText("● " + (language === 0 ? zh : en));
        this.details.empty();
        this.details.hidden = !issues.length;
        for (const { area, member, temporary } of issues) {
            const retry = area === "tabs" || area === "titles" ? guidance.hover : guidance.temporary;
            const help = guidance[area] ?? (temporary ? retry : guidance.missing);
            const row = new Setting(this.details).setName(features[area][language]).setDesc(help[language]);
            const code = row.descEl.createDiv().createEl("code", { text: member });
            code.style.overflowWrap = "anywhere";
        }
    }

    hide() {
        this.connection = this.badge = this.details = this.lastDisplay = null;
    }
}

module.exports = class StellaTideBridge extends Plugin {
    onload() {
        this.stopped = false;
        this.status = "idle";
        this.issues = [];
        this.settingsTab = new BridgeSettings(this.app, this);
        this.addSettingTab(this.settingsTab);
        if (process.platform !== "win32" || !process.env.LOCALAPPDATA) {
            this.stopped = true;
            this.status = "unavailable";
            this.issues = [{ area: "platform", member: process.platform !== "win32" ? "Windows" : "LOCALAPPDATA" }];
            return;
        }
        const schedule = () => {
            if (this.stopped || this.timer != null) return;
            this.timer = window.setTimeout(() => {
                this.timer = null;
                this.refresh();
            }, 0);
        };
        this.schedule = schedule;
        const workspace = this.app.workspace;
        this.settled = new Set();
        this.registerEvent(workspace.on("claudian:interaction-settled", event => {
            const key = this.adapter?.settledApproval(event);
            if (key) this.settled.add(key);
            schedule();
        }));
        for (const event of ["claudian:interaction-requested", "claudian:turn-ended",
            "active-leaf-change", "layout-change"]) {
            this.registerEvent(workspace.on(event, schedule));
        }
        this.registerDomEvent(document, "visibilitychange", schedule);
        this.registerDomEvent(window, "focus", schedule);
        this.registerDomEvent(window, "blur", schedule);
        this.registerInterval(window.setInterval(schedule, 300));
        workspace.onLayoutReady(schedule);
    }

    refresh() {
        if (this.stopped) return;
        const { status } = this;
        let failure = { area: "host", member: "app.plugins.getPlugin" };
        try {
            this.version = undefined;
            if (typeof this.app.plugins?.getPlugin !== "function") {
                this.detach();
                this.status = "unsupported";
                this.issues = [failure];
                return;
            }
            const plugin = this.app.plugins.getPlugin("realclaudian");
            const version = plugin?.manifest?.version;
            if (typeof version === "string" && /^\d+\.\d+\.\d+$/.test(version)) this.version = version;
            failure = { area: "provider", member: "sessionRuntimes" };
            const missing = providerIssue(plugin);
            if (missing) {
                this.detach();
                const disabled = !plugin || plugin._loaded === false;
                this.status = disabled ? "idle" : "unsupported";
                this.issues = [{ area: disabled ? "disabled" : "provider", member: missing }];
                return;
            }
            if (plugin !== this.provider || plugin.sessionRuntimes !== this.pool) {
                this.detach();
                if (!this.transport) {
                    failure = { area: "host", member: "app.vault.adapter.getBasePath" };
                    const instance = this.app.appId || this.app.vault?.adapter?.getBasePath?.();
                    if (!instance || typeof instance !== "string") {
                        this.status = "unsupported";
                        this.issues = [failure];
                        return;
                    }
                    failure = { area: "storage", member: "bridge-v1" };
                    this.transport = createTransport(path.join(process.env.LOCALAPPDATA, "StellaTide", "bridge-v1"), instance);
                }
                this.adapter = createAdapter(plugin, this.transport.acknowledge, this.schedule,
                    () => this.app.plugins.getPlugin("realclaudian") === plugin);
                this.provider = plugin;
                this.pool = plugin.sessionRuntimes;
                this.stopTitles = listenForTitles(this.transport.vaultId,
                    (keyFor, wanted) => this.adapter?.titles(keyFor, wanted),
                    available => { this.pipeFailed = !available; });
            }
            failure = { area: "provider", member: "sessionRuntimes.getAll" };
            const waits = this.adapter.sample();
            this.issues = this.adapter.issues;
            if (this.pipeFailed) this.issues.push({ area: "pipe", member: "StellaTide.Titles.v1" });
            failure = { area: "storage", member: "bridge-v1" };
            this.transport.publish(waits, Date.now(), this.settled);
            this.status = this.issues.some(issue => issue.area === "provider") ? "unsupported" :
                this.issues.length ? "partial" : "connected";
        } catch {
            // A failed write leaves the unsaved receipts in memory for the next publish.
            if (failure.area !== "storage") this.detach();
            if (!this.adapter) this.issues = [];
            this.issues.push({ ...failure, temporary: true });
            if (status !== "unavailable") console.warn("StellaTide Bridge: data temporarily unavailable.");
            this.status = "unavailable";
        } finally {
            this.settled.clear();
            this.settingsTab.updateStatus();
        }
    }

    detach() {
        this.stopTitles?.();
        this.stopTitles = null;
        this.pipeFailed = false;
        if (!this.adapter) return;
        this.adapter.dispose();
        this.adapter = null;
        this.provider = this.pool = null;
        try { this.transport?.clear(); } catch { /* The heartbeat also expires after a crash. */ }
    }

    onunload() {
        this.stopped = true;
        if (this.timer != null) window.clearTimeout(this.timer);
        this.timer = null;
        this.settingsTab?.hide();
        this.detach();
    }
};

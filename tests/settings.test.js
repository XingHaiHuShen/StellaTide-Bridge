"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { registerHooks } = require("node:module");
const { randomBytes } = require("node:crypto");
const net = require("node:net");
const { EventEmitter } = require("node:events");

class Setting {
    constructor(container) {
        container.rows.push(this);
        this.controlEl = { createSpan: () => ({ setText(text) { this.text = text; } }) };
        this.descEl = { createDiv: () => ({ createEl: (_, { text, cls }) => {
            this.member = text;
            this.memberClass = cls;
        } }) };
    }
    setName(name) { this.name = name; return this; }
    setDesc(desc) { this.description = desc; return this; }
    addToggle() { throw Error("Unexpected read sync switch"); }
}

// Use the real plugin lifecycle without loading Obsidian or writing a vault.
const hook = registerHooks({
    resolve(name, context, next) {
        if (name !== "obsidian") return next(name, context);
        return { shortCircuit: true, url: "test:obsidian", format: "commonjs" };
    },
    load(url, context, next) {
        if (url !== "test:obsidian") return next(url, context);
        return { shortCircuit: true, format: "commonjs",
            source: `module.exports = { Plugin: class {}, PluginSettingTab: class {}, Setting: ${Setting} };` };
    }
});
const Bridge = require("../src/main");
hook.deregister();

function container() {
    return { rows: [], empty() { this.rows.length = 0; }, createDiv: container };
}

function localTransport() {
    return { vaultId: randomBytes(8).toString("hex"), publish() {}, clear() {} };
}

async function load() {
    const plugin = new Bridge();
    plugin.app = { workspace: { on() {}, onLayoutReady() {} } };
    plugin.addSettingTab = tab => { plugin.tab = tab; };
    plugin.registerDomEvent = plugin.registerInterval = plugin.registerEvent = () => {};
    plugin.loadData = plugin.saveData = () => { throw Error("Unexpected access to old settings"); };
    await plugin.onload();
    plugin.tab.containerEl = container();
    return plugin;
}

test("loading Bridge leaves the previous read preference alone and offers no write switch",
    { skip: process.platform !== "win32" }, async () => {
        global.window = { setInterval() {} };
        global.document = { documentElement: { lang: "en" } };
        const plugin = await load();
        assert.equal(plugin.tab.plugin, plugin);
        assert.equal(plugin.syncCodexReadState, undefined);
        assert.equal(plugin.setReadSync, undefined);
        plugin.tab.display();
        assert.equal(plugin.tab.badge.text, "● Disconnected");
        plugin.onunload();
    });

test("the live connection row tracks the installed provider and recovers without reopening settings",
    { skip: process.platform !== "win32" }, async t => {
        global.window = { setInterval() {} };
        global.document = { documentElement: { lang: "zh-CN" } };
        const plugin = await load();
        let provider;
        plugin.app.plugins = { getPlugin: name => name === "realclaudian" && provider };
        plugin.transport = localTransport();
        t.after(() => plugin.onunload());
        plugin.tab.display();
        const { connection, badge } = plugin.tab;
        assert.equal(connection.name, "Claudian");
        assert.equal(badge.text, "● 未连接");
        assert.equal(badge.className, "u-muted");
        provider = {
            manifest: { id: "realclaudian", version: "2.3.59" },
            chatHost: { getConversationMetadata() {} },
            sessionRuntimes: { get() {} }
        };
        plugin.refresh();
        assert.equal(connection.name, "Claudian 2.3.59");
        assert.equal(badge.text, "● 接口不兼容");
        assert.equal(plugin.tab.details.rows[0].member, "sessionRuntimes.getAll");
        assert.equal(plugin.tab.details.rows[0].memberClass, "u-break-word");
        assert.equal(badge.className, "mod-warning");
        delete provider.chatHost.getConversationMetadata;
        provider.sessionRuntimes.getAll = () => [];
        plugin.refresh();
        assert.equal(badge.text, "● 接口不兼容");
        assert.equal(plugin.tab.details.rows[0].member, "chatHost.getConversationMetadata");
        provider.chatHost.getConversationMetadata = () => {};
        plugin.refresh();
        assert.equal(badge.text, "● 已连接");
        assert.equal(plugin.tab.details.rows.length, 0);
        assert.equal(badge.className, "mod-success");
        provider.manifest.version = "3.0.1";
        plugin.refresh();
        assert.equal(connection.name, "Claudian 3.0.1");
        assert.equal(badge.text, "● 已连接");
        const adapter = plugin.adapter;
        provider = { ...provider };
        plugin.refresh();
        assert.notEqual(plugin.adapter, adapter);
        const warn = t.mock.method(console, "warn", () => {});
        provider.sessionRuntimes.getAll = () => { throw Error("private failure details"); };
        plugin.refresh();
        plugin.refresh();
        assert.equal(plugin.adapter, null);
        assert.equal(badge.text, "● 暂时不可用");
        assert.equal(badge.className, "form-field-error");
        assert.equal(plugin.tab.details.rows[0].member, "sessionRuntimes.getAll");
        assert.doesNotMatch(JSON.stringify(plugin.tab.details), /private/);
        assert.equal(warn.mock.callCount(), 1);
        assert.doesNotMatch(warn.mock.calls[0].arguments.join(" "), /private/);
        provider.sessionRuntimes.getAll = () => [];
        plugin.refresh();
        assert.equal(badge.text, "● 已连接");
        provider._loaded = false;
        plugin.refresh();
        assert.equal(plugin.adapter, null);
        assert.equal(badge.text, "● 未连接");
        assert.match(plugin.tab.details.rows[0].description, /启用 Claudian/);
        plugin.tab.hide();
        provider._loaded = true;
        plugin.refresh();
        assert.equal(badge.text, "● 未连接");
        global.document.documentElement.lang = "en";
        plugin.tab.display();
        assert.equal(plugin.tab.badge.text, "● Connected");
        plugin.onunload();
    });

test("a local failure lists only the affected features, in the selected language, until recovery",
    { skip: process.platform !== "win32" }, async t => {
        global.window = { setInterval() {} };
        global.document = { documentElement: { lang: "en" } };
        const plugin = await load();
        t.after(() => plugin.onunload());
        const provider = {
            manifest: { id: "realclaudian", version: "private path" },
            chatHost: { getConversationMetadata() {} },
            sessionRuntimes: { getAll: () => [], get() {} }
        };
        plugin.transport = localTransport();
        plugin.tab.display();
        plugin.refresh();
        assert.equal(plugin.tab.details.rows[0].member, "app.plugins.getPlugin");
        plugin.app.plugins = { getPlugin: () => provider };
        plugin.refresh();
        assert.equal(plugin.tab.badge.text, "● Connected");
        assert.equal(plugin.tab.connection.name, "Claudian");
        const adapter = plugin.adapter;
        const hover = () => adapter.titles(() => "key", new Set(["key"]));
        hover();
        plugin.refresh();
        const { rows } = plugin.tab.details;
        assert.equal(plugin.tab.badge.text, "● Partially available");
        const row = rows[0];
        assert.match(row.name, /title/i);
        assert.match(row.description, /update/i);
        assert.equal(row.member, "chatHost.getConversationList");
        plugin.refresh();
        assert.equal(rows[0], row); // No DOM updates at polling frequency.
        global.document.documentElement.lang = "zh-CN";
        plugin.tab.display();
        assert.equal(plugin.tab.badge.text, "● 部分可用");
        assert.match(plugin.tab.details.rows[0].name, /标题/);
        provider.chatHost.getConversationList = () => [];
        hover();
        plugin.refresh();
        assert.equal(plugin.tab.badge.text, "● 已连接");
        assert.equal(plugin.tab.details.rows.length, 0);
        const warn = t.mock.method(console, "warn", () => {});
        plugin.transport.publish = () => { throw Error("private file and vault"); };
        plugin.refresh();
        assert.equal(plugin.adapter, adapter);
        assert.equal(plugin.tab.details.rows[0].member, "bridge-v1");
        assert.match(plugin.tab.details.rows[0].description, /写入/);
        assert.doesNotMatch(JSON.stringify(plugin.tab.details), /private|vault/);
        assert.doesNotMatch(warn.mock.calls.flatMap(call => call.arguments).join(" "), /private/);
        plugin.transport.publish = () => {};
        plugin.refresh();
        assert.equal(plugin.adapter, adapter);
        assert.equal(plugin.tab.badge.text, "● 已连接");
    });

test("a busy title channel does not interrupt activity or leak a vault key across reconnects",
    { skip: process.platform !== "win32" }, async t => {
        global.window = { setInterval() {} };
        global.document = { documentElement: { lang: "zh-CN" } };
        const servers = [];
        t.mock.method(net, "createServer", () => {
            const server = new EventEmitter();
            server.listen = server.close = () => {};
            servers.push(server);
            return server;
        });
        const plugin = await load();
        t.after(() => plugin.onunload());
        let provider = {
            manifest: { id: "realclaudian", version: "2.3.59" },
            chatHost: { getConversationMetadata() {} },
            sessionRuntimes: { getAll: () => [], get() {} }
        };
        plugin.app.plugins = { getPlugin: () => provider };
        plugin.transport = localTransport();
        const writes = t.mock.method(plugin.transport, "publish");
        plugin.tab.display();
        plugin.refresh();
        const adapter = plugin.adapter;
        servers[0].emit("error", Error("private " + plugin.transport.vaultId));
        plugin.refresh();
        assert.equal(plugin.adapter, adapter);
        assert.equal(writes.mock.callCount(), 2);
        assert.equal(plugin.tab.badge.text, "● 部分可用");
        assert.match(plugin.tab.details.rows[0].name, /标题/);
        assert.equal(plugin.tab.details.rows[0].member, "StellaTide.Titles.v1");
        assert.doesNotMatch(JSON.stringify(plugin.tab.details), /private|[a-f0-9]{16}/);
        t.mock.method(console, "warn", () => {});
        writes.mock.mockImplementationOnce(() => { throw Error("storage unavailable"); });
        plugin.refresh();
        assert.deepEqual(plugin.tab.details.rows.map(row => row.member), ["StellaTide.Titles.v1", "bridge-v1"]);
        plugin.refresh();
        assert.equal(plugin.tab.badge.text, "● 部分可用");
        assert.equal(plugin.tab.details.rows.length, 1);
        provider = { ...provider };
        plugin.refresh();
        servers[1].emit("listening");
        servers[0].emit("error", Error("stale"));
        plugin.refresh();
        assert.equal(plugin.tab.badge.text, "● 已连接");
        assert.equal(plugin.tab.details.rows.length, 0);
    });

"use strict";

const nativeId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId = value => typeof value === "string" && nativeId.test(value) &&
    value !== "00000000-0000-0000-0000-000000000000";

// Check capabilities, never a release number. An empty pool is valid before
// the first Codex chat opens. Never instantiate a model just to probe it.
function providerIssue(plugin) {
    if (plugin?.manifest?.id !== "realclaudian" || plugin._loaded === false) return "realclaudian";
    const pool = plugin.sessionRuntimes;
    if (typeof pool?.getAll !== "function") return "sessionRuntimes.getAll";
    if (typeof pool.get !== "function") return "sessionRuntimes.get";
    if (typeof plugin.chatHost?.getConversationMetadata !== "function") return "chatHost.getConversationMetadata";
}

// Only names supplied by this adapter can reach Settings. Never display a
// provider's error message, keys from a runtime, or the value of a field.
class InterfaceError extends Error {
    constructor(member, temporary = false) {
        super();
        this.member = member;
        this.temporary = temporary;
    }
}

function check(condition, member) {
    if (!condition) throw new InterfaceError(member);
}

// Observations must finish in the same synchronous view of the session.
function readSync(member, read) {
    let value;
    try { value = read(); }
    catch { throw new InterfaceError(member, true); }
    if (value instanceof Promise) {
        value.catch(() => {});
        throw new InterfaceError(member);
    }
    return value;
}

function problem(area, error, fallback) {
    return error instanceof InterfaceError ? { area, member: error.member, temporary: error.temporary } :
        { area, member: fallback, temporary: true };
}

function runtimesOf(pool) {
    const all = readSync("sessionRuntimes.getAll", () => pool.getAll());
    check(typeof all === "object" && typeof all?.[Symbol.iterator] === "function", "sessionRuntimes.getAll");
    return all;
}

function runtimeFor(pool, id) {
    return readSync("sessionRuntimes.get", () => pool.get(id));
}

function checkView(rt, model) {
    const state = model.state;
    const pending = model.inlinePrompts?.pending;
    check(Number.isSafeInteger(rt.identityRevision), "identityRevision");
    check(Number.isSafeInteger(rt.turns?.streamGeneration), "turns.streamGeneration");
    check(typeof rt.turns.isActive === "boolean", "turns.isActive");
    check(typeof rt.turns.subscribe === "function", "turns.subscribe");
    check(typeof rt.attention?.subscribe === "function", "attention.subscribe");
    check(rt.attention.attention !== undefined, "attention.attention");
    check(typeof rt.subscribeHydrated === "function", "subscribeHydrated");
    check(typeof rt.isDisposed === "boolean", "isDisposed");
    check(typeof rt.isMainWorking === "boolean", "isMainWorking");
    check(typeof rt.isConversationBusy === "boolean", "isConversationBusy");
    // Both getters allocate copies. Only read their values when identifying
    // a run or matching the final bubble, never just to check a hidden tab.
    check(rt.executionCoordinator && "snapshot" in rt.executionCoordinator, "executionCoordinator.snapshot");
    check(typeof model.hydrationState === "string", "hydrationState");
    check(model.historyRefresh !== undefined, "historyRefresh");
    check("presentation" in model, "presentation");
    check(!model.presentation || typeof model.presentation.isVisible === "function", "presentation.isVisible");
    check(typeof pending?.get === "function" && typeof pending[Symbol.iterator] === "function" &&
        Number.isSafeInteger(pending.size), "inlinePrompts.pending");
    check(state?.response?.messageId !== undefined, "state.response.messageId");
    check("messages" in state, "state.messages");
    check(typeof model.hasQueuedInput === "boolean", "hasQueuedInput");
    check(typeof state.hasPendingConversationSave === "boolean", "state.hasPendingConversationSave");
    check(typeof model.conversationController?.hasPendingPersistence === "boolean",
        "conversationController.hasPendingPersistence");
}

function messagesFor(model) {
    const messages = readSync("state.messages", () => model.state.messages);
    check(Array.isArray(messages), "state.messages");
    return messages;
}

function mainThreadId(id, metadata) {
    check(metadata == null || typeof metadata.providerId === "string", "chatHost.getConversationMetadata");
    const state = metadata?.providerState;
    if (metadata?.providerId !== "codex" || metadata.origin || state?.forkSource || state?.pendingForkTarget ||
        (metadata.id != null && metadata.id !== id)) return;
    // Claudian can restore a chat from sessionId alone. Require the local ID to match in that case.
    if (state?.threadId == null && metadata.id !== id) return;
    const threadId = state?.threadId ?? metadata.sessionId;
    if (isId(threadId) && (metadata.sessionId == null || metadata.sessionId === threadId)) return threadId;
}

function checkRun(active) {
    const { run, native } = active;
    check(typeof run?.isTerminal === "boolean", "activeRun.run");
    check(typeof run.isCancellationRequested === "boolean", "activeRun.run.isCancellationRequested");
    check(run.sessionInstanceId != null, "activeRun.run.sessionInstanceId");
    check(run.turnId != null, "activeRun.run.turnId");
    check(typeof native?.phase === "string", "activeRun.native");
    if (native.phase === "bound" || native.phase === "completed") {
        check(isId(native.threadId), "activeRun.native.threadId");
        check(isId(native.turnId), "activeRun.native.turnId");
    }
    if (native.phase === "completed") {
        check(typeof native.completion?.status === "string", "activeRun.native.completion.status");
    }
}

function metadataFor(plugin, id) {
    return readSync("chatHost.getConversationMetadata", () => plugin.chatHost.getConversationMetadata(id));
}

function identify(plugin, rt, metadata = metadataFor(plugin, rt.conversationId)) {
    const conversationId = rt.conversationId;
    const threadId = mainThreadId(conversationId, metadata);
    if (!threadId) return;
    const coordinator = rt.executionCoordinator;
    const snapshot = readSync("executionCoordinator.snapshot", () => coordinator.snapshot);
    // A restored tab can be fully hydrated without a live execution session.
    if (snapshot === null) return { threadId };
    check(typeof snapshot?.providerId === "string", "executionCoordinator.snapshot");
    check(typeof snapshot.status === "string", "executionCoordinator.snapshot.status");
    const source = snapshot.providerState;
    if (source?.forkSource || source?.pendingForkTarget || (source?.threadId && source.threadId !== threadId) ||
        snapshot.providerId !== "codex" || snapshot.providerSessionId !== threadId ||
        snapshot.status === "invalidated" || snapshot.status === "disposed") return;

    const bindings = plugin.chatHost.executionPersistence?.executionBindings;
    check(typeof bindings?.get === "function", "executionBindings.get");
    const binding = readSync("executionBindings.get", () => bindings.get(conversationId));
    if (!binding || binding.providerId !== "codex" || binding.closed === true) return;
    check(binding.closed === false, "executionBinding.closed");
    const { bindingId, providerGeneration } = binding;
    check(bindingId != null, "executionBinding.bindingId");
    check(providerGeneration != null, "executionBinding.providerGeneration");
    const providers = plugin.executionLifecycleRegistry?.states;
    check(typeof providers?.get === "function", "executionLifecycleRegistry.states.get");
    const provider = readSync("executionLifecycleRegistry.states.get", () => providers.get("codex"));
    if (!provider) return;
    const leases = provider.leases;
    check(typeof leases?.[Symbol.iterator] === "function", "codex.leases");
    check(typeof coordinator.isEventContextCurrent === "function", "executionCoordinator.isEventContextCurrent");
    let session;
    for (const lease of leases) {
        if (lease?.owner !== "chat" || !lease.session) continue;
        const candidate = lease.session;
        // Other views can have a lease for this same thread. Only inspect the
        // session the coordinator recognizes for this exact binding.
        const bound = readSync("executionCoordinator.isEventContextCurrent", () =>
            coordinator.isEventContextCurrent({ conversationId, bindingId, providerGeneration, session: candidate }));
        check(typeof bound === "boolean", "executionCoordinator.isEventContextCurrent");
        if (!bound || candidate.providerId !== "codex" || candidate.threadId !== threadId) continue;
        check(typeof lease.isCurrent === "function", "lease.isCurrent");
        const current = readSync("lease.isCurrent", () => lease.isCurrent());
        check(typeof current === "boolean", "lease.isCurrent");
        if (!current) continue;
        check(typeof candidate.disposal?.started === "boolean", "disposal.started");
        if (candidate.disposal.started) continue;
        check(typeof candidate.config?.lifecycle === "string", "config.lifecycle");
        if (candidate.config.lifecycle !== "persistent") continue;
        // A closing connection may lose its scope. Never infer a root thread
        // from missing data, or a current binding from a truthy promise.
        const scope = candidate.connection?.scope;
        check(scope !== undefined, "connection.scope");
        if (scope === null) return;
        check(typeof scope.threads?.get === "function", "scope.threads.get");
        const thread = readSync("scope.threads.get", () => scope.threads.get(threadId));
        if (!thread || session) return;
        check(thread.parentId !== undefined, "thread.parentId");
        if (thread.parentId !== null) return;
        check(typeof thread.abandoned === "boolean", "thread.abandoned");
        if (thread.abandoned) return;
        const active = readSync("activeRun", () => candidate.activeRun);
        check(active !== undefined, "activeRun");
        if (active !== null) check(candidate.sessionInstanceId != null, "sessionInstanceId");
        session = candidate;
    }
    if (session) return { threadId, session, bindingId };
}

function cleanTitle(raw) {
    return typeof raw === "string" ? raw.replace(/[\p{Cc}\u2028\u2029]+/gu, " ").trim() : "";
}

// A custom tab label is separate from the saved conversation title. Collect
// identities once per hover, and only read labels for a verified target runtime.
function openTabs(host, report) {
    const tabs = new Map();
    let member = "chatHost.getAllViews";
    try {
        const views = readSync(member, () => host.getAllViews?.());
        check(Array.isArray(views), member);
        for (const view of views.slice(0, 32)) {
            member = "getTabManager";
            check(typeof view?.getTabManager === "function", member);
            const manager = readSync(member, () => view.getTabManager());
            if (!manager) continue;
            member = "getTabIdentities";
            const identities = readSync(member, () => manager.getTabIdentities?.());
            check(Array.isArray(identities), member);
            member = "isTabLive";
            check(typeof manager.isTabLive === "function", member);
            for (const tab of identities.slice(0, 256)) {
                if (tab?.providerId !== "codex" || tab.lifecycleState !== "open" || !tab.conversationId || !tab.id) continue;
                const live = readSync(member, () => manager.isTabLive(tab.id));
                check(typeof live === "boolean", member);
                if (!live) continue;
                if (!tabs.has(tab.conversationId)) tabs.set(tab.conversationId, []);
                tabs.get(tab.conversationId).push(tab);
            }
        }
    } catch (error) {
        report(problem("tabs", error, member));
        tabs.clear();
    }
    return tabs;
}

function tabLabel(tabs, rt, report) {
    let label;
    try {
        for (const tab of tabs.get(rt.conversationId) ?? []) {
            if (tab.session?.runtime !== rt) continue;
            const value = cleanTitle(tab.label);
            if (!value) continue;
            if (label && label !== value) return;
            label = value;
        }
    } catch (error) {
        report(problem("tabs", error, "tab.label"));
        return;
    }
    return label;
}

// Hover lookups must not hydrate a model, visit a tab or update the read observers.
// Claudian's synchronous metadata excludes messages. Only a requested, exact
// native thread may supply a title, including after its tab has closed.
function lookupTitles(plugin, pool, keyFor, wanted, issues) {
    const limit = 256;
    const found = new Map();
    const open = new Set();
    const report = issue => issues.set(issue.area, issue);
    let tabs;
    function lookup(id, rt) {
        if (typeof id !== "string" || !id) return;
        const revision = rt?.identityRevision;
        const coordinator = rt?.executionCoordinator;
        if (rt && (rt.providerId !== "codex" || rt.isDisposed !== false ||
            !Number.isSafeInteger(revision) || !coordinator || runtimeFor(pool, id) !== rt)) return;
        if (!rt && (open.has(id) || runtimeFor(pool, id))) return;

        const meta = metadataFor(plugin, id);
        const threadId = mainThreadId(id, meta);
        if (!threadId || !meta.providerState?.threadId) return;
        const key = keyFor(threadId);
        if (!wanted.has(key)) return;
        if (rt) {
            const identity = identify(plugin, rt, meta);
            if (identity?.threadId !== threadId) return;
            const session = identity.session;
            if (session) {
                const active = session.activeRun;
                if (active) checkRun(active);
                const activeThread = active?.native.threadId;
                if (session.connection.scope?.threads.get(threadId)?.parentId !== null ||
                    (active && (active.run.sessionInstanceId !== session.sessionInstanceId ||
                        (activeThread && activeThread !== threadId)))) return;
            }
        }
        // A hover for another vault never exercises this vault's tab API.
        if (rt && !tabs) {
            issues.delete("tabs");
            tabs = openTabs(plugin.chatHost, report);
        }
        const label = rt && tabLabel(tabs, rt, report);
        const title = label || cleanTitle(meta.title);
        if (!title) return;
        if (rt && (rt.isDisposed || rt.identityRevision !== revision || rt.conversationId !== id ||
            rt.executionCoordinator !== coordinator)) return;
        const current = runtimeFor(pool, id);
        if (rt ? current !== rt : current) return;
        found.set(key, found.has(key) && found.get(key) !== title ? null : title);
    }
    let count = 0;
    for (const rt of runtimesOf(pool)) {
        if (++count > limit) break;
        try {
            const id = rt.conversationId;
            open.add(id);
            lookup(id, rt);
        } catch (error) { report(problem("titles", error, "chatHost.getConversationMetadata")); }
    }
    // Also check loaded summaries for conflicting aliases of the same native thread.
    let list;
    try {
        list = readSync("chatHost.getConversationList", () => plugin.chatHost.getConversationList?.());
        check(Array.isArray(list), "chatHost.getConversationList");
    } catch (error) {
        report(problem("titles", error, "chatHost.getConversationList"));
        return found;
    }
    for (let i = 0; i < Math.min(limit, list.length); i++) {
        try {
            const item = list[i];
            if (item?.providerId === "codex" && !item.origin) lookup(item.id);
        } catch (error) { report(problem("titles", error, "chatHost.getConversationMetadata")); }
    }
    return found;
}

// An obscured tab cannot confirm a visit. Only a real departure unlocks initial history.
function viewVisibility(model) {
    const view = model.presentation;
    if (!view) return;
    const visible = readSync("presentation.isVisible", () => view.isVisible());
    check(typeof visible === "boolean", "presentation.isVisible");
    if (!visible) return false;
    const el = view.messagesEl;
    check(el !== undefined, "presentation.messagesEl");
    if (!el) return;
    const doc = el.ownerDocument;
    if (!doc.hasFocus() || doc.visibilityState !== "visible") return false;
    const rect = el.getBoundingClientRect();
    const hit = doc.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    if (hit != null && el.contains(hit)) return true;
}

// Only inspect tool IDs on assistant bubbles belonging to this local run. An
// asynchronous question can outlive its turn and must never move to the next.
function ownsQuestion(messages, scope, interactionId) {
    for (let index = messages.length - 1; index >= 0; index--) {
        const message = messages[index];
        if (message.role !== "assistant" || message.turnId !== scope) break;
        if (message.toolCalls?.some(tool => "async-question:" + tool.id === interactionId)) return true;
    }
    return false;
}

function waiting(model, session, turn, approvals) {
    const { threadId, turnId, scope } = turn;
    const pending = model.inlinePrompts.pending;
    let question = false;
    let approval = false;
    if (session.activeRun && !session.activeRun.run.isTerminal) {
        const requests = session.serverRequestRouter?.pendingByNativeKey;
        check(typeof requests?.[Symbol.iterator] === "function", "serverRequestRouter.pendingByNativeKey");
        for (const [key, request] of requests) {
            if (!key.startsWith(threadId + "\0")) continue;
            const id = request?.interaction?.interactionId;
            check(typeof id === "string", "interaction.interactionId");
            const kind = pending.get(id)?.kind;
            if (kind === "approval") approvals.add(id);
            approval ||= kind === "approval";
            question ||= kind === "question";
        }
    }
    let messages;
    for (const [id, prompt] of pending) {
        check(typeof prompt?.kind === "string", "inlinePrompts.pending.kind");
        if (prompt.kind === "async-question" && !question) {
            question = ownsQuestion(messages ??= messagesFor(model), scope, id);
        }
    }
    if (approval || question) return { threadId, turnId, approval, question };
}

function watch(rt, model, changed, first, report) {
    const unsubscribe = [];
    const state = {
        model, revision: rt.identityRevision, conversationId: rt.conversationId, approvals: new Set(),
        generation: rt.turns.streamGeneration, turns: rt.turns, attention: rt.attention,
        coordinator: rt.executionCoordinator,
        // Never acknowledge already-visible history just because the bridge loaded.
        opened: !first,
        dispose() {
            for (const stop of unsubscribe.splice(0)) {
                try { stop(); } catch { /* Continue releasing the other listeners. */ }
            }
        }
    };
    let member = "turns.subscribe";
    try {
        unsubscribe.push(rt.turns.subscribe(changed));
        check(typeof unsubscribe[0] === "function", member);
        member = "attention.subscribe";
        unsubscribe.push(rt.attention.subscribe(changed));
        check(typeof unsubscribe[1] === "function", member);
        member = "subscribeHydrated";
        unsubscribe.push(rt.subscribeHydrated(changed));
        check(typeof unsubscribe[2] === "function", member);
        return state;
    } catch (error) {
        state.dispose();
        report(problem("activity", error, member));
    }
}

function sameView(rt, model, state) {
    return rt.identityRevision === state.revision && rt.conversationId === state.conversationId &&
        model === state.model && rt.turns === state.turns && rt.attention === state.attention &&
        rt.executionCoordinator === state.coordinator;
}

// The event queue has a single consumer. Observe the existing run across
// samples instead. Its native ID may arrive after the first observation.
function trackRun(state, { threadId, session, bindingId }) {
    const active = session?.activeRun;
    if (active && state.live?.active !== active) {
        const { sessionInstanceId } = session;
        state.live = { threadId, bindingId, sessionInstanceId, active };
    }
    const live = state.live;
    if (!live) return true;
    if (session && (live.bindingId !== bindingId || live.sessionInstanceId !== session.sessionInstanceId)) return false;
    // Claudian can release the execution snapshot before a background reply is viewed.
    // Only a confirmed success can survive detachment. A failure still needs its live binding.
    const observed = live.active;
    if (!observed) return live.outcome === "completed" || (!!session && live.outcome === "failed");
    if (!session && observed.run?.isTerminal === false) return false;
    if (!active) live.active = undefined;
    // Claudian replaces native on the same run as its turn is bound and finished.
    checkRun(observed);
    const { run, native } = observed;
    live.scope ??= "requested:" + live.sessionInstanceId + ":" + run.turnId;
    if ((native?.phase !== "bound" && native?.phase !== "completed") ||
        native.threadId !== threadId || !isId(native.turnId) || run.isCancellationRequested ||
        run.sessionInstanceId !== live.sessionInstanceId || (live.turnId && live.turnId !== native.turnId)) return false;
    live.turnId = native.turnId;
    if (active) return !run.isTerminal;
    const outcome = native.phase === "completed" && native.completion?.status;
    if (!run.isTerminal || (outcome !== "completed" && outcome !== "failed")) return false;
    live.outcome = outcome;
    return !!session || live.outcome === "completed";
}

function observe(plugin, rt, state, onRead, report) {
    const { model } = state;
    state.approvals.clear();
    if (model.hydrationState !== "ready" || model.historyRefresh || rt.isConversationBusy) return;
    const visible = viewVisibility(model);
    // A tab switch may detach the presentation instead of hiding it.
    if (visible === false || !model.presentation) state.opened = true;
    if (!visible && !rt.turns.isActive && !state.live?.active && !model.inlinePrompts.pending.size) return;

    const identity = identify(plugin, rt);
    if (!identity) return;
    const { threadId, session } = identity;
    if (state.threadId && state.threadId !== threadId) {
        state.opened = !visible;
        state.baseline = undefined;
        state.live = undefined;
        state.newTurn = false;
        state.sent = undefined;
    }
    state.threadId = threadId;
    if (state.generation !== rt.turns.streamGeneration) {
        state.generation = rt.turns.streamGeneration;
        state.live = undefined;
        state.newTurn = true;
    }
    try {
        if (!trackRun(state, identity)) return;
    } catch (error) {
        // Keep the observed run. Dropping it would let a later visit mistake
        // an unverified terminal result for ordinary restored history.
        report(problem("activity", error, "activeRun"));
        return;
    }
    const live = state.live;
    if (model.inlinePrompts.pending.size) {
        if (live && session) {
            try { return waiting(model, session, live, state.approvals); }
            catch (error) {
                state.approvals.clear();
                report(problem("waits", error, "serverRequestRouter.pendingByNativeKey"));
            }
        }
        return;
    }
    if (!visible) return;
    const read = visibleResult(rt, state, identity);
    if (!read) return;
    const { turnId } = read;
    if (!state.opened && !live && !state.newTurn && state.baseline === undefined) state.baseline = turnId;
    if (!state.opened && state.baseline === turnId) return;
    if (state.sent !== turnId) {
        onRead(read);
        state.sent = turnId;
    }
}

function visibleResult(rt, state, { threadId, session }) {
    const { model, live } = state;
    if (rt.attention.attention || session?.activeRun || rt.turns.isActive ||
        rt.isMainWorking || model.state.response.messageId ||
        model.hasQueuedInput || model.state.hasPendingConversationSave ||
        model.conversationController.hasPendingPersistence) return;

    const last = messagesFor(model).at(-1);
    if (last?.role !== "assistant" || last.isInterrupt || last.turnId?.startsWith("background:")) return;
    let turnId = last.assistantMessageId;
    let outcome = "completed";
    if (live) {
        // History hydration renumbers local bubbles. The native assistant ID must
        // still match the exact successful run, even if the local scope changed.
        if (last.turnId !== live.scope &&
            !(live.outcome === "completed" && /^turn-[1-9]\d*$/.test(last.turnId))) return;
        if (live.outcome === "failed") {
            if (turnId) return;
            turnId = live.turnId;
            outcome = "failed";
        } else if (turnId !== live.turnId) return;
    }
    if (!isId(turnId) || (outcome === "completed" && !(last.completedAt > 0))) return;
    return { threadId, turnId, outcome };
}

function createAdapter(plugin, onRead, onChanged, isCurrentProvider = () => true) {
    const pool = plugin.sessionRuntimes;
    const watched = new Map();
    const baselines = new Set();
    let first = true;
    let disposed = false;
    // One actionable fault per feature, never one entry per conversation.
    const issues = new Map();
    const hoverIssues = new Map();
    const report = issue => {
        if (!issues.has(issue.area)) issues.set(issue.area, issue);
    };
    const connected = () => !disposed && isCurrentProvider() && !providerIssue(plugin) &&
        plugin.sessionRuntimes === pool;
    function unwatch(rt) {
        const state = watched.get(rt);
        if (!state) return;
        baselines.add(state.conversationId);
        state.dispose();
        watched.delete(rt);
    }
    function sampleView(rt) {
        let id;
        try {
            id = rt?.conversationId;
            if (rt?.isDisposed === true || !id) return unwatch(rt);
            check(typeof rt.providerId === "string", "providerId");
            if (rt.providerId !== "codex" || runtimeFor(pool, id) !== rt) return unwatch(rt);
            if (first) baselines.add(id);
            check("peekModel" in rt, "peekModel");
            const model = readSync("peekModel", () => rt.peekModel);
            if (watched.has(rt) && !sameView(rt, model, watched.get(rt))) unwatch(rt);
            if (!model) return;
            checkView(rt, model);
            if (!watched.has(rt)) {
                const state = watch(rt, model, onChanged, baselines.has(id), report);
                if (!state) {
                    baselines.add(id);
                    return;
                }
                watched.set(rt, state);
                baselines.delete(id);
            }
            return observe(plugin, rt, watched.get(rt), onRead, report);
        } catch (error) {
            // Resume with a fresh history baseline, never as an implicit visit.
            unwatch(rt);
            if (id) baselines.add(id);
            report(problem("activity", error, "SessionRuntime"));
        }
    }
    function sample() {
        issues.clear();
        if (!connected()) {
            report({ area: "provider", member: "sessionRuntimes" });
            dispose();
            return [];
        }
        let runtimes;
        try { runtimes = new Set(runtimesOf(pool)); }
        catch (error) {
            const issue = problem("provider", error, "sessionRuntimes.getAll");
            if (issue.temporary) throw error;
            report(issue);
            reset();
            return [];
        }
        const waits = new Map();
        for (const rt of watched.keys()) if (!runtimes.has(rt)) unwatch(rt);
        // A restored or replaced tab can stay without a model for several polls.
        for (const id of baselines) {
            try { if (!runtimeFor(pool, id)) baselines.delete(id); }
            catch (error) { report(problem("activity", error, "sessionRuntimes.get")); }
        }
        for (const rt of runtimes) {
            const item = sampleView(rt);
            if (!item) continue;
            const key = item.threadId + "/" + item.turnId;
            const existing = waits.get(key);
            if (existing) {
                existing.approval ||= item.approval;
                existing.question ||= item.question;
            } else {
                waits.set(key, item);
            }
        }
        if (runtimes.size) first = false;
        return [...waits.values()];
    }
    function reset() {
        for (const state of watched.values()) state.dispose();
        watched.clear();
        baselines.clear();
        hoverIssues.clear();
        first = true;
    }
    function dispose() {
        disposed = true;
        reset();
    }
    function settledApproval(event) {
        if (!event || disposed) return;
        for (const state of watched.values()) {
            if (state.conversationId === event.sessionId && state.approvals.delete(event.interactionId) &&
                state.approvals.size === 0 && state.live?.turnId) {
                return state.live.threadId + "/" + state.live.turnId;
            }
        }
    }
    function titles(keyFor, wanted) {
        try {
            if (wanted.size && connected()) {
                // Recheck only on demand. Polling must neither read titles nor
                // erase an error from the last hover.
                hoverIssues.delete("titles");
                const matches = lookupTitles(plugin, pool, keyFor, wanted, hoverIssues);
                if (connected()) return matches;
            }
        } catch (error) {
            hoverIssues.set("titles", problem("titles", error, "sessionRuntimes.getAll"));
        }
        return new Map();
    }
    return {
        sample, dispose, settledApproval, titles,
        get compatible() { return !disposed && !issues.size; },
        get issues() { return [...issues.values(), ...hoverIssues.values()]; }
    };
}

module.exports = { createAdapter, providerIssue };

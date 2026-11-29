// Settings page for Paste Image. Uses Stream Deck's property-inspector WebSocket protocol directly.
let socket;
let context;
let actionUUID;
let settings = {};

const $ = (id) => document.getElementById(id);

function send(event, payload) {
	socket?.send(JSON.stringify({ event, context, action: actionUUID, payload }));
}

function save(changes) {
	settings = { ...settings, ...changes };
	send("setSettings", settings);
}

function show(s) {
	settings = s || {};
	// Derived from the key's own settings, so it does not depend on the plugin's status message timing.
	$("display-row").hidden = !((settings.frameCount || 0) > 1);
	$("retry").hidden = !(settings.error && settings.source);
	if (document.activeElement !== $("source")) $("source").value = settings.source || "";
	if (document.activeElement !== $("name")) $("name").value = settings.name || "";
	const display = settings.display || "still";
	for (const radio of document.querySelectorAll('input[name="display"]')) radio.checked = radio.value === display;
	const onPress = settings.onPress || "paste";
	for (const radio of document.querySelectorAll('input[name="onPress"]')) radio.checked = radio.value === onPress;
}

function showStatus(msg) {
	$("status").textContent = msg.status || "";
	$("preview").hidden = !msg.preview;
	if (msg.preview) $("preview").src = msg.preview;
	if (msg.settings) show(msg.settings);
	else $("display-row").hidden = !msg.animated;
}

// Called by Stream Deck when the settings page opens.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- global entry point called by Stream Deck
function connectElgatoStreamDeckSocket(port, uuid, registerEvent, _info, actionInfo) {
	context = uuid;
	const info = JSON.parse(actionInfo);
	actionUUID = info.action;
	show(info.payload.settings);

	socket = new WebSocket(`ws://127.0.0.1:${port}`);
	socket.onopen = () => socket.send(JSON.stringify({ event: registerEvent, uuid }));
	socket.onmessage = (e) => {
		const msg = JSON.parse(e.data);
		if (msg.event === "didReceiveSettings") show(msg.payload.settings);
		if (msg.event === "sendToPropertyInspector") showStatus(msg.payload);
	};
}

// Save the link while typing/pasting (debounced), not only on blur: switching keys closes this page.
let sourceTimer;
function saveSource() {
	clearTimeout(sourceTimer);
	const source = $("source").value.trim();
	if (source !== (settings.source || "")) save({ source });
}
$("source").addEventListener("input", () => {
	clearTimeout(sourceTimer);
	sourceTimer = setTimeout(saveSource, 600);
});
$("source").addEventListener("change", saveSource);
$("retry").addEventListener("click", () => {
	// Forget the last attempt so the plugin runs the setup for the same source again.
	const next = { ...settings };
	delete next.processedSource;
	settings = next;
	send("setSettings", settings);
});
$("name").addEventListener("change", () => save({ name: $("name").value.trim() }));
$("file").addEventListener("change", () => {
	// Stream Deck exposes the real path (URI-encoded) as the input's value.
	const raw = $("file").value;
	if (!raw) return;
	const path = decodeURIComponent(raw.replace(/^C:\\fakepath\\/, ""));
	save({ pickedFile: path });
	$("file").value = "";
});
for (const radio of document.querySelectorAll('input[name="display"]')) {
	radio.addEventListener("change", () => radio.checked && save({ display: radio.value }));
}
for (const radio of document.querySelectorAll('input[name="onPress"]')) {
	radio.addEventListener("change", () => radio.checked && save({ onPress: radio.value }));
}

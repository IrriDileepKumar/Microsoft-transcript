const LOG_PREFIX = "[Transcript Extractor | content]";

console.log(LOG_PREFIX, "content script loaded on", window.location.href);

let wrapper = document.createElement('div');
let copyTranscriptButton = document.createElement('button');
let downloadTranscriptButton = document.createElement('button');
let closeButton = document.createElement('button');

wrapper.appendChild(copyTranscriptButton);
wrapper.appendChild(downloadTranscriptButton);
wrapper.appendChild(closeButton);

closeButton.innerHTML = "X";
copyTranscriptButton.innerHTML = "Copy Transcript";
downloadTranscriptButton.innerHTML = "Download Transcript";

closeButton.className = "transcript-extractor-button";
copyTranscriptButton.className = "transcript-extractor-button";
downloadTranscriptButton.className = "transcript-extractor-button transcript-extractor-close-button";
wrapper.className = "transcript-extractor-wrapper";

document.querySelector("body").appendChild(wrapper);

console.log(LOG_PREFIX, "buttons injected into page");

copyTranscriptButton.addEventListener('click', async () => {
	console.log(LOG_PREFIX, "Copy Transcript clicked");

	const textToCopy = await withButtonBusy(copyTranscriptButton, "Copy Transcript", getTranscript);

	if (textToCopy === null) {
		return;
	}

	console.log(LOG_PREFIX, "copying transcript, length:", textToCopy.length);

	try {
		await navigator.clipboard.writeText(textToCopy);
		console.log(LOG_PREFIX, "transcript copied to clipboard successfully");
	} catch (err) {
		console.error(LOG_PREFIX, "failed to copy to clipboard: ", err);
	}
});

downloadTranscriptButton.addEventListener('click', async () => {
	console.log(LOG_PREFIX, "Download Transcript clicked");

	const textToDownload = await withButtonBusy(downloadTranscriptButton, "Download Transcript", getTranscript);

	if (textToDownload === null) {
		return;
	}

	console.log(LOG_PREFIX, "downloading transcript, length:", textToDownload.length);

	download(textToDownload);
});

closeButton.addEventListener('click', () => {
	console.log(LOG_PREFIX, "close button clicked, removing wrapper");
	wrapper.remove();
});

async function withButtonBusy(button, originalLabel, fn) {
	button.disabled = true;
	button.innerHTML = "Working...";
	try {
		return await fn();
	} finally {
		button.disabled = false;
		button.innerHTML = originalLabel;
	}
}

function getTranscriptContainer() {
	return document.getElementById('OneTranscript');
}

async function ensureTranscriptPanelOpen() {
	if (getTranscriptContainer()) {
		return true;
	}

	console.log(LOG_PREFIX, "transcript panel not found in DOM, trying to open it");

	const toggleButton = document.querySelector('button[aria-label="Transcript"]');
	if (!toggleButton) {
		console.warn(LOG_PREFIX, "could not find the 'Transcript' toggle button to open the panel automatically");
		return false;
	}

	toggleButton.click();

	for (let i = 0; i < 25; i++) {
		await sleep(200);
		if (getTranscriptContainer()) {
			console.log(LOG_PREFIX, "transcript panel opened");
			return true;
		}
	}

	console.warn(LOG_PREFIX, "transcript panel did not appear after clicking the toggle button");
	return false;
}

function sleep(ms) {
	return new Promise(resolve => setTimeout(resolve, ms));
}

function extractVisibleEntries(container) {
	const results = [];

	container.querySelectorAll('[id^="listItem-"]').forEach(item => {
		const speakerEl = item.querySelector('[class*="itemDisplayName-"]');
		const speaker = speakerEl ? speakerEl.textContent.trim() : '';

		item.querySelectorAll('[id^="sub-entry-"]').forEach(entry => {
			const match = entry.id.match(/^sub-entry-(\d+)$/);
			const key = match ? parseInt(match[1], 10) : null;
			const text = entry.textContent.trim();

			if (key !== null && text) {
				results.push({ key, speaker, text });
			}
		});
	});

	return results;
}

function isScrollableY(el) {
	const style = window.getComputedStyle(el);
	return (style.overflowY === 'auto' || style.overflowY === 'scroll')
		&& el.scrollHeight > el.clientHeight + 10;
}

function findScrollTarget(container) {
	// Virtualized lists almost always put the actual scrolling element as a
	// DESCENDANT of the visible container, not an ancestor - check children first.
	const descendants = container.querySelectorAll('*');
	for (const el of descendants) {
		if (isScrollableY(el)) {
			console.log(LOG_PREFIX, "found scrollable descendant:", el.tagName, el.className, "scrollHeight:", el.scrollHeight, "clientHeight:", el.clientHeight);
			return el;
		}
	}

	if (isScrollableY(container)) {
		console.log(LOG_PREFIX, "container itself is scrollable");
		return container;
	}

	let node = container.parentElement;
	while (node) {
		if (isScrollableY(node)) {
			console.log(LOG_PREFIX, "found scrollable ancestor:", node.tagName, node.className);
			return node;
		}
		node = node.parentElement;
	}

	console.warn(LOG_PREFIX, "no scrollable element found for transcript panel - falling back to container itself. Auto-scroll will likely not work.");
	return container;
}

async function collectFullTranscript(container) {
	const scrollEl = findScrollTarget(container);
	console.log(LOG_PREFIX, "scrolling through transcript panel to collect all entries. scrollEl:", scrollEl);

	const collected = new Map();
	const originalScrollTop = scrollEl.scrollTop;

	scrollEl.scrollTop = 0;
	await sleep(250);

	let stableRounds = 0;
	const maxIterations = 400;
	let iteration = 0;

	while (iteration < maxIterations) {
		iteration++;

		extractVisibleEntries(container).forEach(({ key, speaker, text }) => {
			collected.set(key, { speaker, text });
		});

		const atBottom = scrollEl.scrollTop + scrollEl.clientHeight >= scrollEl.scrollHeight - 2;

		console.log(LOG_PREFIX, `scroll step ${iteration}: scrollTop=${Math.round(scrollEl.scrollTop)} scrollHeight=${scrollEl.scrollHeight} clientHeight=${scrollEl.clientHeight} collectedSoFar=${collected.size} atBottom=${atBottom}`);

		if (atBottom) {
			stableRounds++;
			if (stableRounds >= 3) {
				console.log(LOG_PREFIX, "reached bottom of transcript panel, stopping scroll after", iteration, "iterations");
				break;
			}
		} else {
			stableRounds = 0;
		}

		scrollEl.scrollTop = Math.min(scrollEl.scrollTop + scrollEl.clientHeight * 0.8, scrollEl.scrollHeight);
		await sleep(250);
	}

	if (iteration >= maxIterations) {
		console.warn(LOG_PREFIX, "hit max scroll iterations (" + maxIterations + ") - transcript may be incomplete");
	}

	scrollEl.scrollTop = originalScrollTop;

	const sortedEntries = [...collected.entries()]
		.sort((a, b) => a[0] - b[0])
		.map(([, value]) => value);

	console.log(LOG_PREFIX, "collected", sortedEntries.length, "transcript entries");

	return sortedEntries;
}

function formatTranscript(entries) {
	const lines = [];
	let lastSpeaker = null;

	entries.forEach(({ speaker, text }) => {
		if (speaker && speaker !== lastSpeaker) {
			if (lines.length > 0) {
				lines.push('');
			}
			lines.push(speaker + ':');
			lastSpeaker = speaker;
		}
		lines.push(text);
	});

	return lines.join('\n');
}

async function getTranscript() {
	const opened = await ensureTranscriptPanelOpen();
	if (!opened) {
		console.error(LOG_PREFIX, "transcript panel is not open and could not be opened automatically. Please click the 'Transcript' button in the player controls first.");
		return null;
	}

	const container = getTranscriptContainer();
	if (!container) {
		console.error(LOG_PREFIX, "transcript container (#OneTranscript) not found even after opening the panel");
		return null;
	}

	const entries = await collectFullTranscript(container);

	if (entries.length === 0) {
		console.error(LOG_PREFIX, "no transcript entries found - the panel markup may have changed. Inspect #OneTranscript in DevTools.");
		return null;
	}

	return formatTranscript(entries);
}

function download(text) {
	var element = document.createElement('a');
	element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(text));
	element.setAttribute('download', getTranscriptFileName());

	element.style.display = 'none';
	document.body.appendChild(element);

	element.click();

	document.body.removeChild(element);

	console.log(LOG_PREFIX, "download triggered as", getTranscriptFileName());
}

function getTranscriptFileName() {
	const titleEl = document.querySelector('h1[class*="videoTitleViewModeHeading"] label');

	if (titleEl && titleEl.innerText) {
		return `transcript-${titleEl.innerText}.txt`;
	}

	const docTitle = document.title && document.title.trim();
	if (docTitle) {
		return `transcript-${docTitle}.txt`;
	}

	return 'transcript.txt';
}

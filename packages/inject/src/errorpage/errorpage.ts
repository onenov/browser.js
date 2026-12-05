import type { ErrorPageCopy } from "../../../chrome/src/i18n";
//@ts-expect-error
import rawErrorHtml from "./errorpage.html";
//@ts-expect-error
import rawErrorCss from "./errorpage.css";
import { ThemeDefinition } from "../../../chrome/src/themes";

let themeStyle: HTMLStyleElement;
export function applyTheme(theme: ThemeDefinition) {
	themeStyle.innerHTML = `:root {
		--font: "Inter", system-ui, sans-serif;
		--bg: ${theme.tokens.ntp_background};
		--text: ${theme.tokens.ntp_text};
		--muted: color-mix(in srgb, ${theme.tokens.ntp_text} 55%, transparent);
		--accent: ${theme.tokens.tab_line};
		--button-bg: ${theme.tokens.tab_line};
		--button-text: ${theme.tokens.ntp_background};
	}`;
}

let copy: ErrorPageCopy;
export function updateErrorLanguage(next: ErrorPageCopy) {
	copy = next;
	document.documentElement.lang = copy.language;
	document.getElementById("errTitle")!.textContent = copy.title;
	document.getElementById("description")!.textContent = copy.description;
	document.getElementById("suggestions")!.textContent = copy.suggestions;
	document.getElementById("reloadBtn")!.textContent = copy.reload;
	document.getElementById("copyBtn")!.textContent = copy.copy;
	document.getElementById("toggleBtn")!.textContent =
		document.getElementById("details")!.style.display === "none"
			? copy.show
			: copy.hide;
}

export function loadErrorPage(errormeta: {
	message: string;
	stack: string;
	theme: ThemeDefinition;
	copy: ErrorPageCopy;
}) {
	let initialStyle = document.createElement("style");
	initialStyle.innerHTML = rawErrorCss;
	document.head.appendChild(initialStyle);

	themeStyle = document.createElement("style");
	document.head.appendChild(themeStyle);
	applyTheme(errormeta.theme);

	document.open();
	document.write(rawErrorHtml);
	document.close();
	updateErrorLanguage(errormeta.copy);

	let reloadBtn = document.getElementById("reloadBtn")!;
	let toggleBtn = document.getElementById("toggleBtn")!;
	let details = document.getElementById("details")!;
	let copyBtn = document.getElementById("copyBtn")!;
	let errorMessage = document.getElementById("errorMessage")!;

	reloadBtn.addEventListener("click", () => location.reload());

	let error = `Error: ${errormeta.message}\n\n${errormeta.stack}`;

	errorMessage.innerText = errormeta.message;
	details.innerText = errormeta.stack;
	toggleBtn.addEventListener("click", () => {
		if (details.style.display === "none") {
			details.style.display = "block";
			toggleBtn.textContent = copy.hide;
		} else {
			details.style.display = "none";
			toggleBtn.textContent = copy.show;
		}
	});

	copyBtn.addEventListener("click", () => {
		const text = error;
		const textarea = document.createElement("textarea");
		textarea.value = text;
		textarea.style.position = "fixed";
		textarea.style.opacity = "0";
		document.body.appendChild(textarea);
		textarea.select();
		document.execCommand("copy");
		document.body.removeChild(textarea);

		copyBtn.textContent = copy.copied;
		setTimeout(() => {
			copyBtn.textContent = copy.copy;
		}, 2000);
	});
}

import { messages } from "./messages";

export const languageNames = {
	en: "English",
	"zh-Hans": "简体中文",
	"zh-Hant": "繁體中文",
} as const;

export type Language = keyof typeof languageNames;

export function isLanguage(value: unknown): value is Language {
	return typeof value === "string" && Object.hasOwn(languageNames, value);
}

export function preferredLanguage(languages: readonly string[]): Language {
	for (const tag of languages) {
		try {
			const locale = new Intl.Locale(tag);
			if (locale.language === "en") return "en";
			if (locale.language === "zh")
				return locale.maximize().script === "Hant" ? "zh-Hant" : "zh-Hans";
		} catch {
			// Ignore malformed preferences and try the next language.
		}
	}
	return "en";
}

let activeLanguage: Language = "en";

export function applyLanguage(language: Language) {
	activeLanguage = language;
	document.documentElement.lang = language;
	document.title = t("Browser");
}

export function t(
	key: keyof typeof messages,
	values?: Record<string, string>
): string {
	const text =
		activeLanguage === "en"
			? key
			: messages[key][activeLanguage === "zh-Hans" ? 0 : 1];
	return values
		? text.replace(/\{(\w+)\}/g, (match, name) => values[name] ?? match)
		: text;
}

// Theme and layout metadata also contain untranslated names such as Nord and Ionicons.
export function localizeName(text: string, values?: Record<string, string>) {
	return Object.hasOwn(messages, text)
		? t(text as keyof typeof messages, values)
		: text;
}

export function errorPageCopy() {
	return {
		language: activeLanguage,
		title: t("This page can't be loaded"),
		description: t(
			"The page at this address could not be loaded. This might be due to a network issue or the server being unreachable."
		),
		suggestions: t(
			"Try checking your connection, or try again later. If you believe this is a problem with the browser, try disabling extensions."
		),
		show: t("Show details"),
		hide: t("Hide details"),
		copy: t("Copy details"),
		copied: t("Copied!"),
		reload: t("Reload"),
	};
}

export type ErrorPageCopy = ReturnType<typeof errorPageCopy>;

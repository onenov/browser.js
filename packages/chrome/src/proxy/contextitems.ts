import { t } from "../i18n";
import { tabsService } from "..";
import type { Chromebound } from "../../../inject/src/types";
import {
	iconAdd,
	iconBack,
	iconBookmark,
	iconCode,
	iconCopy,
	iconForwards,
	iconLink,
	iconRefresh,
	iconSave,
	iconSearch,
} from "../icons";
import type { Tab } from "../Tab/Tab";

export function pageContextItems(
	tab: Tab,
	{ selection, image, anchor }: Chromebound["contextmenu"][0]
) {
	if (selection && selection.toString().length > 0) {
		return [
			{
				label: t("Search"),
				icon: iconSearch,
				action: () => {
					const query = selection.toString();
					if (query) {
						tab.pushNavigate(
							new URL(
								`https://www.google.com/search?q=${encodeURIComponent(query)}`
							)
						);
					}
				},
			},
			{
				label: t("Copy"),
				icon: iconCopy,
				action: () => {
					navigator.clipboard.writeText(selection.toString());
				},
			},
			// {
			// 	label: "Inspect",
			// 	action: () => {
			// 		tab.devtoolsOpen = true;
			// 		// if (e.target) requestInspectElement([e.target as HTMLElement, tab]);
			// 	},
			// 	icon: iconCode,
			// },
		];
	}

	if (image) {
		return [
			{
				label: t("Open Image in New Tab"),
				action: () => {
					// TODO: this is broken lol
					if (image.src) {
						let newTab = tabsService.newTab();
						newTab.pushNavigate(new URL(image.src));
					}
				},
			},
			{
				label: t("Copy Image URL"),
				action: () => {
					navigator.clipboard.writeText(image.src);
				},
			},
			{
				label: t("Copy Image"),
				action: () => {
					// copyImageToClipboard(target);
				},
			},
			{
				label: t("Save Image As..."),
				action: () => {
					// TODO
				},
			},
			// {
			// 	label: "Inspect",
			// 	action: () => {
			// 		tab.devtoolsOpen = true;
			// 		// if (e.target) requestInspectElement([e.target as HTMLElement, tab]);
			// 	},
			// 	icon: iconCode,
			// },
		];
	} else if (anchor) {
		return [
			{
				label: t("Open Link"),
				action: () => {
					if (anchor.href) {
						tabsService.activetab.pushNavigate(new URL(anchor.href));
					}
				},
				icon: iconLink,
			},
			{
				label: t("Open Link in New Tab"),
				action: () => {
					if (anchor.href) {
						tabsService.newTab(new URL(anchor.href));
					}
				},
				icon: iconAdd,
			},
			{
				label: t("Copy Link Address"),
				action: () => {
					navigator.clipboard.writeText(anchor.href);
				},
				icon: iconCopy,
			},
			{
				label: t("Save Link As..."),
				action: () => {
					// TODO
				},
				icon: iconSave,
			},
			// {
			// 	label: "Inspect",
			// 	action: () => {
			// 		tab.devtoolsOpen = true;
			// 		// if (e.target) requestInspectElement([e.target as HTMLElement, tab]);
			// 	},
			// 	icon: iconCode,
			// },
		];
	}

	return [
		{
			label: t("Back"),
			action: () => {
				tab.back();
			},
			icon: iconBack,
		},
		{
			label: t("Forward"),
			action: () => {
				tab.forward();
			},
			icon: iconForwards,
		},
		{
			label: t("Reload"),
			action: () => {
				tab.reload();
			},
			icon: iconRefresh,
		},
		{
			label: t("Bookmark"),
			action: () => {
				// TODO:
				console.log("Bookmarking", tab.title, tab.url);
			},
			icon: iconBookmark,
		},
		// {
		// 	label: "Inspect",
		// 	action: () => {
		// 		tab.devtoolsOpen = true;
		// 		// if (e.target) requestInspectElement([e.target as HTMLElement, tab]);
		// 	},
		// 	icon: iconCode,
		// },
	];
}

import { settingsService } from "..";
import { t } from "./index";
import type { messages } from "./messages";

// Keep controls mounted while their accessible names and tooltips change.
export function bindText(key: keyof typeof messages) {
	return use(settingsService.settings.language).map(() => t(key));
}

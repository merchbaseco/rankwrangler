import styles from "@/styles/index.css?inline";

let sharedSheet: CSSStyleSheet | null | undefined;

/**
 * Gives a shadow root the extension stylesheet. One constructed sheet is parsed once and adopted
 * by every badge; a page without constructable stylesheets gets its own `<style>` copy.
 */
export const adoptExtensionStyles = (root: ShadowRoot): void => {
	sharedSheet ??= createSharedSheet();
	if (sharedSheet) {
		try {
			root.adoptedStyleSheets = [...root.adoptedStyleSheets, sharedSheet];
			return;
		} catch {
			// Fall through to a per-root copy.
		}
	}
	const style = document.createElement("style");
	style.textContent = styles;
	root.appendChild(style);
};

const createSharedSheet = (): CSSStyleSheet | null => {
	try {
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(styles);
		return sheet;
	} catch {
		return null;
	}
};

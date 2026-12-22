import styles from "@/styles/index.css?inline";

let sharedSheet: CSSStyleSheet | null | undefined;

export const adoptExtensionStyles = (root: ShadowRoot): void => {
	sharedSheet ??= createSharedSheet();
	if (sharedSheet) {
		try {
			root.adoptedStyleSheets = [...root.adoptedStyleSheets, sharedSheet];
			return;
		} catch {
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

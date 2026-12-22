import { createElement } from "react";
import { US_MARKETPLACE_ID } from "@/scripts/types/marketplace";
import { log } from "../../../utils/logger";
import { CachedProductDisplay } from "../components/cached-product-display";
import { reactRenderer } from "./react-renderer";
import { adoptExtensionStyles } from "./shadow-styles";

interface BsrBadge {
	element: HTMLElement;
	asin: string;
}

const ASIN_REGEX = /^[A-Z0-9]{10}$/;
const ASIN_URL_PATTERNS = [
	/\/dp\/([A-Z0-9]{10})/,
	/\/gp\/product\/([A-Z0-9]{10})/,
];
const PRODUCT_DETAIL_PATH_REGEX = /\/dp\/|\/gp\/product\//;

function extractAsinFromUrl(): string | null {
	const url = window.location.href;

	for (const pattern of ASIN_URL_PATTERNS) {
		const match = url.match(pattern);
		if (match?.[1]) {
			const asin = match[1];
			if (asin.length === 10 && ASIN_REGEX.test(asin)) {
				return asin;
			}
		}
	}

	return null;
}

class ProductDetailInjector {
	private badge: BsrBadge | null = null;
	private injectedAsin: string | null = null;

	isProductDetailPage(): boolean {
		return PRODUCT_DETAIL_PATH_REGEX.test(window.location.pathname);
	}

	hasInjected(): boolean {
		return this.badge !== null;
	}

	injectBsrBadge(): void {
		const asin = extractAsinFromUrl();
		if (!asin) {
			log.debug("Could not extract ASIN from URL");
			return;
		}

		if (this.injectedAsin === asin && this.badge) {
			log.debug(`BSR badge already injected for ASIN: ${asin}`);
			return;
		}

		if (this.badge && this.injectedAsin !== asin) {
			log.debug(
				`ASIN changed from ${this.injectedAsin} to ${asin}, resetting badge`
			);
			this.reset();
		}

		const injectionPoint = this.findInjectionPoint();
		if (!injectionPoint) {
			log.debug("Could not find injection point on product detail page");
			return;
		}

		this.createAndInjectBadge(asin, injectionPoint);
		this.injectedAsin = asin;
	}

	private findInjectionPoint(): HTMLElement | null {
		const targetDiv = document.getElementById(
			"alternativeOfferEligibilityMessaging_feature_div"
		);
		if (!targetDiv) {
			return null;
		}

		return targetDiv.parentElement;
	}

	private createAndInjectBadge(
		asin: string,
		injectionPoint: HTMLElement
	): void {
		const badge = reactRenderer.createContainer("rw-product-detail-badge");

		badge.style.display = "block";
		badge.style.width = "100%";
		badge.style.marginTop = "16px";
		badge.style.marginBottom = "16px";

		const shadowRoot = badge.attachShadow({ mode: "open" });
		adoptExtensionStyles(shadowRoot);

		const cachedProductDisplayComponent = createElement(CachedProductDisplay, {
			asin,
			marketplaceId: US_MARKETPLACE_ID,
			mode: "detail",
		});
		reactRenderer.render(cachedProductDisplayComponent, shadowRoot);

		const targetDiv = document.getElementById(
			"alternativeOfferEligibilityMessaging_feature_div"
		);
		if (targetDiv) {
			injectionPoint.insertBefore(badge, targetDiv);
		} else {
			injectionPoint.appendChild(badge);
		}

		this.badge = { element: badge, asin };
		log.info(`Injected BSR badge for ASIN: ${asin} on product detail page`);
	}

	reset(): void {
		if (this.badge) {
			if (this.badge.element.shadowRoot) {
				reactRenderer.forceCleanupBySelector(".rw-product-detail-badge");
			}
			this.badge.element.remove();
			this.badge = null;
		}
		this.injectedAsin = null;
	}
}

export const productDetailInjector = new ProductDetailInjector();

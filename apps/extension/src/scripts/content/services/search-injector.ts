import { createElement } from "react";
import { US_MARKETPLACE_ID } from "@/scripts/types/marketplace";
import { log } from "../../../utils/logger";
import { CachedProductDisplay } from "../components/cached-product-display";
import { isValidAsin, SEARCH_PRODUCT_SELECTOR } from "../utils/search-products";
import { reactRenderer } from "./react-renderer";
import { adoptExtensionStyles } from "./shadow-styles";

interface BsrBadge {
	element: HTMLElement;
	asin: string;
}

interface InjectionTarget {
	anchor: HTMLElement;
	parent: HTMLElement;
	position: "after" | "before";
}

const INTERACTIVE_CONTAINER_SELECTOR =
	'a, button, [role="button"], input, textarea, select, summary';

class SearchInjector {
	private readonly processedProducts = new Set<string>();
	private readonly badges = new Map<string, BsrBadge>();
	private readonly loggedCarouselEvents = new Set<string>();

	injectBsrBadges(): void {
		const products = this.findSearchProducts();
		log.info(`Injecting ${products.length} BSR badges`);
		const carouselProducts = products.filter((product) =>
			this.isCarouselProduct(product)
		);
		if (carouselProducts.length > 0) {
			log.debug("Carousel products discovered during full scan", {
				carouselCount: carouselProducts.length,
				totalCount: products.length,
			});
		}

		for (const product of products) {
			const asin = product.getAttribute("data-asin");
			if (!isValidAsin(asin)) {
				continue;
			}

			if (this.isProcessed(product)) {
				continue;
			}

			this.injectSingleBadge(product, asin);
		}
	}

	isProcessed(element: HTMLElement): boolean {
		const productKey = this.getProductKey(element);
		if (!(productKey && this.processedProducts.has(productKey))) {
			return false;
		}

		// WARNING: Amazon often re-renders carousel cards; without this check a redrawn card never gets its badge back
		if (!this.hasBadgeHost(element)) {
			this.processedProducts.delete(productKey);
			return false;
		}

		return true;
	}

	injectSingleBadge(product: HTMLElement, asin: string): void {
		const productKey = this.getProductKey(product);
		if (!productKey) {
			this.logCarouselEvent(product, "missing-product-key", asin);
			return;
		}

		if (this.isProcessed(product)) {
			this.logCarouselEvent(product, "already-processed", asin, productKey);
			return;
		}

		if (this.hasBadgeHost(product)) {
			this.processedProducts.add(productKey);
			this.logCarouselEvent(product, "badge-host-exists", asin, productKey);
			return;
		}

		const injectionTarget = this.findInjectionTarget(product);
		if (injectionTarget) {
			this.createAndInjectBadge(asin, injectionTarget);
			this.processedProducts.add(productKey);
			this.logCarouselEvent(product, "injected", asin, productKey);
			return;
		}

		this.logCarouselEvent(
			product,
			"missing-injection-target",
			asin,
			productKey
		);
	}

	private findSearchProducts(): HTMLElement[] {
		return Array.from(
			document.querySelectorAll<HTMLElement>(SEARCH_PRODUCT_SELECTOR)
		).filter((el) => {
			return isValidAsin(el.getAttribute("data-asin"));
		});
	}

	private hasBadgeHost(productElement: HTMLElement): boolean {
		return productElement.querySelector(".rw-bsr-badge") !== null;
	}

	private isCarouselProduct(productElement: HTMLElement): boolean {
		return Boolean(
			productElement.closest(
				'[data-component-type="s-searchgrid-carousel"], .s-searchgrid-carousel, .a-carousel-card'
			)
		);
	}

	private logCarouselEvent(
		productElement: HTMLElement,
		reason: string,
		asin: string,
		productKey?: string
	): void {
		if (!this.isCarouselProduct(productElement)) {
			return;
		}

		const eventKey = `${reason}:${productKey ?? asin}`;
		if (reason !== "injected" && this.loggedCarouselEvents.has(eventKey)) {
			return;
		}

		if (reason !== "injected") {
			this.loggedCarouselEvents.add(eventKey);
		}

		log.debug("Carousel injection diagnostic", {
			reason,
			asin,
			productKey,
			dataUuid: productElement.getAttribute("data-uuid"),
			dataCelWidget: productElement.getAttribute("data-cel-widget"),
			dataIndex: productElement.getAttribute("data-index"),
			hasTitleRecipe: Boolean(
				productElement.querySelector('[data-cy="title-recipe"]')
			),
			hasImageAnchor: Boolean(this.findImageAnchor(productElement)),
			hasBadgeHost: this.hasBadgeHost(productElement),
		});
	}

	private getProductKey(productElement: HTMLElement): string | null {
		const asin = productElement.getAttribute("data-asin");
		if (!isValidAsin(asin)) {
			return null;
		}

		const uuid = productElement.getAttribute("data-uuid");
		if (uuid) {
			return `uuid:${asin}:${uuid}`;
		}

		const celWidget = productElement.getAttribute("data-cel-widget");
		if (celWidget?.startsWith("search_result_")) {
			return `cel-widget:${asin}:${celWidget}`;
		}

		const index = productElement.getAttribute("data-index");
		if (index) {
			return `asin-index:${asin}:${index}`;
		}

		const componentId = productElement.getAttribute("data-component-id");
		if (componentId) {
			return `asin-component:${asin}:${componentId}`;
		}

		return `asin:${asin}`;
	}

	private findInjectionTarget(
		productElement: HTMLElement
	): InjectionTarget | null {
		const sponsoredCarouselTarget =
			this.findSponsoredBrandsCarouselTarget(productElement);
		if (sponsoredCarouselTarget) {
			return sponsoredCarouselTarget;
		}

		const imageAnchor = this.findImageAnchor(productElement);
		if (imageAnchor?.parentElement) {
			const target = this.normalizeInjectionTarget({
				anchor: imageAnchor,
				parent: imageAnchor.parentElement,
				position: "after",
			});
			if (target) {
				return target;
			}
		}

		const titleRecipeContainer = productElement.querySelector<HTMLElement>(
			'[data-cy="title-recipe"]'
		);
		if (titleRecipeContainer?.parentElement) {
			const target = this.normalizeInjectionTarget({
				anchor: titleRecipeContainer,
				parent: titleRecipeContainer.parentElement,
				position: "before",
			});
			if (target) {
				return target;
			}
		}

		const sponsoredContentWrapper = productElement.querySelector<HTMLElement>(
			'[class*="productWrapper"]'
		);
		if (sponsoredContentWrapper?.parentElement) {
			const target = this.normalizeInjectionTarget({
				anchor: sponsoredContentWrapper,
				parent: sponsoredContentWrapper.parentElement,
				position: "before",
			});
			if (target) {
				return target;
			}
		}

		return null;
	}

	// WARNING: Sponsored Brands cards put image and details side by side; a badge between them overlaps content
	private findSponsoredBrandsCarouselTarget(
		productElement: HTMLElement
	): InjectionTarget | null {
		if (!productElement.closest("[data-sbtc-carousel-item]")) {
			return null;
		}

		const sponsoredDetailsWrapper = productElement.querySelector<HTMLElement>(
			'[class*="productWrapper"]'
		);
		if (!sponsoredDetailsWrapper) {
			return null;
		}

		const firstDetailsChild = sponsoredDetailsWrapper.firstElementChild;
		if (!(firstDetailsChild instanceof HTMLElement)) {
			return null;
		}

		return this.normalizeInjectionTarget({
			anchor: firstDetailsChild,
			parent: sponsoredDetailsWrapper,
			position: "before",
		});
	}

	private findImageAnchor(productElement: HTMLElement): HTMLElement | null {
		const imageContainerSelectors = [
			'[data-cy="image-container"]',
			".s-product-image-container",
			'[data-component-type="s-product-image"]',
			'[class*="imageWrapper"]',
			"img.s-image",
		] as const;

		for (const selector of imageContainerSelectors) {
			const element = productElement.querySelector<HTMLElement>(selector);
			if (!element) {
				continue;
			}

			const stableContainer = element.closest<HTMLElement>(
				'[data-cy="image-container"], .s-product-image-container, [data-component-type="s-product-image"], [class*="imageWrapper"]'
			);

			return stableContainer ?? element;
		}

		const genericImage = productElement.querySelector<HTMLElement>(
			'img[alt]:not([alt=""])'
		);
		if (!genericImage) {
			return null;
		}

		const genericContainer = genericImage.closest<HTMLElement>(
			'[class*="imageWrapper"], [data-cy="image-container"], .s-product-image-container, [data-component-type="s-product-image"], a'
		);
		return genericContainer ?? genericImage;
	}

	private normalizeInjectionTarget(
		injectionTarget: InjectionTarget
	): InjectionTarget | null {
		let currentTarget = injectionTarget;

		while (
			this.isInteractiveContainer(currentTarget.parent) &&
			currentTarget.parent.parentElement
		) {
			currentTarget = {
				anchor: currentTarget.parent,
				parent: currentTarget.parent.parentElement,
				position: "after",
			};
		}

		if (!currentTarget.parent.isConnected) {
			return null;
		}

		return currentTarget;
	}

	private isInteractiveContainer(element: HTMLElement): boolean {
		return element.matches(INTERACTIVE_CONTAINER_SELECTOR);
	}

	private createAndInjectBadge(
		asin: string,
		injectionTarget: InjectionTarget
	): void {
		const badge = reactRenderer.createContainer("rw-bsr-badge");

		badge.style.display = "block";
		badge.style.width = "100%";

		const shadowRoot = badge.attachShadow({ mode: "open" });
		adoptExtensionStyles(shadowRoot);

		const cachedProductDisplayComponent = createElement(CachedProductDisplay, {
			asin,
			marketplaceId: US_MARKETPLACE_ID,
			mode: "search",
		});
		reactRenderer.render(cachedProductDisplayComponent, shadowRoot);

		const { anchor, parent, position } = injectionTarget;
		if (position === "after") {
			parent.insertBefore(badge, anchor.nextSibling);
		} else {
			parent.insertBefore(badge, anchor);
		}

		this.badges.set(asin, { element: badge, asin });
	}

	reset(): void {
		this.processedProducts.clear();
		this.badges.clear();
		this.loggedCarouselEvents.clear();

		reactRenderer.forceCleanupBySelector(".rw-bsr-badge");

		for (const badge of document.querySelectorAll(".rw-bsr-badge")) {
			badge.remove();
		}
	}
}

export const searchInjector = new SearchInjector();

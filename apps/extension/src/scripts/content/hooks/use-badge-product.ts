import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { loadProduct } from "@/scripts/api/product-loader";
import type { Product, ProductIdentifier } from "@/scripts/types/product";
import {
	isProductFailure,
	type ProductFailure,
	type ProductResult,
} from "@/scripts/types/product-messages";

/** Search badges ask for their Product about a screen before they scroll into view. */
const VIEWPORT_MARGIN = "800px 0px";
const RETRY_DELAYS_MS = [4000, 15_000, 45_000] as const;

export const useBadgeProduct = ({
	asin,
	marketplaceId,
	mode,
}: ProductIdentifier & { mode: "detail" | "search" }) => {
	const ref = useRef<HTMLDivElement>(null);
	const isNear = useNearViewport(ref, mode === "detail");
	const queryClient = useQueryClient();
	const queryKey = ["product", marketplaceId, asin] as const;
	const query = useQuery({
		queryKey,
		queryFn: async () => unwrap(await loadProduct({ asin, marketplaceId })),
		enabled: isNear,
		// The service worker owns freshness; this only spares repeat messages within a page.
		staleTime: Number.POSITIVE_INFINITY,
		retry: (failureCount, error) =>
			error instanceof ProductLoadError &&
			error.retryable &&
			failureCount < RETRY_DELAYS_MS.length,
		retryDelay: (attempt) =>
			RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)],
	});

	const [isRefreshing, setIsRefreshing] = useState(false);
	const [refreshError, setRefreshError] = useState<string | null>(null);
	const refresh = useCallback(async () => {
		setIsRefreshing(true);
		setRefreshError(null);
		const result = await loadProduct({ asin, marketplaceId }, { force: true });
		if (isProductFailure(result)) {
			setRefreshError(result.message);
		} else {
			queryClient.setQueryData<Product>(
				["product", marketplaceId, asin],
				result.product
			);
		}
		setIsRefreshing(false);
	}, [asin, marketplaceId, queryClient]);

	return {
		ref,
		product: query.data,
		isLoading: query.isPending,
		isError: query.isError && !query.data,
		errorMessage: query.error?.message ?? null,
		isRefreshing,
		refreshError,
		refresh,
	};
};

class ProductLoadError extends Error {
	readonly retryable: boolean;

	constructor(result: ProductFailure) {
		super(result.message);
		this.retryable = result.retryable;
	}
}

const unwrap = (result: ProductResult): Product => {
	if (isProductFailure(result)) {
		throw new ProductLoadError(result);
	}
	return result.product;
};

const useNearViewport = (
	ref: React.RefObject<HTMLElement | null>,
	initiallyNear: boolean
) => {
	const [isNear, setIsNear] = useState(initiallyNear);
	useEffect(() => {
		const element = ref.current;
		if (isNear || !element) {
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					setIsNear(true);
					observer.disconnect();
				}
			},
			{ rootMargin: VIEWPORT_MARGIN }
		);
		observer.observe(element);
		return () => observer.disconnect();
	}, [isNear, ref]);
	return isNear;
};

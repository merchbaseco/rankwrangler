import type { ProductIdentifier } from "@/scripts/types/product";
import { useBadgeProduct } from "../hooks/use-badge-product";
import { ProductDisplay } from "./product-display";

type CachedProductDisplayProps = ProductIdentifier & {
	mode: "detail" | "search";
};

export const CachedProductDisplay = ({
	asin,
	marketplaceId,
	mode,
}: CachedProductDisplayProps) => {
	const badge = useBadgeProduct({ asin, marketplaceId, mode });

	return (
		<div ref={badge.ref}>
			<ProductDisplay
				isError={badge.isError}
				isLoading={badge.isLoading}
				isRefreshing={badge.isRefreshing}
				mode={mode}
				onRefresh={mode === "detail" ? badge.refresh : undefined}
				product={badge.product}
				refreshError={badge.refreshError ?? badge.errorMessage}
			/>
		</div>
	);
};

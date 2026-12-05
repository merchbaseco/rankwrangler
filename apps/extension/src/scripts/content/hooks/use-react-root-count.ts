import { useQuery } from "@tanstack/react-query";
import { reactRenderer } from "../services/react-renderer";

/** Debug widget only: React roots mounted by this content script. */
export const useReactRootsCount = () =>
	useQuery({
		queryKey: ["reactRootsCount"],
		queryFn: () => reactRenderer.rootCount(),
		staleTime: 0,
		refetchInterval: 2000,
	});

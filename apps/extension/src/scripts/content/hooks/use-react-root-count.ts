import { useQuery } from "@tanstack/react-query";
import { reactRenderer } from "../services/react-renderer";

export const useReactRootsCount = () =>
	useQuery({
		queryKey: ["reactRootsCount"],
		queryFn: () => reactRenderer.rootCount(),
		staleTime: 0,
		refetchInterval: 2000,
	});

export const keywordHref = (keyword: string) => `/keywords?${new URLSearchParams({ q: keyword })}`;

export const exploreKeywordHref = (keyword: string) =>
    `/explore?${new URLSearchParams({ q: keyword })}`;

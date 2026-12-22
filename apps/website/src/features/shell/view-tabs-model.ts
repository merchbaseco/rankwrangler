export const views = [
    { href: '/explore', id: 'explore', label: 'Explore', shortcut: 'e' },
    { href: '/keywords', id: 'keywords', label: 'Keywords', shortcut: 'k' },
    { href: null, id: 'niches', label: 'Niches', shortcut: null },
    { href: null, id: 'movers', label: 'Movers', shortcut: null },
] as const;

export const resolveSelectedView = (pathname: string) => {
    if (pathname.startsWith('/explore') || pathname.startsWith('/products/')) {
        return 'explore';
    }
    if (pathname.startsWith('/keywords')) {
        return 'keywords';
    }
    // WARNING: an unmatched key leaves no tab selected; null makes React Aria select the first tab
    return pathname;
};

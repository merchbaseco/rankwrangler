import { AppLayout } from '@heroui-pro/react';
import { useCallback, useState } from 'react';
import { RouterProvider } from 'react-aria-components';
import { Outlet, useHref, useNavigate } from 'react-router-dom';
import { SettingsModal } from '@/features/settings/settings-modal';
import type { SettingsPage } from '@/features/settings/settings-navigation';
import { AppBanner } from './app-banner';
import { PageToolbarProvider } from './page-toolbar';
import { usePrefetchViews } from './use-prefetch-views';
import { useViewShortcuts } from './use-view-shortcuts';

export const AppShell = () => {
    const navigate = useNavigate();
    useViewShortcuts();
    usePrefetchViews();
    const [settings, setSettings] = useState<SettingsRequest | null>(null);

    const openSettings = useCallback((page: SettingsPage) => {
        setSettings(current => ({ page, request: (current?.request ?? 0) + 1 }));
    }, []);
    const handleSettingsOpenChange = useCallback((open: boolean) => {
        if (!open) {
            setSettings(current => (current ? { ...current, page: null } : null));
        }
    }, []);

    return (
        <RouterProvider navigate={navigate} useHref={useHref}>
            <PageToolbarProvider>
                <AppLayout
                    className="app-frame"
                    navbar={<AppBanner onOpenSettings={openSettings} />}
                    scrollMode="content"
                >
                    <div className="app-surface">
                        <Outlet />
                    </div>
                </AppLayout>
            </PageToolbarProvider>
            <SettingsModal
                initialPage={settings?.page ?? 'general'}
                key={settings?.request ?? 0}
                onOpenChange={handleSettingsOpenChange}
                open={Boolean(settings?.page)}
            />
        </RouterProvider>
    );
};

interface SettingsRequest {
    readonly page: SettingsPage | null;
    readonly request: number;
}

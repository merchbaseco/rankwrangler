import { Button, Tooltip } from '@heroui/react';
import { Navbar, useNavbar } from '@heroui-pro/react';
import {
    Bookmark02Icon,
    Cancel01Icon,
    Menu01Icon,
    Settings01Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import { Link, useLocation } from 'react-router-dom';
import { Icon } from '@/components/ui/icon';
import type { SettingsPage } from '@/features/settings/settings-navigation';
import { AccountMenu } from './account-menu';
import { PageToolbarSlot } from './page-toolbar';
import { SystemStatusIndicator } from './system-status-indicator';
import { ThemeToggle } from './theme-toggle';
import { ViewTabs } from './view-tabs';
import { resolveSelectedView, views } from './view-tabs-model';

export const AppBanner = ({ onOpenSettings }: { onOpenSettings: (page: SettingsPage) => void }) => {
    const { pathname } = useLocation();
    const current = resolveSelectedView(pathname);
    return (
        <Navbar className="dark app-banner" height="3.375rem" maxWidth="full">
            <Navbar.Header>
                <Navbar.MenuToggle className="md:hidden" srLabel="Views">
                    <MenuToggleIcon />
                </Navbar.MenuToggle>
                <Navbar.Brand>
                    <Link className="flex items-center" to="/explore">
                        <img alt="RankWrangler" height={26} src="/cowboy-hat.png" width={26} />
                    </Link>
                </Navbar.Brand>
                <ViewTabs />
                <PageToolbarSlot />
                <Navbar.Spacer />
                <Navbar.Content>
                    <SystemStatusIndicator />
                    <Tooltip>
                        <Tooltip.Trigger<'span'>
                            // WARNING: a disabled button takes no pointer, so the span carries the tooltip
                            render={props => <span {...props} className="max-md:hidden" />}
                        >
                            <Button
                                aria-label="Saved designs (coming soon)"
                                isDisabled
                                isIconOnly
                                size="sm"
                                variant="ghost"
                            >
                                <Icon icon={Bookmark02Icon} />
                            </Button>
                        </Tooltip.Trigger>
                        <Tooltip.Content placement="bottom">
                            Saved designs · Coming soon
                        </Tooltip.Content>
                    </Tooltip>
                    <ThemeToggle />
                    <Tooltip>
                        <Button
                            aria-label="Settings"
                            className="max-md:hidden"
                            isIconOnly
                            onPress={() => onOpenSettings('general')}
                            size="sm"
                            variant="ghost"
                        >
                            <Icon icon={Settings01Icon} />
                        </Button>
                        <Tooltip.Content placement="bottom">Settings</Tooltip.Content>
                    </Tooltip>
                    <AccountMenu onOpenSettings={onOpenSettings} />
                </Navbar.Content>
            </Navbar.Header>
            <Navbar.Menu>
                {views.map(view =>
                    view.href ? (
                        <Navbar.MenuItem
                            href={view.href}
                            isCurrent={current === view.id}
                            key={view.id}
                        >
                            {view.label}
                        </Navbar.MenuItem>
                    ) : null
                )}
                <Navbar.MenuItem href="/logs" isCurrent={pathname.startsWith('/logs')}>
                    Logs
                </Navbar.MenuItem>
            </Navbar.Menu>
        </Navbar>
    );
};

const MenuToggleIcon = () => {
    const { isMenuOpen } = useNavbar();
    return <Icon icon={isMenuOpen ? Cancel01Icon : Menu01Icon} />;
};

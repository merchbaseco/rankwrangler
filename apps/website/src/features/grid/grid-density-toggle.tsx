import { ToggleButton, ToggleButtonGroup, Tooltip } from '@heroui/react';
import { Image02Icon, Menu01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '@/components/ui/icon';
import { useDensity } from '@/hooks/use-density';
import { isDensity } from '@/lib/density';

export const GridDensityToggle = () => {
    const { density, setDensity } = useDensity();
    return (
        <ToggleButtonGroup
            aria-label="Row density"
            disallowEmptySelection
            onSelectionChange={keys => {
                const [key] = [...keys];
                if (isDensity(key)) {
                    setDensity(key);
                }
            }}
            selectedKeys={[density]}
            selectionMode="single"
            size="sm"
        >
            <Tooltip>
                <ToggleButton
                    aria-label="Comfortable rows with design art"
                    id="comfortable"
                    isIconOnly
                >
                    <Icon icon={Image02Icon} />
                </ToggleButton>
                <Tooltip.Content placement="top">Comfortable rows, everywhere</Tooltip.Content>
            </Tooltip>
            <Tooltip>
                <ToggleButton aria-label="Compact rows" id="compact" isIconOnly>
                    <Icon icon={Menu01Icon} />
                </ToggleButton>
                <Tooltip.Content placement="top">Compact rows, everywhere</Tooltip.Content>
            </Tooltip>
        </ToggleButtonGroup>
    );
};

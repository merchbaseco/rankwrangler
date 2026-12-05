import {
    Button,
    Dropdown,
    Header,
    Label,
    type Selection,
    Separator,
    Tooltip,
} from '@heroui/react';
import { SlidersHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '@/components/ui/icon';
import { isRankScale, rankScaleLabels, rankScales } from '@rankwrangler/history-chart/rank-history-axis';
import type { RankChartOptions } from './use-rank-chart-options';

/**
 * The rank chart's options behind one icon button in its section bar, so the
 * bar stays narrow as chart tools are added: each tool is a section of the
 * menu. The rank axis scale, and whether price shows on its own axis.
 */
export const RankChartOptionsMenu = ({
    onChange,
    options,
}: {
    onChange: (options: RankChartOptions) => void;
    options: RankChartOptions;
}) => (
    <Dropdown>
        <Tooltip>
            <Button aria-label="Chart options" isIconOnly size="sm" variant="ghost">
                <Icon icon={SlidersHorizontalIcon} />
            </Button>
            <Tooltip.Content placement="top">Chart options</Tooltip.Content>
        </Tooltip>
        <Dropdown.Popover placement="bottom end">
            <Dropdown.Menu aria-label="Chart options">
                <Dropdown.Section
                    disallowEmptySelection
                    onSelectionChange={(keys: Selection) => {
                        const [key] = selectedKeys(keys);
                        if (isRankScale(key)) {
                            onChange({ ...options, scale: key });
                        }
                    }}
                    selectedKeys={[options.scale]}
                    selectionMode="single"
                >
                    <Header>Rank axis</Header>
                    {rankScales.map(key => (
                        <Dropdown.Item id={key} key={key} textValue={rankScaleLabels[key]}>
                            <Dropdown.ItemIndicator />
                            <Label>{rankScaleLabels[key]}</Label>
                        </Dropdown.Item>
                    ))}
                </Dropdown.Section>
                <Separator />
                <Dropdown.Section
                    onSelectionChange={(keys: Selection) => {
                        onChange({ ...options, price: selectedKeys(keys).includes('price') });
                    }}
                    selectedKeys={options.price ? ['price'] : []}
                    selectionMode="multiple"
                >
                    <Header>Show</Header>
                    <Dropdown.Item id="price" textValue="Price">
                        <Dropdown.ItemIndicator />
                        <Label>Price</Label>
                    </Dropdown.Item>
                </Dropdown.Section>
            </Dropdown.Menu>
        </Dropdown.Popover>
    </Dropdown>
);

const selectedKeys = (keys: Selection): unknown[] => (keys === 'all' ? [] : [...keys]);

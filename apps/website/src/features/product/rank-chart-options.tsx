import { Button, Dropdown, Header, Label, type Selection, Tooltip } from '@heroui/react';
import { SlidersHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '@/components/ui/icon';
import { isRankScale, type RankScale, rankScaleLabels, rankScales } from './rank-history-axis';

/**
 * The rank chart's options behind one icon button in its section bar, so the
 * bar stays narrow as chart tools are added: each tool is a section of the
 * menu. Today that is the axis scale, linear from zero or log.
 */
export const RankChartOptions = ({
    onScaleChange,
    scale,
}: {
    onScaleChange: (scale: RankScale) => void;
    scale: RankScale;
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
                        const key = firstKey(keys);
                        if (isRankScale(key)) {
                            onScaleChange(key);
                        }
                    }}
                    selectedKeys={[scale]}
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
            </Dropdown.Menu>
        </Dropdown.Popover>
    </Dropdown>
);

const firstKey = (keys: Selection): unknown =>
    keys === 'all' ? null : (keys.values().next().value ?? null);

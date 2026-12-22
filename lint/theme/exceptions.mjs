export const spacingScopes = {
    ':root': 'the base step',
    '.context-menu__popover, .dropdown__popover, .menu': 'menus are lists to scan',
    '.kbd': '18px key caps',
    '.navbar.app-banner': "the banner's 30px tabs, buttons and avatar (Grid J)",
    '.grid-sidebar': "the sidebar's 36px fields and 16px check and radio controls (Grid J)",
    '.pane-bar :is(.button, .toggle-button, .tag, .segment, .close-button, .chip)':
        'pane-bar controls fill the 24px bar edge to edge',
    '.key-value .button': 'the 20px controls inside 23px key/value rows',
};

export const herouiStyleExceptions = {
    'overrides.css .tabs:not(.tabs--secondary) > .tabs__list-container background-color':
        'the segmented list sits in the well; `--default` is the hover tone here',
    'overrides.css .menu-item > svg height': 'HeroUI leaves menu-item glyphs unsized',
    'overrides.css .menu-item > svg color': 'menu glyphs read muted beside their label',
    'overrides.css .chip > svg height': 'HeroUI leaves chip glyphs unsized',
    'overrides.css .tabs__tab > svg height': 'HeroUI leaves tab glyphs unsized',
    'overrides.css .tooltip word-break': 'HeroUI breaks words mid-token (`break-all`)',
    'overrides.css .tooltip.cursor-tooltip translate': 'the cursor tooltip follows the pointer',
    'overrides.css .tooltip.cursor-tooltip transition':
        'motion that trails the cursor reads as lag',
    'overrides.css .tooltip.cursor-tooltip will-change': 'pointer-following moves every frame',
    'overrides.css .tooltip.cursor-tooltip[data-entering="true"], .tooltip.cursor-tooltip[data-exiting="true"] animation':
        'no enter/exit motion for a tooltip that trails the cursor',
    'overrides.css .tooltip.cursor-tooltip[data-exiting] visibility':
        'it vanishes at once rather than lingering where the pointer left',
    'overrides.css .kbd font-family': 'key caps are figures, set in mono',
    'overrides.css .breadcrumbs .breadcrumbs__link:hover, .breadcrumbs .breadcrumbs__link[data-hovered="true"] text-decoration':
        'wayfinding links drop the underline (HeroUI taste rule)',
    'overrides.css .breadcrumbs .breadcrumbs__link[data-current="true"] color':
        'the current crumb reads in ink',
    'overrides.css .modal__dialog--cover.settings-modal min-height':
        "cover's full-height floor would override the sheet's max-height cap",
    'overrides.css .navbar.app-banner color':
        "the banner's graphite ink; the body's light-theme ink would vanish on it",
    'grid-overrides.css .kpi-group.grid-kpis .grid-kpi--results .kpi__header min-height':
        'the label line holds the height of a filter control, so filtering never shifts the grid',
    'grid-overrides.css .kpi-group.grid-kpis .grid-kpi--results .active-filters scrollbar-width':
        'overflowing filter tags scroll sideways without a bar adding height',
    'grid-overrides.css .data-grid.hairline-grid--fixed .table__content table-layout':
        'columns take their width tokens, so the KPI cells above span exact column groups',
    'grid-overrides.css .data-grid.hairline-grid--fixed .table__scroll-container scrollbar-gutter':
        'a short page drops the scrollbar, and the columns would widen by its width',
    'grid-overrides.css .data-grid.hairline-grid :is(.table__column, .table__cell) padding-block':
        'the fixed row height sets the line',
    'grid-overrides.css .data-grid.hairline-grid :is(.table__column, .table__cell) padding-inline':
        "the mock's 12px cell gutter, shared with the KPI cells and sidebar",
    'grid-overrides.css .data-grid.hairline-grid :is(.table__column, .table__cell) border-right':
        'Grid J draws a full hairline grid: every column ruled',
    'grid-overrides.css .data-grid.hairline-grid :is(.table__column, .table__cell) border-bottom':
        'Grid J draws a full hairline grid: every row ruled, the header included',
    'grid-overrides.css .data-grid.hairline-grid :is(.table__column, .table__cell):last-child border-right':
        "the last column closes on the surface's own edge",
    'grid-overrides.css .data-grid.hairline-grid .table__column height':
        "the mock's 40px header row (24px compact)",
    'grid-overrides.css .data-grid.hairline-grid .table__column background-color':
        'headings sit on the content surface, not the secondary pill fill',
    'grid-overrides.css .data-grid.hairline-grid .table__column color':
        'headings read in ink (mock `.gh`), not muted fine print',
    'grid-overrides.css .data-grid.hairline-grid .table__column font-size':
        'headings at the body size (mock 14px), not the stock caption size',
    'grid-overrides.css .data-grid.hairline-grid .table__column::after content':
        'the hairlines divide the header; the stock separator tick would double them',
    'grid-overrides.css .data-grid.hairline-grid .table__body > [role="row"] height':
        "text rows hold the density's height whatever a cell holds",
    'grid-overrides.css .data-grid.hairline-grid--fixed .table__body > [role="row"] height':
        "art rows hold Grid J's 56px (24px compact)",
    'grid-overrides.css .data-grid.hairline-grid .table__body .table__row:is(:hover, [data-hovered="true"]) .table__cell background-color':
        "hover's stock grey matches nothing in the mock; it takes the faint accent tint",
    'grid-overrides.css .data-grid.hairline-grid .table__row[data-selected="true"] .table__cell background-color':
        'HeroUI tints selection at surface/10, too faint for the j/k cursor',
    'grid-overrides.css .data-grid.hairline-grid .table__row[data-selected="true"] .table__cell:first-child box-shadow':
        'the cursor row is marked by a leading bar, not a ring that reads taller',
    'grid-overrides.css .kpi-group.grid-kpis border-bottom':
        'the KPI header is ruled off from the grid header below it',
    'grid-overrides.css .kpi-group.grid-kpis > .kpi padding':
        "KPI cells pad on the grid's 12px cell gutter",
    'grid-overrides.css .kpi-group.grid-kpis > .kpi border-right':
        'KPI cells are ruled on the right like the grid cells under them, so the lines meet',
    'grid-overrides.css .kpi-group.grid-kpis > .kpi:last-child border-right':
        "the last KPI cell closes on the surface's own edge",
    'grid-overrides.css .kpi-group.grid-kpis--wraps border-bottom':
        'figures that wrap onto rows rule each row off themselves',
    'grid-overrides.css .kpi-group.grid-kpis--wraps > .kpi border-bottom':
        'figures that wrap onto rows rule each row off themselves',
    'grid-overrides.css .kpi-group.grid-kpis .kpi__title font-weight':
        'stat labels are regular weight (Grid J), not the stock medium',
    'grid-overrides.css .kpi-group.grid-kpis grid-template-columns':
        "the KPI row lays out on the grid's own column template",
    'grid-overrides.css .kpi-group.grid-kpis .kpi__value font-family':
        'KPI figures are set in the figures face, like every grid number',
    'grid-overrides.css .kpi-group.grid-kpis .kpi__value font-variant-numeric':
        'KPI figures keep tabular digits',
    'grid-overrides.css .grid-sidebar .label font-weight':
        'sidebar group headings are semibold (Grid J `.sh`), not the stock medium',
    'grid-overrides.css .filter-options:is(.checkbox-group, .radio-group) :is([data-slot="checkbox"], [data-slot="radio"]) min-height':
        "Grid J's 32px option rows",
    'grid-overrides.css :is(.sold-cell, .median-cell) > .meter .meter__track height':
        "a cell meter's track is the cell's ground, so it takes the cell's height",
    'mix.css .toggle-button.mix-bar__segment height':
        'a mix segment is a 12px bar, not a 36px button (HeadO)',
    'mix.css .toggle-button.mix-bar__segment padding':
        'a mix segment is a bare swatch; its width is its share',
    'mix.css .toggle-button.mix-bar__segment:is(:hover, [data-hovered="true"], [data-focus-visible="true"]), .toggle-button.mix-bar__segment[data-selected="true"] height':
        'the pointed-at or chosen segment rises to the full line (HeadO)',
    'mix.css .toggle-button.mix-bar__segment:is(:hover, [data-hovered="true"], [data-focus-visible="true"]), .toggle-button.mix-bar__segment[data-selected="true"] box-shadow':
        'the pointed-at or chosen segment is ringed in its own ink (HeadO)',
    'mix.css .mix-bar__track:has(.mix-bar__segment:is(:hover, [data-hovered="true"])) .toggle-button.mix-bar__segment:not(:hover, [data-hovered="true"]), .toggle-button.mix-bar__segment.mix-bar__segment--dim opacity':
        'the other parts recede while one is pointed at or chosen (HeadO)',
    'grid.css :is(.checkbox, .radio)[data-selected="true"] .filter-option color':
        "a chosen sidebar option brightens to ink from the shell's muted option ink",
    'grid.css .grid-main > [data-slot="context-menu-trigger"], .data-grid.hairline-grid--fill min-height':
        'a grid fills the main column and scrolls inside it',
    'screens.css .data-grid.hairline-grid .grid-col--wide display':
        'narrow windows drop low-priority columns',
    'screens.css .data-grid.hairline-grid .grid-col--secondary display':
        'phones drop the columns a 390px grid cannot hold',
};

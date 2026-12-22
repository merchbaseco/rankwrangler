export const SettingsPageHeader = ({
    description,
    title,
}: {
    description: string;
    title: string;
}) => (
    <header className="px-4">
        <h2 className="font-semibold tracking-tight">{title}</h2>
        <p className="text-muted">{description}</p>
    </header>
);

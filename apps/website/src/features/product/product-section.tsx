import type { ReactNode } from 'react';

export const ProductSection = ({
    actions,
    children,
    context,
    title,
}: {
    actions?: ReactNode;
    children: ReactNode;
    context?: ReactNode;
    title: string;
}) => (
    <section aria-label={title} className="product-section">
        <div className="product-section__bar">
            <h2 className="product-section__title">{title}</h2>
            {context ? <span className="product-section__context">{context}</span> : null}
            <span aria-hidden className="flex-1" />
            {actions}
        </div>
        {children}
    </section>
);

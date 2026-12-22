import { useMediaQuery } from '@heroui/react';
import { Sheet } from '@heroui-pro/react';
import { type ReactNode, useCallback, useState } from 'react';
import { focusRow } from './use-row-cursor';

export const DetailSheet = ({
    actions,
    children,
    heading,
    isOpen,
    onOpenChange,
    returnFocus,
}: {
    actions?: ReactNode;
    children: ReactNode;
    heading: string;
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    returnFocus: { readonly attribute: string; readonly id: string };
}) => (
    <Sheet
        isOpen={isOpen}
        onAnimationEnd={open => {
            if (!open) {
                focusRow(returnFocus.attribute, returnFocus.id);
            }
        }}
        onOpenChange={onOpenChange}
        placement="bottom"
    >
        <Sheet.Backdrop>
            <Sheet.Content>
                <Sheet.Dialog>
                    <Sheet.Handle />
                    <Sheet.CloseTrigger />
                    <Sheet.Header>
                        <Sheet.Heading>{heading}</Sheet.Heading>
                    </Sheet.Header>
                    <Sheet.Body>{children}</Sheet.Body>
                    {actions ? <Sheet.Footer>{actions}</Sheet.Footer> : null}
                </Sheet.Dialog>
            </Sheet.Content>
        </Sheet.Backdrop>
    </Sheet>
);

export const useDetailSheet = () => {
    const isPhone = useMediaQuery(phoneQuery, { initializeWithValue: true });
    const [isOpen, setIsOpen] = useState(false);
    const open = useCallback(() => setIsOpen(true), []);
    return { isOpen: isPhone && isOpen, isPhone, onOpenChange: setIsOpen, open };
};

const phoneQuery = '(width < 48rem)';

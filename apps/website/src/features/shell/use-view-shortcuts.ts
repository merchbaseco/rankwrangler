import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { hasCommandModifier, isTypingTarget } from './is-typing-target';
import { views } from './view-tabs-model';

const SEQUENCE_MS = 1000;

export const useViewShortcuts = () => {
    const navigate = useNavigate();
    useEffect(() => {
        let pendingSince = 0;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (hasCommandModifier(event) || isTypingTarget(event.target)) {
                return;
            }
            const key = event.key.toLowerCase();
            if (Date.now() - pendingSince <= SEQUENCE_MS) {
                pendingSince = 0;
                const view = views.find(candidate => candidate.shortcut === key);
                if (view?.href) {
                    event.preventDefault();
                    event.stopPropagation();
                    navigate(view.href);
                }
                return;
            }
            if (key === 'g') {
                event.stopPropagation();
                pendingSince = Date.now();
            }
        };
        // WARNING: capture and stopPropagation keep grid typeahead from taking g or the second key
        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, [navigate]);
};

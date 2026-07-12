import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import UIEventBus from '../EventBus';

/**
 * The parlor's own chrome: the way back out, the inside of a steamer, and the
 * one-line toasts. All of it hangs off UIEventBus —
 *
 *   'cameraZone'     (Camera)  → show/hide the back button
 *   'projectDetail'  (Content) → open the detail sheet for one project
 *   'toast'          (anyone)  → say one line, then stop talking
 *   'backToHall'     (here)    → World walks the camera out
 *
 * The parent #ui div is pointer-events:none once the loading screen is gone, so
 * anything here that wants a click sets pointer-events:auto on itself.
 */

type Detail = { title: string; hook: string; detail: string };

export const BackToHall: React.FC = () => {
    const [zone, setZone] = useState('loading');

    useEffect(() => {
        UIEventBus.on('cameraZone', (key: string) => setZone(key));
        // Opening the sheet should not strand the button mid-fade.
    }, []);

    const away = zone !== 'hall' && zone !== 'loading';

    return (
        <AnimatePresence>
            {away && (
                <motion.button
                    className="back-to-hall"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 16 }}
                    transition={{ duration: 0.35 }}
                    onClick={() => UIEventBus.dispatch('backToHall', {})}
                >
                    ← 返 大堂 · Back to hall <span className="back-esc">Esc</span>
                </motion.button>
            )}
        </AnimatePresence>
    );
};

export const ProjectDetail: React.FC = () => {
    const [detail, setDetail] = useState<Detail | null>(null);

    useEffect(() => {
        UIEventBus.on('projectDetail', (d: Detail) => setDetail(d));
        const onKey = (e: KeyboardEvent) => {
            // Only swallow Escape while the sheet is open — when it is closed,
            // Escape belongs to World, which uses it to walk back to the hall.
            if (e.key === 'Escape') {
                setDetail((cur) => {
                    if (cur) e.stopImmediatePropagation();
                    return null;
                });
            }
        };
        // Capture phase, so the sheet sees Escape before World does.
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, []);

    return (
        <AnimatePresence>
            {detail && (
                <motion.div
                    className="detail-scrim"
                    key="detail-scrim"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    onClick={() => setDetail(null)}
                >
                    {/* No exit on this inner layer: framer-motion 6 waits for
                        every exiting descendant before unmounting, and a nested
                        exit here left the closed sheet in the DOM forever. The
                        scrim's fade covers the whole close anyway. */}
                    <motion.div
                        className="detail-sheet"
                        initial={{ opacity: 0, y: 26, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ duration: 0.3, ease: 'easeOut' }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="detail-steam">蒸籠 · steamed fresh</div>
                        <h2>{detail.title}</h2>
                        <p className="detail-hook">{detail.hook}</p>
                        <p className="detail-body">{detail.detail}</p>
                        <button
                            className="detail-close"
                            onClick={() => setDetail(null)}
                        >
                            蓋返個蓋 · Close ✕
                        </button>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export const Toast: React.FC = () => {
    const [text, setText] = useState<string | null>(null);

    useEffect(() => {
        let timer: number;
        UIEventBus.on('toast', ({ text }: { text: string }) => {
            setText(text);
            window.clearTimeout(timer);
            timer = window.setTimeout(() => setText(null), 2600);
        });
        return () => window.clearTimeout(timer);
    }, []);

    return (
        <AnimatePresence>
            {text && (
                <motion.div
                    className="parlor-toast"
                    key={text}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.3 }}
                >
                    {text}
                </motion.div>
            )}
        </AnimatePresence>
    );
};

const ParlorUI: React.FC = () => (
    <>
        <BackToHall />
        <ProjectDetail />
        <Toast />
    </>
);

export default ParlorUI;

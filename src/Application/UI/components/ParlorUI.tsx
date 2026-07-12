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

    // Every way out goes through here, so the world always hears the door
    // shut — the bao stays frozen exactly as long as the sheet is up.
    const close = () =>
        setDetail((cur) => {
            if (cur) UIEventBus.dispatch('projectDetailClosed', {});
            return null;
        });

    useEffect(() => {
        UIEventBus.on('projectDetail', (d: Detail) => setDetail(d));
        const onKey = (e: KeyboardEvent) => {
            // Only swallow Escape while the sheet is open — when it is closed,
            // Escape belongs to World, which uses it to walk back to the hall.
            if (e.key === 'Escape') {
                setDetail((cur) => {
                    if (cur) {
                        e.stopImmediatePropagation();
                        UIEventBus.dispatch('projectDetailClosed', {});
                    }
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
                    onClick={close}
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
                        <button className="detail-close" onClick={close}>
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

/** One row of the controls / legend tables. */
const Row: React.FC<{ k: string; v: string }> = ({ k, v }) => (
    <div className="onboard-row">
        <span className="onboard-key">{k}</span>
        <span className="onboard-val">{v}</span>
    </div>
);

/**
 * The welcome, in two breaths.
 *
 * First: this is a 3D site, and here is the polite exit to the 2D one for
 * anyone not in the mood. Then: the controls and the floor plan — what the
 * cart, the boards and the pots actually hold. English first (the audience),
 * Traditional Chinese where it matters (the place).
 *
 * `?autostart` skips the whole thing — that flag exists for the headless
 * screenshot rig, and a screenshot cannot click "Enter".
 */
export const Onboarding: React.FC = () => {
    const [step, setStep] = useState(-1); // -1 hidden, 0 notice, 1 guide

    useEffect(() => {
        // On mount, not on 'loadingScreenDone': this component only exists
        // because that event already fired (the whole ParlorUI mounts on it),
        // so subscribing here would be waiting for a train that has left.
        // ?autostart is the screenshot rig; ?from=2d is a visitor stepping
        // over from the 2D site, who has seen a website before and should
        // land straight on the floor.
        const params = new URLSearchParams(window.location.search);
        if (!params.has('autostart') && !params.has('from')) setStep(0);
    }, []);

    return (
        <>
            <AnimatePresence>
                {step >= 0 && (
                    <motion.div
                        className="detail-scrim"
                        key="onboard"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.3 }}
                    >
                        {step === 0 ? (
                            <motion.div
                                className="detail-sheet onboard-sheet"
                                key="step0"
                                initial={{ opacity: 0, y: 24 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.35 }}
                            >
                                <div className="detail-steam">
                                    DIM SUM PARLOR · 點心
                                </div>
                                <h2>This is a 3D website.</h2>
                                <p className="detail-body">
                                    You are standing in a little Cantonese
                                    teahouse — walk around, poke the steamers,
                                    read the boards. 呢度係一間 3D 茶樓.
                                </p>
                                <div className="onboard-actions">
                                    <button
                                        className="onboard-primary"
                                        onClick={() => setStep(1)}
                                    >
                                        Enter the parlor · 入座
                                    </button>
                                    <a
                                        className="onboard-alt"
                                        href="https://jackiectl.github.io"
                                        onClick={(e) => {
                                            e.preventDefault();
                                            UIEventBus.dispatch('leaveTo', {
                                                href: 'https://jackiectl.github.io',
                                            });
                                        }}
                                    >
                                        Rather not? Classic 2D site ↗
                                    </a>
                                </div>
                            </motion.div>
                        ) : (
                            <motion.div
                                className="detail-sheet onboard-sheet onboard-wide"
                                key="step1"
                                initial={{ opacity: 0, y: 24 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.35 }}
                            >
                                <div className="detail-steam">
                                    HOW TO ORDER · 點餐指南
                                </div>
                                <div className="onboard-cols">
                                    <div>
                                        <h3>Controls · 操作</h3>
                                        <Row k="W A S D / ↑↓←→" v="walk · 行走" />
                                        <Row k="Drag" v="look around · 360° 環視" />
                                        <Row k="Scroll" v="zoom in / out · 遠近" />
                                        <Row k="Click" v="anything that lights up · 點發光嘅嘢" />
                                        <Row k="Esc" v="back to the hall · 返大堂" />
                                    </div>
                                    <div>
                                        <h3>The menu · 樓面</h3>
                                        <Row k="點心推車 Cart" v="Projects" />
                                        <Row k="水牌 Menu board" v="About · Skills · Experience" />
                                        <Row k="茶壺 Teapot" v="Contact" />
                                        <Row k="靚湯 Soup pot" v="Publications" />
                                        <Row k="報紙架 Paper rack" v="the 2D site" />
                                        <Row k="麻雀檯 Mahjong table" v="Credits" />
                                        <Row k="蒸籠 Steamer stack" v=".sum(dim=-1)" />
                                    </div>
                                </div>
                                <div className="onboard-actions">
                                    <button
                                        className="onboard-primary"
                                        onClick={() => setStep(-1)}
                                    >
                                        開始 · Start exploring
                                    </button>
                                </div>
                            </motion.div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>

            {/* The guide never really leaves — the ? brings it back. */}
            {step === -1 && (
                <button
                    className="onboard-reopen"
                    title="How to order · 點餐指南"
                    onClick={() => setStep(1)}
                >
                    ?
                </button>
            )}
        </>
    );
};

/**
 * The § bar — the cataloger's-desk idea, translated. Always on screen, one
 * chip per section; the active one is whichever zone the camera is in or
 * flying to. Click = the bao runs there (World does the pathfinding). The
 * right-hand chip is the exit to the 2D site, through the veil.
 */
const SECTIONS: { n: string; label: string; zone: string }[] = [
    { n: '§1', label: 'Hall · 大堂', zone: 'hall' },
    { n: '§2', label: 'Projects · 點心車', zone: 'cart' },
    { n: '§3', label: 'About · 水牌', zone: 'menu' },
    { n: '§4', label: 'Papers · 靚湯', zone: 'counter' },
    { n: '§5', label: 'Contact · 茶壺', zone: 'table' },
    { n: '§6', label: 'Credits · 麻雀', zone: 'mahjong' },
];

export const NavBar: React.FC = () => {
    const [zone, setZone] = useState('hall');

    useEffect(() => {
        UIEventBus.on('cameraZone', (key: string) => setZone(key));
    }, []);

    return (
        <motion.nav
            className="parlor-nav"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
        >
            {SECTIONS.map((s) => (
                <button
                    key={s.zone}
                    className={
                        'parlor-nav-item' + (zone === s.zone ? ' active' : '')
                    }
                    onClick={() =>
                        UIEventBus.dispatch('navSection', { zone: s.zone })
                    }
                >
                    <span className="parlor-nav-n">{s.n}</span>
                    {s.label}
                </button>
            ))}
            <button
                className="parlor-nav-item parlor-nav-exit"
                onClick={() =>
                    UIEventBus.dispatch('leaveTo', {
                        href: 'https://jackiectl.github.io',
                    })
                }
            >
                2D site ↗
            </button>
        </motion.nav>
    );
};

/**
 * The veil — the black breath between the two rooms of this portfolio.
 *
 * Outbound: 'leaveTo' fades it in, then the location changes under cover.
 * Inbound: arriving with ?from=2d starts BLACK and lifts, so stepping out of
 * the 2D site never shows a loading flash. (The 2D site links here with
 * jackiectl.com/?from=2d; ?from also implies autostart in LoadingScreen.)
 */
export const Veil: React.FC = () => {
    const [mode, setMode] = useState<'in' | 'out' | 'none'>(() =>
        new URLSearchParams(window.location.search).has('from') ? 'in' : 'none'
    );

    useEffect(() => {
        UIEventBus.on('leaveTo', ({ href }: { href: string }) => {
            setMode('out');
            window.setTimeout(() => {
                window.location.href = href;
            }, 520);
        });
        // Lift the arrival veil once the first frames are behind it.
        const t = window.setTimeout(() => {
            setMode((m) => (m === 'in' ? 'none' : m));
        }, 900);
        return () => window.clearTimeout(t);
    }, []);

    return <div className={`veil veil-${mode}`} />;
};

const ParlorUI: React.FC = () => (
    <>
        <BackToHall />
        <ProjectDetail />
        <Toast />
        <Onboarding />
        <NavBar />
        <Veil />
    </>
);

export default ParlorUI;

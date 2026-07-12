import React, { useCallback, useEffect, useState } from 'react';
import ReactDOM from 'react-dom';
import profile from '../data/profile.json';
import { APPS, AppDef, CV_URL, Welcome } from './apps';
import Window, { WindowState } from './os/Window';
import './inner.css';

const CASCADE = 34;

/** Shown on boot. Has no desktop icon — it is a greeting, not an app. */
const WELCOME: AppDef = {
    id: 'welcome',
    title: 'Welcome — 歡迎光臨',
    label: 'Welcome',
    icon: APPS[0].icon,
    body: null,
    w: 800,
    h: 560,
};

const ALL = [...APPS, WELCOME];

/** Deep link: /os/#research boots with that window already open instead. */
const bootApp = (): AppDef => {
    const hash = window.location.hash.replace('#', '');
    return APPS.find((a) => a.id === hash) || WELCOME;
};

const Desktop: React.FC = () => {
    const [windows, setWindows] = useState<WindowState[]>([]);
    const [top, setTop] = useState(10);
    const [selected, setSelected] = useState<string | null>(null);
    const [startOpen, setStartOpen] = useState(false);
    const [clock, setClock] = useState(new Date().toLocaleTimeString());

    useEffect(() => {
        const id = setInterval(
            () => setClock(new Date().toLocaleTimeString()),
            1000
        );
        return () => clearInterval(id);
    }, []);

    const open = useCallback(
        (app: AppDef) => {
            setStartOpen(false);
            setWindows((prev) => {
                const existing = prev.find((w) => w.id === app.id);
                const z = top + 1;
                setTop(z);
                if (existing) {
                    return prev.map((w) =>
                        w.id === app.id ? { ...w, minimized: false, z } : w
                    );
                }
                const n = prev.length;
                return [
                    ...prev,
                    {
                        id: app.id,
                        title: app.title,
                        x: 90 + n * CASCADE,
                        y: 60 + n * CASCADE,
                        w: app.w,
                        h: app.h,
                        z,
                        minimized: false,
                        maximized: false,
                    },
                ];
            });
        },
        [top]
    );

    // Boot with one window already up: the deep-linked app, or the greeting.
    useEffect(() => {
        open(bootApp());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const focus = useCallback(
        (id: string) =>
            setWindows((prev) => {
                const z = top + 1;
                setTop(z);
                return prev.map((w) => (w.id === id ? { ...w, z } : w));
            }),
        [top]
    );

    const patch = (id: string, next: Partial<WindowState>) =>
        setWindows((prev) =>
            prev.map((w) => (w.id === id ? { ...w, ...next } : w))
        );

    const close = (id: string) =>
        setWindows((prev) => prev.filter((w) => w.id !== id));

    const taskbarClick = (w: WindowState) => {
        if (w.minimized) {
            patch(w.id, { minimized: false });
            focus(w.id);
        } else {
            patch(w.id, { minimized: true });
        }
    };

    return (
        <div
            className="desktop"
            onMouseDown={() => {
                setSelected(null);
                setStartOpen(false);
            }}
        >
            <div className="icons">
                {APPS.map((app) => {
                    const Icon = app.icon;
                    return (
                        <button
                            key={app.id}
                            className={
                                selected === app.id ? 'icon selected' : 'icon'
                            }
                            onMouseDown={(e) => {
                                e.stopPropagation();
                                setSelected(app.id);
                            }}
                            onDoubleClick={() => open(app)}
                        >
                            <Icon size={52} />
                            <span>{app.label}</span>
                        </button>
                    );
                })}
            </div>

            {windows.map((w) => {
                const app = ALL.find((a) => a.id === w.id)!;
                return (
                    <Window
                        key={w.id}
                        state={w}
                        onFocus={focus}
                        onClose={close}
                        onMinimize={(id) => patch(id, { minimized: true })}
                        onToggleMax={(id) =>
                            patch(id, { maximized: !w.maximized })
                        }
                        onMove={(id, x, y) => patch(id, { x, y })}
                        onResize={(id, width, h) => patch(id, { w: width, h })}
                    >
                        {w.id === 'welcome' ? (
                            <Welcome onClose={() => close('welcome')} />
                        ) : (
                            app.body
                        )}
                    </Window>
                );
            })}

            <div className="hint">
                Double-click an icon. Drag the title bar. This is a real desktop,
                inside a real CRT, inside a browser.
            </div>

            {startOpen && (
                <div className="start-menu" onMouseDown={(e) => e.stopPropagation()}>
                    <div className="start-rail">DSP-OS</div>
                    <div className="start-items">
                        {APPS.map((app) => {
                            const Icon = app.icon;
                            return (
                                <button key={app.id} onClick={() => open(app)}>
                                    <Icon size={28} />
                                    <span>{app.label}</span>
                                </button>
                            );
                        })}
                        <div className="start-sep" />
                        <a href={CV_URL} target="_blank" rel="noreferrer">
                            <button>
                                <span className="glyph">↗</span>
                                <span>Open CV (PDF)</span>
                            </button>
                        </a>
                        <a
                            href={`https://github.com/${profile.identity.github}`}
                            target="_blank"
                            rel="noreferrer"
                        >
                            <button>
                                <span className="glyph">↗</span>
                                <span>GitHub</span>
                            </button>
                        </a>
                    </div>
                </div>
            )}

            <div className="taskbar" onMouseDown={(e) => e.stopPropagation()}>
                <button
                    className={startOpen ? 'start pressed' : 'start'}
                    onClick={() => setStartOpen((s) => !s)}
                >
                    點心 Start
                </button>
                <div className="tasks">
                    {windows.map((w) => (
                        <button
                            key={w.id}
                            className={w.minimized ? '' : 'active'}
                            onClick={() => taskbarClick(w)}
                        >
                            {ALL.find((a) => a.id === w.id)!.label}
                        </button>
                    ))}
                </div>
                <div className="tray">{clock}</div>
            </div>
        </div>
    );
};

ReactDOM.render(<Desktop />, document.getElementById('dsp-root'));

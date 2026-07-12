import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface WindowState {
    id: string;
    title: string;
    x: number;
    y: number;
    w: number;
    h: number;
    z: number;
    minimized: boolean;
    maximized: boolean;
}

interface WindowProps {
    state: WindowState;
    onFocus: (id: string) => void;
    onClose: (id: string) => void;
    onMinimize: (id: string) => void;
    onToggleMax: (id: string) => void;
    onMove: (id: string, x: number, y: number) => void;
    onResize: (id: string, w: number, h: number) => void;
    children: React.ReactNode;
}

const MIN_W = 420;
const MIN_H = 260;

const Window: React.FC<WindowProps> = ({
    state,
    onFocus,
    onClose,
    onMinimize,
    onToggleMax,
    onMove,
    onResize,
    children,
}) => {
    const [drag, setDrag] = useState<{
        mode: 'move' | 'resize';
        dx: number;
        dy: number;
    } | null>(null);
    const stateRef = useRef(state);
    stateRef.current = state;

    const start = (mode: 'move' | 'resize') => (e: React.MouseEvent) => {
        if (state.maximized && mode === 'move') return;
        e.preventDefault();
        onFocus(state.id);
        const s = stateRef.current;
        setDrag({
            mode,
            dx: e.clientX - (mode === 'move' ? s.x : s.w),
            dy: e.clientY - (mode === 'move' ? s.y : s.h),
        });
    };

    const onMouseMove = useCallback(
        (e: MouseEvent) => {
            if (!drag) return;
            const s = stateRef.current;
            if (drag.mode === 'move') {
                onMove(
                    s.id,
                    Math.max(0, e.clientX - drag.dx),
                    Math.max(0, e.clientY - drag.dy)
                );
            } else {
                onResize(
                    s.id,
                    Math.max(MIN_W, e.clientX - drag.dx),
                    Math.max(MIN_H, e.clientY - drag.dy)
                );
            }
        },
        [drag, onMove, onResize]
    );

    useEffect(() => {
        if (!drag) return;
        const stop = () => setDrag(null);
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', stop);
        return () => {
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', stop);
        };
    }, [drag, onMouseMove]);

    if (state.minimized) return null;

    const frame: React.CSSProperties = state.maximized
        ? { left: 0, top: 0, width: '100%', height: 'calc(100% - 56px)' }
        : { left: state.x, top: state.y, width: state.w, height: state.h };

    return (
        <div
            className="win"
            style={{ ...frame, zIndex: state.z }}
            onMouseDown={() => onFocus(state.id)}
        >
            <div className="win-bar" onMouseDown={start('move')}>
                <span className="win-title">{state.title}</span>
                <div className="win-buttons">
                    <button
                        aria-label="Minimize"
                        onClick={() => onMinimize(state.id)}
                    >
                        _
                    </button>
                    <button
                        aria-label="Maximize"
                        onClick={() => onToggleMax(state.id)}
                    >
                        □
                    </button>
                    <button
                        aria-label="Close"
                        className="win-close"
                        onClick={() => onClose(state.id)}
                    >
                        ✕
                    </button>
                </div>
            </div>
            <div className="win-body">{children}</div>
            {!state.maximized && (
                <div className="win-grip" onMouseDown={start('resize')} />
            )}
        </div>
    );
};

export default Window;

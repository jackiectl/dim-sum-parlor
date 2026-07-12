import React, { useCallback, useEffect, useState } from 'react';
import ReactDOM from 'react-dom';
import profile from '../data/profile.json';
import './inner.css';

const CV_URL = 'https://jackiectl.github.io/assets/Tianlang-Chen-CV.pdf';

type SectionId =
    | 'about'
    | 'research'
    | 'publications'
    | 'timeline'
    | 'skills'
    | 'contact';

interface Section {
    id: SectionId;
    label: string;
    zh: string;
}

const SECTIONS: Section[] = [
    { id: 'about', label: 'ABOUT', zh: '關於' },
    { id: 'research', label: 'RESEARCH', zh: '蒸籠' },
    { id: 'publications', label: 'PUBLICATIONS', zh: '靚湯' },
    { id: 'timeline', label: 'TIMELINE', zh: '茶歷' },
    { id: 'skills', label: 'SKILLS', zh: '手藝' },
    { id: 'contact', label: 'CONTACT', zh: '茶壺' },
];

const Prompt: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <p className="prompt">
        <span className="sigil">&gt;</span> {children}
    </p>
);

/** A section header rendered as if the visitor had typed the command. */
const Typed: React.FC<{ cmd: string }> = ({ cmd }) => (
    <p className="typed">
        C:\DIMSUM&gt; <b>{cmd}</b>
    </p>
);

const About: React.FC = () => (
    <>
        <Typed cmd="type ABOUT.TXT" />
        <h2>
            {profile.identity.display}{' '}
            <span className="dim">/ {profile.identity.name_zh}</span>
        </h2>
        <p className="subtitle">
            {profile.identity.role} — {profile.identity.affiliation}
        </p>
        <div className="rule" />
        {profile.bio_long.map((para, i) => (
            <p key={i}>{para}</p>
        ))}
    </>
);

const Research: React.FC = () => (
    <>
        <Typed cmd="dir /RESEARCH" />
        <p className="subtitle">
            {profile.research.length} steamers on this cart.
        </p>
        <div className="rule" />
        {profile.research.map((r) => (
            <div className="entry" key={r.id}>
                <h3>
                    <span className="dim">[{r.id}]</span> {r.title}
                </h3>
                <p className="hook">{r.hook}</p>
                <p>{r.detail}</p>
            </div>
        ))}
        <div className="entry pending">
            <h3>
                <span className="dim">[ + ]</span> {profile.labels.research_more}
            </h3>
        </div>
    </>
);

const Publications: React.FC = () => (
    <>
        <Typed cmd="dir /PUBLICATIONS" />
        <div className="rule" />
        {profile.publications.length === 0 ? (
            <div className="entry pending">
                <h3>{profile.labels.publications_none}</h3>
                <p>
                    The soup is still on the stove. This section stays on the
                    menu.
                </p>
            </div>
        ) : (
            profile.publications.map((p: any, i: number) => (
                <div className="entry" key={i}>
                    <h3>{p.title}</h3>
                    <p>{p.venue}</p>
                </div>
            ))
        )}
    </>
);

const Timeline: React.FC = () => (
    <>
        <Typed cmd="type TIMELINE.LOG" />
        <div className="rule" />
        {profile.timeline.map((t, i) => (
            <div className="row" key={i}>
                <span className="when">{t.when}</span>
                <span className="what">
                    <b>{t.what}</b>
                    {t.detail && <span className="detail">{t.detail}</span>}
                </span>
            </div>
        ))}
        <div className="row pending">
            <span className="when">·</span>
            <span className="what">
                <b>{profile.labels.timeline_more}</b>
            </span>
        </div>
    </>
);

const Skills: React.FC = () => (
    <>
        <Typed cmd="type SKILLS.INI" />
        <div className="rule" />
        {profile.skills.map((group) => (
            <div className="row" key={group.group}>
                <span className="when">{group.group}</span>
                <span className="what">{group.items.join(' · ')}</span>
            </div>
        ))}
    </>
);

const Contact: React.FC = () => (
    <>
        <Typed cmd="run TEAPOT.EXE" />
        <p className="subtitle">
            Lid tipped open — the Cantonese signal for "more hot water, please."
        </p>
        <div className="rule" />
        <Prompt>
            <a href={`mailto:${profile.identity.email}`}>
                {profile.identity.email}
            </a>
        </Prompt>
        {profile.links.map((l) => (
            <Prompt key={l.label}>
                <a href={l.url} rel="noreferrer">
                    {l.label} — {l.url}
                </a>
            </Prompt>
        ))}
        <Prompt>
            <a href={CV_URL} rel="noreferrer">
                Curriculum Vitae (PDF)
            </a>
        </Prompt>
    </>
);

const BODIES: { [key in SectionId]: React.FC } = {
    about: About,
    research: Research,
    publications: Publications,
    timeline: Timeline,
    skills: Skills,
    contact: Contact,
};

/** Deep link support: /os/#research boots straight into that section. */
const sectionFromHash = (): SectionId => {
    const hash = window.location.hash.replace('#', '');
    const match = SECTIONS.find((s) => s.id === hash);
    return match ? match.id : 'about';
};

const App: React.FC = () => {
    const [active, setActive] = useState<SectionId>(sectionFromHash);
    const [clock, setClock] = useState(new Date().toLocaleTimeString());

    useEffect(() => {
        const id = setInterval(
            () => setClock(new Date().toLocaleTimeString()),
            1000
        );
        return () => clearInterval(id);
    }, []);

    useEffect(() => {
        const onHash = () => setActive(sectionFromHash());
        window.addEventListener('hashchange', onHash);
        return () => window.removeEventListener('hashchange', onHash);
    }, []);

    const select = useCallback((id: SectionId) => {
        setActive(id);
        window.history.replaceState(null, '', `#${id}`);
    }, []);

    const onKey = useCallback(
        (e: KeyboardEvent) => {
            const n = parseInt(e.key, 10);
            const step =
                e.key === 'ArrowDown' || e.key === 'ArrowRight'
                    ? 1
                    : e.key === 'ArrowUp' || e.key === 'ArrowLeft'
                    ? -1
                    : 0;

            if (n >= 1 && n <= SECTIONS.length) {
                select(SECTIONS[n - 1].id);
            } else if (step !== 0) {
                const i = SECTIONS.findIndex((s) => s.id === active);
                const next = (i + step + SECTIONS.length) % SECTIONS.length;
                select(SECTIONS[next].id);
            }
        },
        [active, select]
    );

    useEffect(() => {
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onKey]);

    const Body = BODIES[active];

    return (
        <div className="crt">
            <header>
                <span className="brand">{profile.brand.lab}</span>
                <span className="meme">{profile.brand.meme}</span>
                <span className="ver">DSP-OS 1.0</span>
            </header>

            <div className="main">
                <nav>
                    {SECTIONS.map((s, i) => (
                        <button
                            key={s.id}
                            className={s.id === active ? 'active' : ''}
                            onClick={() => select(s.id)}
                        >
                            <span className="key">{i + 1}</span>
                            <span className="label">{s.label}</span>
                            <span className="zh">{s.zh}</span>
                        </button>
                    ))}
                    <div className="nav-hint">
                        <p>1-{SECTIONS.length} / ↑↓ to browse</p>
                    </div>
                </nav>

                <section className="content" key={active}>
                    <Body />
                </section>
            </div>

            <footer>
                <span>
                    C:\DIMSUM&gt; <span className="caret" />
                </span>
                <span>{clock}</span>
            </footer>
        </div>
    );
};

ReactDOM.render(<App />, document.getElementById('dsp-root'));

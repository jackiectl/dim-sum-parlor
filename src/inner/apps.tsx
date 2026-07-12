import React, { useState } from 'react';
import profile from '../data/profile.json';
import {
    ArcadeIcon,
    BooksIcon,
    BriefcaseIcon,
    ComputerIcon,
    DocIcon,
    MailIcon,
    MusicIcon,
    ScrollIcon,
    SoupIcon,
    SportsIcon,
    SteamerIcon,
    TeapotIcon,
} from './os/icons';

export const CV_URL = 'https://jackiectl.github.io/assets/Tianlang-Chen-CV.pdf';

/** Anchors must escape the CRT — the document sets <base target="_parent">. */
const Out: React.FC<{ href: string; children: React.ReactNode }> = ({
    href,
    children,
}) => (
    <a href={href} target="_blank" rel="noreferrer">
        {children}
    </a>
);

/* ------------------------------------------------------------------ showcase */

type PageId =
    | 'home'
    | 'about'
    | 'research'
    | 'experience'
    | 'publications'
    | 'timeline'
    | 'skills';

const PAGES: { id: PageId; label: string; zh: string }[] = [
    { id: 'home', label: 'Home', zh: '入座' },
    { id: 'about', label: 'About', zh: '關於' },
    { id: 'research', label: 'Research', zh: '蒸籠' },
    { id: 'experience', label: 'Experience', zh: '學師' },
    { id: 'publications', label: 'Publications', zh: '靚湯' },
    { id: 'timeline', label: 'Timeline', zh: '茶歷' },
    { id: 'skills', label: 'Skills', zh: '手藝' },
];

const Home: React.FC<{ go: (p: PageId) => void }> = ({ go }) => (
    <>
        <h1>{profile.identity.display}</h1>
        <p className="lede">
            {profile.identity.role} — {profile.identity.affiliation}
        </p>
        <hr />
        <p>{profile.bio}</p>
        <p className="meme">
            <b>{profile.brand.meme}</b> — {profile.brand.gloss}
        </p>
        <div className="btn-row">
            <button onClick={() => go('research')}>
                Open the steamers →
            </button>
            <Out href={CV_URL}>
                <button>Download CV (PDF)</button>
            </Out>
        </div>
    </>
);

const About: React.FC = () => (
    <>
        <h1>About</h1>
        <hr />
        {profile.bio_long.map((para, i) => (
            <p key={i}>{para}</p>
        ))}
    </>
);

const Research: React.FC = () => (
    <>
        <h1>Research</h1>
        <p className="lede">
            {profile.research.length} steamers on this cart.
        </p>
        <hr />
        {profile.research.map((r) => (
            <article key={r.id}>
                <h2>
                    <span className="tag">{r.id}</span> {r.title}
                </h2>
                <p className="hook">{r.hook}</p>
                <p>{r.detail}</p>
            </article>
        ))}
        <article className="pending">
            <h2>
                <span className="tag">+</span> {profile.labels.research_more}
            </h2>
        </article>
    </>
);

const Experience: React.FC = () => (
    <>
        <h1>Experience</h1>
        <p className="lede">Industry work, kept separate from research.</p>
        <hr />
        {profile.experience.map((e) => (
            <article key={e.id}>
                <h2>
                    <span className="tag">{e.id}</span> {e.role}
                </h2>
                <p className="org">
                    {e.org} · {e.when}
                </p>
                <p className="hook">{e.hook}</p>
                <p>{e.detail}</p>
            </article>
        ))}
        <article className="pending">
            <h2>
                <span className="tag">+</span> {profile.labels.experience_more}
            </h2>
        </article>
    </>
);

const Publications: React.FC = () => (
    <>
        <h1>Publications</h1>
        <hr />
        {profile.publications.length === 0 ? (
            <article className="pending">
                <h2>{profile.labels.publications_none}</h2>
                <p>
                    The soup is still on the stove. This section stays on the
                    menu.
                </p>
            </article>
        ) : (
            profile.publications.map((p: any, i: number) => (
                <article key={i}>
                    <h2>{p.title}</h2>
                    <p>{p.venue}</p>
                </article>
            ))
        )}
    </>
);

const Timeline: React.FC = () => (
    <>
        <h1>Timeline</h1>
        <hr />
        {profile.timeline.map((t, i) => (
            <div className="row" key={i}>
                <span className="when">{t.when}</span>
                <span>
                    <b>{t.what}</b>
                    {t.detail && <span className="detail">{t.detail}</span>}
                </span>
            </div>
        ))}
        <div className="row pending">
            <span className="when">·</span>
            <span>
                <b>{profile.labels.timeline_more}</b>
            </span>
        </div>
    </>
);

const Skills: React.FC = () => (
    <>
        <h1>Skills</h1>
        <hr />
        {profile.skills.map((g) => (
            <div className="row" key={g.group}>
                <span className="when">{g.group}</span>
                <span>{g.items.join(' · ')}</span>
            </div>
        ))}
    </>
);

export const Showcase: React.FC<{ initial?: PageId }> = ({
    initial = 'home',
}) => {
    const [page, setPage] = useState<PageId>(initial);
    return (
        <div className="explorer">
            <nav>
                {PAGES.map((p) => (
                    <button
                        key={p.id}
                        className={p.id === page ? 'active' : ''}
                        onClick={() => setPage(p.id)}
                    >
                        <span>{p.label}</span>
                        <span className="zh">{p.zh}</span>
                    </button>
                ))}
            </nav>
            <div className="page">
                {page === 'home' && <Home go={setPage} />}
                {page === 'about' && <About />}
                {page === 'research' && <Research />}
                {page === 'experience' && <Experience />}
                {page === 'publications' && <Publications />}
                {page === 'timeline' && <Timeline />}
                {page === 'skills' && <Skills />}
            </div>
        </div>
    );
};

/* -------------------------------------------------------------------- others */

export const Contact: React.FC = () => (
    <div className="page">
        <h1>Contact</h1>
        <p className="lede">
            Lid tipped open — the Cantonese signal for "more hot water, please."
        </p>
        <hr />
        <ul className="links">
            <li>
                <MailIcon size={32} />
                <Out href={`mailto:${profile.identity.email}`}>
                    {profile.identity.email}
                </Out>
            </li>
            {profile.links.map((l) => (
                <li key={l.label}>
                    <DocIcon size={32} />
                    <Out href={l.url}>
                        {l.label} — {l.url.replace(/^https?:\/\//, '')}
                    </Out>
                </li>
            ))}
            <li>
                <DocIcon size={32} />
                <Out href={`https://github.com/${profile.identity.github}`}>
                    GitHub — github.com/{profile.identity.github}
                </Out>
            </li>
        </ul>
    </div>
);

export const Resume: React.FC = () => (
    <div className="page">
        <h1>Curriculum Vitae</h1>
        <hr />
        <p>
            Three pages, kept in sync with everything in this room — same source
            file.
        </p>
        <div className="btn-row">
            <Out href={CV_URL}>
                <button>Open CV (PDF) ↗</button>
            </Out>
        </div>
    </div>
);

export const ThisComputer: React.FC = () => (
    <div className="page">
        <h1>This Computer</h1>
        <hr />
        <div className="row">
            <span className="when">System</span>
            <span>DSP-OS 1.0 — Dim Sum Parlor Co.</span>
        </div>
        <div className="row">
            <span className="when">Owner</span>
            <span>
                {profile.identity.display} / {profile.identity.name_zh}
            </span>
        </div>
        <div className="row">
            <span className="when">Renderer</span>
            <span>three.js — WebGL, CSS3D screen</span>
        </div>
        <div className="row">
            <span className="when">Content</span>
            <span>
                profile.json — {profile.research.length} research,{' '}
                {profile.publications.length} publications,{' '}
                {profile.timeline.length} timeline entries
            </span>
        </div>
        <div className="row">
            <span className="when">Reduction</span>
            <span>{profile.brand.meme}</span>
        </div>
    </div>
);

export const Credits: React.FC = () => (
    <div className="page">
        <h1>Credits</h1>
        <hr />
        <div className="row">
            <span className="when">Everything here</span>
            <span>{profile.identity.display}</span>
        </div>
        <div className="row">
            <span className="when">3D scene & engine</span>
            <span>
                <Out href="https://github.com/henryjeff/portfolio-website">
                    henryjeff/portfolio-website
                </Out>{' '}
                by Henry Heffernan, used under the MIT License. The room, the
                camera and the CRT are his work.
            </span>
        </div>
        <div className="row">
            <span className="when">Engine skeleton</span>
            <span>
                <Out href="https://threejs-journey.com/">
                    Three.js Journey
                </Out>{' '}
                — Bruno Simon
            </span>
        </div>
        <div className="row">
            <span className="when">DSP-OS</span>
            <span>
                Written from scratch for this room, and rendered from the same
                profile.json that feeds the CV and the 2D site.
            </span>
        </div>
        <div className="row">
            <span className="when">Source</span>
            <span>
                <Out href="https://github.com/jackiectl/dim-sum-parlor">
                    github.com/jackiectl/dim-sum-parlor
                </Out>
            </span>
        </div>
    </div>
);

export const Coursework: React.FC = () => (
    <div className="page">
        <h1>Coursework</h1>
        <hr />
        {profile.coursework.map((c) => (
            <div key={c.school}>
                <h2>{c.school}</h2>
                <p className="lede">{c.when}</p>
                <ul className="courses">
                    {c.items.map((item) => (
                        <li key={item}>{item}</li>
                    ))}
                </ul>
            </div>
        ))}
        <p className="pending">{profile.labels.coursework_more}</p>
    </div>
);

/**
 * A track, behind a door.
 *
 * Nobody asked to be blasted with electronic music by a portfolio site. Clicking
 * the speaker gets you a warning, not a kick drum; the <audio> element only mounts
 * once someone has actually said yes.
 */
const Track: React.FC<{ track: any }> = ({ track }) => {
    const [state, setState] = useState<'idle' | 'asking' | 'playing'>('idle');
    const src = `../audio/music/${track.file}`;

    return (
        <article>
            <h2>{track.title}</h2>
            {track.note && <p className="lede">{track.note}</p>}

            {state === 'idle' && (
                <button className="speaker" onClick={() => setState('asking')}>
                    <span className="horn">🔊</span> Play
                </button>
            )}

            {state === 'asking' && (
                <div className="confirm">
                    <p>
                        <b>Are you sure?</b> This was made in a class about making
                        things loud.
                    </p>
                    <ul>
                        <li>Turn the volume down first. Down a bit more.</li>
                        <li>
                            In public? Headphones. The person next to you did not
                            sign up for this.
                        </li>
                        <li>
                            There is a teapot in the room. It will not save you.
                        </li>
                    </ul>
                    <div className="btn-row">
                        <button onClick={() => setState('playing')}>
                            Yes, play it
                        </button>
                        <button onClick={() => setState('idle')}>
                            On second thought, no
                        </button>
                    </div>
                </div>
            )}

            {state === 'playing' && (
                // Relative to /os/, so it resolves on any host.
                <audio controls autoPlay src={src}>
                    <a href={src}>Download {track.title}</a>
                </audio>
            )}
        </article>
    );
};

export const Music: React.FC = () => (
    <div className="page">
        <h1>Music</h1>
        <p className="lede">{profile.music.course}</p>
        <hr />
        <p>{profile.music.org}</p>
        <p>{profile.music.note}</p>

        {profile.music.tracks.length === 0 ? (
            <article className="pending">
                <h2>{profile.labels.music_none}</h2>
            </article>
        ) : (
            profile.music.tracks.map((t: any) => (
                <Track key={t.file} track={t} />
            ))
        )}
    </div>
);

export const Sports: React.FC = () => (
    <div className="page">
        <h1>Sports</h1>
        <hr />
        {profile.sports.note && <p>{profile.sports.note}</p>}
        {profile.sports.items.length === 0 ? (
            <article className="pending">
                <h2>{profile.labels.sports_none}</h2>
                <p>The icon is on the desktop, so the gap is visible.</p>
            </article>
        ) : (
            profile.sports.items.map((s: any, i: number) => (
                <article key={i}>
                    <h2>{s.title}</h2>
                    <p>{s.detail}</p>
                </article>
            ))
        )}
    </div>
);

/** First thing on the screen. A 3D room is a big ask — offer the plain door out. */
export const Welcome: React.FC<{ onClose: () => void }> = ({ onClose }) => {
    const site = profile.links.find((l) => l.label === 'Website');
    return (
        <div className="page welcome">
            <h1>一盅兩件 · Please be seated</h1>
            <hr />
            <p>
                You are looking at a CRT, in a 3D room, in a browser. Everything
                about {profile.identity.display} is in here — double-click the
                icons, or hit <b>Start</b>.
            </p>
            <p className="lede">
                <b>Not in the mood for a 3D website?</b> Completely fair. The
                same content, as an ordinary page:
            </p>
            <p className="big-link">
                <Out href={site ? site.url : 'https://jackiectl.github.io'}>
                    → {(site ? site.url : 'https://jackiectl.github.io').replace(
                        /^https?:\/\//,
                        ''
                    )}
                </Out>
            </p>
            <div className="btn-row">
                <Out href={site ? site.url : 'https://jackiectl.github.io'}>
                    <button>Take me to the 2D site ↗</button>
                </Out>
                <button onClick={onClose}>Stay in the parlor</button>
            </div>
        </div>
    );
};

export const Arcade: React.FC = () => (
    <div className="page pending-page">
        <h1>點心 Arcade</h1>
        <hr />
        <ArcadeIcon size={96} />
        <h2>敬請期待 · To be continued</h2>
        <p>
            The cabinet is wired up but the cartridge is not written yet. There
            is room in here — that is the point of showing you the empty slot.
        </p>
    </div>
);

/* ------------------------------------------------------------------ registry */

export interface AppDef {
    id: string;
    title: string;
    label: string;
    icon: React.FC<{ size?: number }>;
    body: React.ReactNode;
    w: number;
    h: number;
}

export const APPS: AppDef[] = [
    {
        id: 'showcase',
        title: 'Dim Sum Parlor — Showcase',
        label: 'Showcase',
        icon: SteamerIcon,
        body: <Showcase />,
        w: 1000,
        h: 720,
    },
    {
        id: 'experience',
        title: 'Experience — 學師',
        label: 'Experience',
        icon: BriefcaseIcon,
        body: <Showcase initial="experience" />,
        w: 1000,
        h: 720,
    },
    {
        // Publications gets its own icon even while the list is empty — the empty
        // slot is meant to be visible, not tucked away inside another window.
        id: 'publications',
        title: 'Publications — 靚湯',
        label: 'Publications',
        icon: SoupIcon,
        body: <Showcase initial="publications" />,
        w: 1000,
        h: 720,
    },
    {
        id: 'coursework',
        title: 'Coursework — 功課',
        label: 'Coursework',
        icon: BooksIcon,
        body: <Coursework />,
        w: 880,
        h: 640,
    },
    {
        id: 'music',
        title: 'Music — 音樂',
        label: 'Music',
        icon: MusicIcon,
        body: <Music />,
        w: 880,
        h: 680,
    },
    {
        id: 'sports',
        title: 'Sports — 運動',
        label: 'Sports',
        icon: SportsIcon,
        body: <Sports />,
        w: 760,
        h: 460,
    },
    {
        id: 'contact',
        title: 'Contact — 茶壺',
        label: 'Contact',
        icon: TeapotIcon,
        body: <Contact />,
        w: 820,
        h: 520,
    },
    {
        id: 'resume',
        title: 'Curriculum Vitae',
        label: 'CV.pdf',
        icon: DocIcon,
        body: <Resume />,
        w: 700,
        h: 380,
    },
    {
        id: 'computer',
        title: 'This Computer',
        label: 'This Computer',
        icon: ComputerIcon,
        body: <ThisComputer />,
        w: 860,
        h: 520,
    },
    {
        id: 'credits',
        title: 'Credits',
        label: 'Credits',
        icon: ScrollIcon,
        body: <Credits />,
        w: 900,
        h: 600,
    },
    {
        id: 'arcade',
        title: '點心 Arcade',
        label: 'Arcade',
        icon: ArcadeIcon,
        body: <Arcade />,
        w: 640,
        h: 480,
    },
];

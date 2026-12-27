import './ProjectGrid.css';

interface Project {
  title: string;
  description: string;
  tags: string[];
  liveUrl?: string;
  sourceUrl?: string;
  downloadUrl?: string;
  compareUrl?: string;
  previewImage?: string;
  status?: 'live' | 'wip' | 'soon';
}

const PROJECTS: Project[] = [
  {
    title: 'Memory Card Match',
    description: 'A classic card matching game. Play solo or with up to 4 players. Features multiple difficulty levels, default country flags theme, custom image uploads (persisted via IndexedDB), and procedural sound effects.',
    tags: ['game', 'react', 'indexeddb', 'webaudio'],
    liveUrl: '/apps/memory-card/',
    sourceUrl: 'https://github.com/eddywong888/wwm-lab/tree/main/apps/memory-card',
    previewImage: '/previews/memory-card.jpg?v=2',
    status: 'live',
  },
  {
    title: 'Last Card',
    description: 'An original multiplayer card game for 2-6 players, everyone on their own phone or computer. Create a room, share the code, and fill empty seats with bots. Peer-to-peer over WebRTC, no game server.',
    tags: ['game', 'multiplayer', 'react', 'webrtc'],
    liveUrl: '/apps/last-card/',
    sourceUrl: 'https://github.com/eddywong888/wwm-lab/tree/main/apps/last-card',
    previewImage: '/previews/last-card.jpg?v=2',
    status: 'live',
  },
  {
    title: 'Wing It',
    description: 'A tap-to-flap bird race through a rainforest at dawn, for 2-6 players on their own phones. Pick one of eight birds, share the room code, and fly the same course at the same time. A crash costs two seconds; the first bird through the garland wins. Solo mode and bots included. Peer-to-peer over WebRTC, no game server.',
    tags: ['game', 'multiplayer', 'canvas', 'webrtc'],
    liveUrl: '/apps/wing-it/',
    sourceUrl: 'https://github.com/eddywong888/wwm-lab/tree/main/apps/wing-it',
    previewImage: '/previews/wing-it.jpg?v=1',
    status: 'live',
  },
  {
    title: 'Fishy Facts',
    description: 'A bluffing quiz for 2-8 players, made for 10 to 12 year olds and their families. Everyone gets an odd question and writes a fake answer; then all the fibs are shown mixed up with the real one. Score for finding the fact, and for every player your fib fools. 191 questions in ten topics, each with a one-line explanation. Everyone plays on their own phone. Peer-to-peer over WebRTC, no game server.',
    tags: ['game', 'multiplayer', 'quiz', 'webrtc'],
    liveUrl: '/apps/fishy-facts/',
    sourceUrl: 'https://github.com/eddywong888/wwm-lab/tree/main/apps/fishy-facts',
    previewImage: '/previews/fishy-facts.jpg?v=1',
    status: 'live',
  },
  {
    title: 'Thane War: Shadow of the Horde',
    description:
      'A retro real-time strategy game in the spirit of the 1994 classics. Gather gold and lumber, lay roads, raise farms and barracks, and crush the Gharok Horde. Canvas engine with A* pathfinding, fog of war, minimap, and procedural chiptune sound. Play in the browser, or download the single-file version to play offline.',
    tags: ['game', 'rts', 'canvas', 'webaudio'],
    liveUrl: '/apps/thane-war/',
    downloadUrl: '/downloads/thane-war',
    previewImage: '/previews/thane-war.jpg?v=2',
    status: 'live',
  },
  {
    title: 'Thane War II: Shadow of the Horde HD',
    description:
      'The remastered sequel to Thane War — the same classic RTS rebuilt in HD pixel art: double-resolution sprites, richer terrain, particle effects, and a fully redesigned interface. Play in the browser, or download the single-file version to play offline.',
    tags: ['game', 'rts', 'canvas', 'hd remaster'],
    liveUrl: '/apps/thane-war-2/',
    downloadUrl: '/downloads/thane-war-2',
    previewImage: '/previews/thane-war-2.jpg?v=2',
    status: 'live',
  },
  {
    title: 'Thane War III: Banners of Aldermark',
    description:
      'The third Thane War, rebuilt by Claude Fable 5.2. Every character, building and icon is drawn in code in one heraldic style, armies move in formation and flow through chokepoints, and the Horde now gathers, regroups and attacks as a squad. Play in the browser, download the single-file version, or see how it compares with the first two.',
    tags: ['game', 'rts', 'canvas', 'flow fields'],
    liveUrl: '/apps/thane-war-3/',
    downloadUrl: '/downloads/thane-war-3',
    compareUrl: '/thane-war-compare/',
    previewImage: '/previews/thane-war-3.jpg?v=2',
    status: 'live',
  },
  {
    title: '新大航海1540',
    description:
      'An original Age of Sail role-playing game in Simplified Chinese, set in 1540. Build a trading life across 22 ports from Japan to the Spice Islands: read the monsoon, hire officers, search for ruins and wrecks, and fight fleet battles with the odds shown before you commit. Real coastlines, a real-time 3D sea, and the first chapter of one hero, a shipwright from Yuegang. More chapters and heroes are being written.',
    tags: ['game', 'rpg', 'three.js', 'chinese'],
    liveUrl: '/apps/voyage-1540/',
    status: 'wip',
  },
  {
    title: 'wwm-lab',
    description: 'This site: a personal lab for experiments, games, and ideas. Built with React + Vite, deployed on Cloudflare Pages.',
    tags: ['meta', 'react', 'cloudflare'],
    liveUrl: '#',
    sourceUrl: 'https://github.com/eddywong888/wwm-lab',
    previewImage: '/previews/wwm-lab.jpg?v=2',
    status: 'live',
  },
  {
    title: 'Experiment #1',
    description: 'Testing an idea around SEO + interactivity. Details soon.',
    tags: ['seo', 'experiment'],
    status: 'soon',
  },
];

const ExternalIcon = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d="M3 13L13 3M13 3H7.5M13 3V8.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

const DownloadIcon = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d="M8 2v8M4.5 6.5L8 10l3.5-3.5M3 13h10" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const GithubIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
  </svg>
);

// Live is the normal case, so only the exceptions get a label.
function StatusBadge({ status }: { status: Project['status'] }) {
  if (!status || status === 'live') return null;
  const labels = { wip: 'In progress', soon: 'Coming soon' };
  return <span className="project-card__status">{labels[status]}</span>;
}

function ProjectCard({ project }: { project: Project }) {
  const isSoon = project.status === 'soon';
  return (
    <article className={`project-card ${isSoon ? 'project-card--dim' : ''}`}>
      <div className="project-card__preview">
        {project.previewImage ? (
          <img src={project.previewImage} alt="" loading="lazy" width={1800} height={1125} />
        ) : (
          <span className="project-card__blank">{isSoon ? 'Not built yet' : 'Picture to come'}</span>
        )}
      </div>
      <header className="project-card__header">
        <h3 className="project-card__title">{project.title}</h3>
        <StatusBadge status={project.status} />
      </header>

      <p className="project-card__desc">{project.description}</p>

      <div className="project-card__tags">
        {project.tags.map(tag => (
          <span key={tag} className="project-card__tag">{tag}</span>
        ))}
      </div>

      {!isSoon && (
        <div className="project-card__links">
          {project.liveUrl && (
            <a href={project.liveUrl} className="project-card__link project-card__link--main" target="_blank" rel="noopener noreferrer">
              <ExternalIcon />
              <span>Open</span>
            </a>
          )}
          {project.sourceUrl && (
            <a href={project.sourceUrl} className="project-card__link" target="_blank" rel="noopener noreferrer">
              <GithubIcon />
              <span>Source</span>
            </a>
          )}
          {project.compareUrl && (
            <a href={project.compareUrl} className="project-card__link" target="_blank" rel="noopener noreferrer">
              <ExternalIcon />
              <span>Compare</span>
            </a>
          )}
          {project.downloadUrl && (
            <a href={project.downloadUrl} className="project-card__link" download>
              <DownloadIcon />
              <span>Download</span>
            </a>
          )}
        </div>
      )}
    </article>
  );
}

export default function ProjectGrid() {
  return (
    <section id="projects" className="projects" aria-label="Lab Experiments">
      <div className="container">
        <header className="projects__header">
          <h2 className="section-heading">Lab experiments</h2>
          <p className="section-sub">Small things I build, ship, and learn from.</p>
        </header>

        <div className="projects__grid">
          {PROJECTS.map(p => (
            <ProjectCard key={p.title} project={p} />
          ))}
        </div>
      </div>
    </section>
  );
}

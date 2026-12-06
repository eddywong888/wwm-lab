import './EduSection.css';

interface EduCard {
  title: string;
  description: string;
  tags: string[];
  liveUrl?: string;
  status?: 'live' | 'wip' | 'soon';
}

const EDU_CARDS: EduCard[] = [
  {
    title: 'WWM Edu: Standard 4 Math, English & Chinese',
    description:
      'Daily Mathematics, English, and Chinese practice for Malaysian KSSR Standard 4. Includes procedural maths, curated language questions, bilingual guidance, standard and advanced tiers, mistake review, and weak-area practice.',
    tags: ['education', 'kssr', 'three subjects'],
    liveUrl: '/apps/wwm-edu/',
    status: 'live',
  },
  {
    title: 'WWM Edu: Standard 5 Math, English & Chinese',
    description:
      'Daily practice for Malaysian KSSR Standard 5, laid out like a school exercise book: squared paper for maths, ruled lines for English and 田字格 for Chinese, marked in red ink. Year 5 maths to 1,000,000 is generated fresh every time, with new English and Chinese question banks, a daily page, test papers and writing practice.',
    tags: ['education', 'kssr', 'three subjects'],
    liveUrl: '/apps/wwm-edu-5/',
    status: 'live',
  },
];

const ExternalIcon = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M3 13L13 3M13 3H7.5M13 3V8.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

function EduCardView({ card }: { card: EduCard }) {
  const isSoon = card.status === 'soon';
  return (
    <article className="edu-card">
      <h3 className="edu-card__title">{card.title}</h3>
      <p className="edu-card__desc">{card.description}</p>
      <div className="project-card__tags">
        {card.tags.map((tag) => (
          <span key={tag} className="project-card__tag">{tag}</span>
        ))}
      </div>
      {isSoon ? (
        <p className="project-card__status">Coming soon</p>
      ) : (
        card.liveUrl && (
          <a href={card.liveUrl} className="btn edu-card__open" target="_blank" rel="noopener noreferrer">
            Start practising
            <ExternalIcon />
          </a>
        )
      )}
    </article>
  );
}

export default function EduSection() {
  return (
    <section id="education" className="edu-section" aria-label="Education Lab">
      <div className="container edu-section__inner">
        <header className="edu-section__header">
          <h2 className="section-heading">Education lab</h2>
          <p className="section-sub">Practice exercises for primary school, built the same way as the games: small, fun, and always improving.</p>
        </header>

        <div className="edu-section__grid">
          {EDU_CARDS.map((card) => (
            <EduCardView key={card.title} card={card} />
          ))}
        </div>
      </div>
    </section>
  );
}

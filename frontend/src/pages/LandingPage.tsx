import { AdvancedImage, lazyload, placeholder, responsive } from '@cloudinary/react';
import { fill } from '@cloudinary/url-gen/actions/resize';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { cld } from '../cloudinary/config';
import './LandingPage.css';

type Theme = 'light' | 'dark';

interface TeamMember {
  name: string;
  role: string;
  bio: string;
  imageCandidates: string[];
}

interface Plan {
  name: string;
  price: string;
  description: string;
  highlights: string[];
  featured?: boolean;
}

const TEAM: TeamMember[] = [
  {
    name: 'Ava Liang',
    role: 'Product Design Lead',
    bio: 'Builds emotionally resonant interfaces for memory recall journeys.',
    imageCandidates: [
      'https://images.unsplash.com/photo-1581579188871-45ea61f2a527?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1519699047748-de8e457a634e?auto=format&fit=crop&w=1200&q=80',
    ],
  },
  {
    name: 'Noah Patel',
    role: 'AI Systems Engineer',
    bio: 'Shapes world-generation prompts and retrieval logic for realism.',
    imageCandidates: [
      'https://images.unsplash.com/photo-1506277886164-e25aa3f4ef7f?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1573496546038-82f9c39f6365?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1521119989659-a83eee488004?auto=format&fit=crop&w=1200&q=80',
    ],
  },
  {
    name: 'Sasha Reyes',
    role: 'Experience Researcher',
    bio: 'Translates caregiver insights into meaningful product moments.',
    imageCandidates: [
      'https://images.unsplash.com/photo-1526510747491-58f928ec870f?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1504196606672-aef5c9cefc92?auto=format&fit=crop&w=1200&q=80',
    ],
  },
];

const STORY_STEPS = [
  {
    title: 'A Memory Starts To Fade',
    subtitle: 'Patient moment',
    description:
      'An older adult struggles to place details and names. Memory Quest captures voice and text with empathy-first prompts.',
    imageCandidates: [
      'https://images.unsplash.com/photo-1581579438747-1dc8d17bbce4?auto=format&fit=crop&w=1600&q=80',
      'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1600&q=80',
      'https://images.unsplash.com/photo-1608889175484-50fda505fb52?auto=format&fit=crop&w=1600&q=80',
    ],
    bts: ['Voice + typed capture', 'Emotion signals detected'],
  },
  {
    title: 'Cloudinary Turns Inputs Into Visual Context',
    subtitle: 'Asset intelligence',
    description:
      'Photos are delivered and transformed with optimized formats, responsive sizes, and quality controls to keep experiences fast.',
    imageCandidates: [
      'https://images.unsplash.com/photo-1516728778615-2d590ea1856b?auto=format&fit=crop&w=1600&q=80',
      'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&w=1600&q=80',
      'https://images.unsplash.com/photo-1494774157365-9e04c6720e47?auto=format&fit=crop&w=1600&q=80',
    ],
    bts: ['Auto format + quality', 'Responsive delivery + lazy loading'],
  },
  {
    title: 'Orchestration Builds the Memory World',
    subtitle: 'Behind the scenes',
    description:
      'The backend pipeline combines transcript, image context, and world generation prompts, then returns a personalized memory scene.',
    imageCandidates: [
      'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=1600&q=80',
      'https://images.unsplash.com/photo-1516880711640-ef7db81be3e1?auto=format&fit=crop&w=1600&q=80',
      'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=1600&q=80',
    ],
    bts: ['Prompt orchestration', 'World reconstruction metadata'],
  },
  {
    title: 'Family Reconnects Through Shared Stories',
    subtitle: 'Impact outcome',
    description:
      'Caregivers and loved ones revisit meaningful moments together with a richer emotional bridge.',
    imageCandidates: [
      'https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=1600&q=80',
      'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1600&q=80',
      'https://images.unsplash.com/photo-1582719471384-894fbb16e074?auto=format&fit=crop&w=1600&q=80',
    ],
    bts: ['Collaborative reflections', 'Journal + recall continuity'],
  },
] as const;

const PLANS: Plan[] = [
  {
    name: 'Starter',
    price: '$0',
    description: 'Try Memory Quest with core reconstruction features.',
    highlights: ['3 memory worlds / month', 'Basic journal export', 'Community support'],
  },
  {
    name: 'Plus',
    price: '$19',
    description: 'For families preserving stories at a deeper level.',
    highlights: ['Unlimited memory worlds', 'Caregiver dashboard', 'Priority generation speed'],
    featured: true,
  },
  {
    name: 'Care Pro',
    price: '$49',
    description: 'For clinics and organizations supporting many families.',
    highlights: ['Multi-user care teams', 'Secure session logs', 'Dedicated onboarding'],
  },
];

function getInitialTheme(): Theme {
  const savedTheme = localStorage.getItem('mq-theme');
  if (savedTheme === 'light' || savedTheme === 'dark') {
    return savedTheme;
  }

  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function cloudinaryFetchUrl(url: string, width: number, height: number): string {
  return `https://res.cloudinary.com/demo/image/fetch/f_auto,q_auto,c_fill,g_auto,w_${width},h_${height}/${url}`;
}

function cloudinaryImageWithFallback(url: string, width: number, height: number) {
  return {
    cloudinaryUrl: cloudinaryFetchUrl(url, width, height),
    fallbackUrl: url,
  };
}

export default function LandingPage() {
  const [theme, setTheme] = useState<Theme>(() => getInitialTheme());
  const nextThemeLabel = useMemo(() => (theme === 'dark' ? 'Light' : 'Dark'), [theme]);
  const heroFallback = 'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_1400,c_fill,g_auto/samples/people/boy-snow-hoodie';

  const heroImage = useMemo(() => {
    if (!cld) return null;
    return cld
      .image('samples/people/boy-snow-hoodie')
      .format('auto')
      .quality('auto')
      .resize(fill().width(1200).height(760).gravity('auto'));
  }, []);

  const themedStoryImages = useMemo(
    () =>
      STORY_STEPS.map((step) => ({
        ...step,
        ...cloudinaryImageWithFallback(pickRandom([...step.imageCandidates]), 1100, 720),
      })),
    []
  );

  const themedTeamImages = useMemo(
    () =>
      TEAM.map((member) => ({
        ...member,
        ...cloudinaryImageWithFallback(pickRandom([...member.imageCandidates]), 700, 700),
      })),
    []
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('mq-theme', theme);
  }, [theme]);

  useEffect(() => {
    const elements = Array.from(document.querySelectorAll<HTMLElement>('.reveal'));
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('revealed');
          }
        });
      },
      { threshold: 0.15 }
    );

    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="landing-page">
      <div className="bg-orb orb-1" />
      <div className="bg-orb orb-2" />
      <div className="bg-grid" />
      <header className="landing-header">
        <div className="brand-row">
          <p className="brand-name">
            <span className="brand-mark">MQ</span> Memory Quest
          </p>
          <button
            type="button"
            className="theme-toggle"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            Switch to {nextThemeLabel} Mode
          </button>
        </div>
        <nav className="top-nav">
          <a href="#about">About</a>
          <a href="#how-it-works">How it works</a>
          <a href="#team">Team</a>
          <a href="#pricing">Pricing</a>
          <Link to="/record">Try it now</Link>
        </nav>
      </header>

      <section className="hero reveal">
        <div className="hero-content">
          <p className="tagline">Cognitive AI Story Engine</p>
          <h1>Turn memories into cinematic worlds you can feel.</h1>
          <p className="hero-description">
            Memory Quest fuses voice intelligence, visual context, and emotional cues into
            immersive remembrance spaces designed for families, caregivers, and human connection.
          </p>
          <div className="hero-kpis">
            <div>
              <strong>2 min</strong>
              <span>Average setup</span>
            </div>
            <div>
              <strong>96%</strong>
              <span>Session completion</span>
            </div>
            <div>
              <strong>24/7</strong>
              <span>Care access</span>
            </div>
          </div>
          <div className="hero-actions">
            <Link to="/record" className="primary-cta">
              Start Your Memory World
            </Link>
            <a href="#how-it-works" className="secondary-cta">
              See the Flow
            </a>
          </div>
        </div>
        <div className="hero-art">
          {heroImage ? (
            <AdvancedImage
              cldImg={heroImage}
              alt="Futuristic memory visualization"
              plugins={[lazyload(), responsive(), placeholder()]}
            />
          ) : (
            <img src={heroFallback} alt="Futuristic memory visualization" />
          )}
          <div className="hero-art-badge">Neural Recall Layer Active</div>
        </div>
      </section>

      <section id="about" className="content-section reveal">
        <h2>About Memory Quest</h2>
        <p>
          We combine conversational AI, visual generation, and emotionally aware interaction design
          to help users capture memories that matter. The experience supports caregivers, families,
          and anyone preserving personal history in a human-first way.
        </p>
      </section>

      <section id="how-it-works" className="content-section reveal">
        <h2>How It Works</h2>
        <div className="card-grid">
          <article className="info-card">
            <h3>1. Capture</h3>
            <p>Speak or type a memory and attach an old photo for richer context.</p>
          </article>
          <article className="info-card">
            <h3>2. Generate</h3>
            <p>Our orchestration pipeline converts details into a personalized world blueprint.</p>
          </article>
          <article className="info-card">
            <h3>3. Relive</h3>
            <p>Open your memory world, journal reflections, and share with trusted caregivers.</p>
          </article>
        </div>
      </section>

      <section id="storyboard" className="content-section reveal storyboard">
        <h2>Scroll Storyboard: From Fading Memory To Shared Recall</h2>
        <p>
          This section showcases impactful Cloudinary usage: optimized media delivery, responsive
          rendering, and smooth motion that supports emotional storytelling.
        </p>
        <div className="story-list">
          {themedStoryImages.map((step) => {
            return (
              <article className="story-item" key={step.title}>
                <div className="story-item-image">
                  <img
                    src={step.cloudinaryUrl}
                    alt={step.title}
                    loading="lazy"
                    onError={(event) => {
                      event.currentTarget.src = step.fallbackUrl;
                    }}
                  />
                </div>
                <div className="story-item-text">
                  <p className="story-subtitle">{step.subtitle}</p>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                  <ul>
                    {step.bts.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section id="team" className="content-section reveal">
        <h2>Team</h2>
        <div className="team-grid">
          {themedTeamImages.map((member) => (
            <article className="team-card" key={member.name}>
              <img
                src={member.cloudinaryUrl}
                alt={member.name}
                loading="lazy"
                onError={(event) => {
                  event.currentTarget.src = member.fallbackUrl;
                }}
              />
              <h3>{member.name}</h3>
              <p className="team-role">{member.role}</p>
              <p>{member.bio}</p>
            </article>
          ))}
        </div>
      </section>
      

      <section id="pricing" className="content-section reveal">
        <h2>Pricing</h2>
        <div className="pricing-grid">
          {PLANS.map((plan) => (
            <article className={`pricing-card ${plan.featured ? 'featured' : ''}`} key={plan.name}>
              <h3>{plan.name}</h3>
              <p className="plan-price">{plan.price}</p>
              <p>{plan.description}</p>
              <ul>
                {plan.highlights.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="final-cta reveal">
        <h2>Ready to turn stories into living memory spaces?</h2>
        <p>Launch your first memory reconstruction in under two minutes.</p>
        <Link to="/record" className="primary-cta">
          Build With Memory Quest
        </Link>
      </section>
    </div>
  );
}

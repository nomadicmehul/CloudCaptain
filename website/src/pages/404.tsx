import type {JSX} from 'react';
import React from 'react';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {useLocation} from '@docusaurus/router';
import styles from './404.module.css';

/**
 * Custom 404 page ("Lost at Sea").
 *
 * Rendering note: `src/pages/404.tsx` registers the literal `/404` route,
 * which production static hosting serves as `build/404.html` for unknown
 * URLs. Docusaurus's client-side catch-all route (`*`) instead loads
 * `@theme/NotFound` — the dev server and SPA navigation use that path —
 * so `src/theme/NotFound/index.tsx` re-exports this component to make the
 * custom design render in every context.
 */

type LearningPath = {
  to: string;
  icon: string;
  title: string;
  description: string;
  accentClass: string;
};

/* Verified against curriculum/manifest.json + curriculum/paths/*.md */
const learningPaths: LearningPath[] = [
  {
    to: '/learn/paths/devops',
    icon: '🚀',
    title: 'DevOps Engineer',
    description: 'Linux to GitOps-driven platforms — the default route.',
    accentClass: styles.accentDevops,
  },
  {
    to: '/learn/paths/sre',
    icon: '📈',
    title: 'Site Reliability Engineer',
    description: 'SLOs, alerts, observability and incident response.',
    accentClass: styles.accentSre,
  },
  {
    to: '/learn/paths/devsecops',
    icon: '🔐',
    title: 'DevSecOps Engineer',
    description: 'Secrets, policy and a signed, attested supply chain.',
    accentClass: styles.accentDevsecops,
  },
  {
    to: '/learn/paths/aiops',
    icon: '🤖',
    title: 'AIOps Engineer',
    description: 'Safe agents for Kubernetes: tools, guardrails, evals.',
    accentClass: styles.accentAiops,
  },
  {
    to: '/learn/paths/ai-platform',
    icon: '🧠',
    title: 'AI Platform Engineer',
    description: 'GPU scheduling, model serving and AI gateways.',
    accentClass: styles.accentAiPlatform,
  },
];

const referenceDestinations = [
  {to: '/docs/', icon: '📚', title: 'Reference Docs'},
  {to: '/docs/tools/docker', icon: '🐳', title: 'Docker'},
  {to: '/docs/tools/kubernetes', icon: '☸️', title: 'Kubernetes'},
  {to: '/docs/tools/terraform', icon: '🏗️', title: 'Terraform'},
  {to: '/docs/cloud/aws', icon: '☁️', title: 'AWS'},
  {to: '/career-paths', icon: '🎯', title: 'Career Paths'},
];

/* Decorative compass rose. Pure inline SVG — no external assets. */
function CompassRose(): JSX.Element {
  const center = 240;
  const ticks = Array.from({length: 72}, (_, i) => {
    const angle = (i * 5 * Math.PI) / 180;
    const major = i % 6 === 0;
    const inner = major ? 196 : 208;
    const outer = 222;
    return {
      key: i,
      x1: center + inner * Math.cos(angle),
      y1: center + inner * Math.sin(angle),
      x2: center + outer * Math.cos(angle),
      y2: center + outer * Math.sin(angle),
      major,
    };
  });
  return (
    <svg
      className={styles.compass}
      viewBox="0 0 480 480"
      aria-hidden="true"
      focusable="false">
      <defs>
        <linearGradient id="cc-compass-needle" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fb7185" />
          <stop offset="100%" stopColor="#f43f5e" />
        </linearGradient>
      </defs>
      <circle cx={center} cy={center} r="228" fill="none" stroke="rgba(56,189,248,0.4)" strokeWidth="1.5" />
      <circle cx={center} cy={center} r="188" fill="none" stroke="rgba(56,189,248,0.16)" strokeWidth="1" />
      <circle
        cx={center}
        cy={center}
        r="128"
        fill="none"
        stroke="rgba(56,189,248,0.14)"
        strokeWidth="1"
        strokeDasharray="3 7"
      />
      {ticks.map((t) => (
        <line
          key={t.key}
          x1={t.x1}
          y1={t.y1}
          x2={t.x2}
          y2={t.y2}
          stroke={t.major ? 'rgba(56,189,248,0.6)' : 'rgba(56,189,248,0.24)'}
          strokeWidth={t.major ? 2 : 1}
        />
      ))}
      {/* Crosshair bearings */}
      <line x1={center} y1="36" x2={center} y2="444" stroke="rgba(56,189,248,0.1)" strokeWidth="1" />
      <line x1="36" y1={center} x2="444" y2={center} stroke="rgba(56,189,248,0.1)" strokeWidth="1" />
      {/* Cardinal star points */}
      <polygon points="240,44 254,226 240,208 226,226" fill="rgba(56,189,248,0.42)" />
      <polygon points="240,436 254,254 240,272 226,254" fill="rgba(56,189,248,0.18)" />
      <polygon points="44,240 226,254 208,240 226,226" fill="rgba(6,182,212,0.24)" />
      <polygon points="436,240 254,226 272,240 254,254" fill="rgba(6,182,212,0.24)" />
      {/* Swaying needle — knocked off course */}
      <g className={styles.compassNeedle}>
        <polygon points="240,104 255,240 240,224 225,240" fill="url(#cc-compass-needle)" opacity="0.95" />
        <polygon points="240,376 255,240 240,256 225,240" fill="rgba(226,232,240,0.7)" />
      </g>
      {/* Medallion */}
      <circle cx={center} cy={center} r="36" fill="#0a1628" stroke="#38bdf8" strokeWidth="2" />
      <text
        x={center}
        y={center + 7}
        textAnchor="middle"
        fill="#7dd3fc"
        fontSize="21"
        fontWeight="700"
        fontFamily="'JetBrains Mono', monospace">
        404
      </text>
      <text x={center} y="74" textAnchor="middle" fill="#38bdf8" fontSize="19" fontWeight="700" fontFamily="'JetBrains Mono', monospace">N</text>
      <text x="406" y="247" textAnchor="middle" fill="rgba(56,189,248,0.75)" fontSize="17" fontWeight="700" fontFamily="'JetBrains Mono', monospace">E</text>
      <text x={center} y="420" textAnchor="middle" fill="rgba(56,189,248,0.6)" fontSize="17" fontWeight="700" fontFamily="'JetBrains Mono', monospace">S</text>
      <text x="74" y="247" textAnchor="middle" fill="rgba(56,189,248,0.75)" fontSize="17" fontWeight="700" fontFamily="'JetBrains Mono', monospace">W</text>
    </svg>
  );
}

export default function NotFound(): JSX.Element {
  const {pathname} = useLocation();
  const requestedPath = pathname && pathname !== '/404' ? pathname : '/requested/page';

  return (
    <Layout title="404 — Lost at Sea" description="Page not found. Chart a new course with CloudCaptain.">
      <main className={styles.page}>
        <section className={styles.hero} aria-labelledby="not-found-title">
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <p className={`${styles.eyebrow} ${styles.rise}`}>
                <span className={styles.eyebrowDot} aria-hidden="true" />
                404 · Page not found
              </p>
              <h1 id="not-found-title" className={styles.title}>
                Lost at Sea
              </h1>
              <p className={styles.lead}>
                The page you&rsquo;re looking for isn&rsquo;t on this chart — it may
                have moved, or the link drifted off course.
              </p>
              <div className={styles.ctaRow}>
                <Link className={styles.primaryCta} to="/">
                  <span aria-hidden="true">🏠</span> Back to Home
                </Link>
                <Link className={styles.secondaryCta} to="/learn">
                  <span aria-hidden="true">🧭</span> Explore Learning Paths
                </Link>
              </div>
            </div>

            <div className={styles.visual}>
              <CompassRose />
              <div
                className={styles.terminal}
                role="img"
                aria-label={`Terminal output: cd ${requestedPath} failed with exit code 404, page not found.`}>
                <div className={styles.terminalHeader} aria-hidden="true">
                  <span className={`${styles.terminalDot} ${styles.terminalDotRed}`} />
                  <span className={`${styles.terminalDot} ${styles.terminalDotYellow}`} />
                  <span className={`${styles.terminalDot} ${styles.terminalDotGreen}`} />
                  <span className={styles.terminalTitle}>cloudcaptain ~ navigation</span>
                </div>
                <div className={styles.terminalBody} aria-hidden="true">
                  <div>
                    <span className={styles.prompt}>$ </span>
                    <span className={styles.command}>cd {requestedPath}</span>
                  </div>
                  <div className={styles.errorLine}>
                    bash: cd: {requestedPath}: No such file or directory
                  </div>
                  <div>
                    <span className={styles.prompt}>$ </span>
                    <span className={styles.command}>cloudcaptain rescue --to-home</span>{' '}
                    <span className={styles.cursor}>|</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="learning-paths-title">
          <div className={styles.sectionHeader}>
            <h2 id="learning-paths-title" className={styles.sectionTitle}>
              Find your way back
            </h2>
            <p className={styles.sectionLead}>
              Five guided routes through the curriculum — Build it, Use it, Ship it.
            </p>
          </div>
          <nav aria-label="Learning paths">
            <ul className={styles.pathGrid}>
              {learningPaths.map((path) => (
                <li key={path.to}>
                  <Link to={path.to} className={`${styles.pathCard} ${path.accentClass}`}>
                    <span className={styles.pathIcon} aria-hidden="true">
                      {path.icon}
                    </span>
                    <span className={styles.pathCardTitle}>{path.title}</span>
                    <span className={styles.pathCardDesc}>{path.description}</span>
                    <span className={styles.pathCardCta}>
                      Start the path <span className={styles.arrow} aria-hidden="true">→</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Reference documentation and career paths">
            <ul className={styles.refRow}>
              {referenceDestinations.map((dest) => (
                <li key={dest.to}>
                  <Link to={dest.to} className={styles.refPill}>
                    <span aria-hidden="true">{dest.icon}</span> {dest.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </section>

        <p className={styles.footnote}>
          Reached this page from a link on cloudcaptain.io?{' '}
          <Link
            className={styles.textLink}
            to="https://github.com/nomadicmehul/CloudCaptain/issues/new?template=bug_report.yml">
            Report a broken link
          </Link>{' '}
          and we&rsquo;ll fix the chart.
        </p>
      </main>
    </Layout>
  );
}

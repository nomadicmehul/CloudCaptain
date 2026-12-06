import React from 'react';
import Link from '@docusaurus/Link';
import curriculumJson from '@site/src/data/generated/curriculum.json';
import styles from './Glossary.module.css';

type GlossaryEntry = {
  lessonId: string;
  lessonTitle: string;
  route: string;
  misconception: string;
  definition: string;
};

type GlossaryTerm = {
  term: string;
  key: string;
  entries: GlossaryEntry[];
};

const terms = ((curriculumJson as {glossary?: GlossaryTerm[]}).glossary ?? []) as GlossaryTerm[];

function slug(key: string): string {
  return key.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'term';
}

function uniqueIds(keys: string[]): Map<string, string> {
  const seen = new Map<string, number>();
  const ids = new Map<string, string>();
  for (const key of keys) {
    const base = slug(key);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    ids.set(key, n === 1 ? base : `${base}-${n}`);
  }
  return ids;
}

export default function Glossary(): React.JSX.Element {
  const ids = uniqueIds(terms.map((t) => t.key));
  const letters = [...new Set(terms.map((t) => t.key.charAt(0).toUpperCase()))];
  return (
    <div className={styles.glossary}>
      <p className={styles.count}>
        {terms.length} terms · {terms.filter((t) => t.entries.length > 1).length} defined in more than one lesson
      </p>
      <nav className={styles.letters} aria-label="Jump to letter">
        {letters.map((l) => (
          <a key={l} href={`#letter-${l.toLowerCase()}`}>
            {l}
          </a>
        ))}
      </nav>
      {letters.map((l) => (
        <section key={l} id={`letter-${l.toLowerCase()}`}>
          <h2>{l}</h2>
          {terms
            .filter((t) => t.key.charAt(0).toUpperCase() === l)
            .map((t) => (
              <div key={t.key} id={ids.get(t.key)} className={styles.term}>
                <h3>
                  {t.term}
                  {t.entries.length > 1 && <span className={styles.badge}>{t.entries.length} definitions</span>}
                </h3>
                {t.entries.map((e) => (
                  <div key={`${e.lessonId}-${e.definition}`} className={styles.entry}>
                    <p className={styles.definition}>{e.definition}</p>
                    {e.misconception && (
                      <p className={styles.misconception}>
                        <strong>Common misconception:</strong> {e.misconception}
                      </p>
                    )}
                    <p className={styles.source}>
                      From <Link to={e.route}>{e.lessonTitle}</Link>
                    </p>
                  </div>
                ))}
              </div>
            ))}
        </section>
      ))}
    </div>
  );
}

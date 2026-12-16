import type { JSX } from 'react';
import React from 'react';
import styles from './styles.module.css';
import {formatDuration} from '../Curriculum/duration';

type Props = {
  progress: number; // 0..1
  currentSection: number;
  totalSections: number;
  readingTimeLeft: number;
  focus: boolean;
  railOpen: boolean;
  onToggleFocus: () => void;
  onToggleRail: () => void;
  onDisable: () => void;
  onHelp: () => void;
  lesson?: {type: string; minutes: number; phaseNumber: string; phaseTitle: string};
};

export default function BridgeTelemetry({
  progress,
  currentSection,
  totalSections,
  readingTimeLeft,
  focus,
  railOpen,
  onToggleFocus,
  onToggleRail,
  onDisable,
  onHelp,
  lesson,
}: Props): JSX.Element {
  const pct = Math.round(progress * 100);
  const sectionLabel =
    totalSections > 0
      ? `${Math.max(1, currentSection + 1).toString().padStart(2, '0')} / ${totalSections
          .toString()
          .padStart(2, '0')}`
      : '—';

  return (
    <div className={styles.telemetry} role="status" aria-label="Captain's Bridge telemetry">
      <div className={styles.telemetryInner}>
        <div className={styles.telemetryLeft}>
          <span className={styles.telemetryBadge} title="Captain's Bridge reading mode">
            ⚓ BRIDGE
          </span>
          {lesson && (
            <>
              <span className={styles.telemetryDivider} />
              <span className={styles.telemetryCell} title={`Phase ${lesson.phaseNumber} · ${lesson.phaseTitle}`}>
                <span className={styles.telemetryLabel}>lesson</span>
                <span className={styles.telemetryValue}>
                  {lesson.type} · {formatDuration(lesson.minutes)} · phase {lesson.phaseNumber}
                </span>
              </span>
            </>
          )}
          <span className={styles.telemetryDivider} />
          <span className={styles.telemetryCell}>
            <span className={styles.telemetryLabel}>progress</span>
            <span className={styles.telemetryValue}>{pct}%</span>
          </span>
          <span className={`${styles.telemetryDivider} ${styles.telemetryOptional}`} />
          <span className={`${styles.telemetryCell} ${styles.telemetryOptional}`}>
            <span className={styles.telemetryLabel}>section</span>
            <span className={styles.telemetryValue}>{sectionLabel}</span>
          </span>
          <span className={`${styles.telemetryDivider} ${styles.telemetryOptional}`} />
          <span className={`${styles.telemetryCell} ${styles.telemetryOptional}`}>
            <span className={styles.telemetryLabel}>eta</span>
            <span className={styles.telemetryValue}>
              {readingTimeLeft > 0 ? `${readingTimeLeft} min` : 'done'}
            </span>
          </span>
        </div>
        <div className={styles.telemetryRight}>
          <button
            type="button"
            className={`${styles.telemetryBtn} ${focus ? styles.telemetryBtnOn : ''}`}
            onClick={onToggleFocus}
            aria-pressed={focus}
            title="Focus mode (f)">
            <span aria-hidden="true">{focus ? '◉ ' : '○ '}</span>focus
          </button>
          <button
            type="button"
            className={`${styles.telemetryBtn} ${railOpen ? styles.telemetryBtnOn : ''}`}
            onClick={onToggleRail}
            aria-pressed={railOpen}
            title="Toggle right rail (t)">
            <span aria-hidden="true">{railOpen ? '▤ ' : '▥ '}</span>rail
          </button>
          <button
            type="button"
            className={styles.telemetryBtn}
            onClick={onHelp}
            aria-label="Keyboard shortcuts"
            title="Keyboard help (?)">
            ?
          </button>
          <button
            type="button"
            className={styles.telemetryBtn}
            onClick={onDisable}
            title="Switch to Classic view">
            classic
          </button>
        </div>
      </div>
      <div className={styles.telemetryBar} aria-hidden="true">
        <div className={styles.telemetryBarFill} style={{width: `${pct}%`}} />
      </div>
    </div>
  );
}
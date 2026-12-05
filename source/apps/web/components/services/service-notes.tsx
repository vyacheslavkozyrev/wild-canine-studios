import { Prose } from "../prose/prose";
import type { ServiceNote } from "./services-text";
import styles from "./services.module.css";

// The explanation boxes of the services page (F-06 AC-013, screens 04, 05):
// extras and raw files, the deposit and its rules (on sand, to stand out),
// the referral discount, prints with the link to the contact page, and
// delivery, each a heading and its text from the services file.
export function ServiceNotes({ notes }: { notes: readonly ServiceNote[] }) {
  return (
    <div className={styles.notes}>
      {notes.map((note) => (
        <section
          key={note.id}
          className={`${styles.note} ${styles[note.id] ?? ""}`}
          aria-labelledby={`services-${note.id}`}
        >
          <h2 id={`services-${note.id}`} className={styles.noteTitle}>
            {note.title}
          </h2>
          <div className={styles.noteText}>
            <Prose markdown={note.text} />
          </div>
        </section>
      ))}
    </div>
  );
}

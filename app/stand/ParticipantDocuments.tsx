import css from "./stand.module.css";

export default function ParticipantDocuments({ noticeVersion }: { noticeVersion: string }) {
  return (
    <section className={css.participantDocuments} aria-label="Participant documents">
      <p>Read the participant documents below. Version {noticeVersion}.</p>
      <details>
        <summary>Privacy notice</summary>
        <div className={css.documentBody}>
          <p>The HumanPass team at İzmir Bakırçay University’s Department of Management Information Systems studies how people use a mouse during short computer tasks and compares the measurements with controlled automation.</p>
          <p>The stand computer measures task duration, reaction time, accuracy, errors and movement in the task area. These summaries are linked to a randomly generated session code. Your name, signature and declaration that you are 18 or older are kept separately on the signed form.</p>
          <p>If you separately agree to raw mouse recording, parts of Target Hunt, Trace the Circle, Place the Shapes and Follow the Star record pointer positions within the task area, event order, elapsed time, mouse presses and releases, and target information. These records can be used to reconstruct parts of your movements and calculate measures such as speed and pauses.</p>
          <p>If you choose to save your research data, authorized researchers can access the encrypted records on the stand computer for up to 30 days from saving. You can remove the raw recording before saving or finish without saving research data. After saving, keep your session code to identify your record if you ask to withdraw consent.</p>
          <p>Ask staff for the complete privacy notice, including the data controller’s identity, the official request channels and your rights under Article 11 of Türkiye’s Personal Data Protection Law (KVKK).</p>
        </div>
      </details>
      <details>
        <summary>Informed participation form</summary>
        <div className={css.documentBody}>
          <p>Adults aged 18 or older can volunteer for this study. The tasks take about two to three minutes. You will select targets, trace a circle, place shapes and follow a moving star, among other tasks.</p>
          <p>You can skip a task, take a break or stop at any time. The tasks may cause brief hand or eye fatigue or a feeling of time pressure. There is no expected direct benefit to you. You can try the demo without taking part in the study.</p>
          <p>Ask staff any questions before signing. The signed participation form is kept separately from the task records.</p>
          <p><strong>Participation statement.</strong> I am 18 or older. I understand the purpose, tasks and possible risks of the study. I had a chance to ask questions and can stop at any time. I agree to take part voluntarily.</p>
        </div>
      </details>
      <details>
        <summary>Explicit consent choices</summary>
        <div className={css.documentBody}>
          <p><strong>Task summaries.</strong> I explicitly consent to the collection and storage of coded task summaries, including time, reaction, movement, correct choices and errors, for the duration described in the privacy notice and for comparison with controlled automation.</p>
          <p><strong>Optional raw mouse recording.</strong> I separately and explicitly consent to recording pointer positions, timing, event order, mouse presses and releases, and target information during the specified tasks. I consent to these data being kept for the duration described in the privacy notice and used to calculate movement measures and compare them with controlled automation.</p>
          <p>You can consent to task summaries alone. Make your choices on the written consent form. Ask staff how to withdraw consent using your session code.</p>
        </div>
      </details>
    </section>
  );
}

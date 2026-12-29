"use client";

import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import Tasks, { titles } from "./Tasks";
import css from "./stand.module.css";
import ResearchPanel, { standRequest, type ResearchVisit } from "./ResearchPanel";
import { maxSessionSamples, skippedSummary, type TraceSegment } from "./trace";

type Stage = "intro" | "research" | "results" | number;

const TASK_COUNT = titles.length; // 8

const blankResults = (): string[] => Array<string>(TASK_COUNT).fill("");

export default function Stand({ noticeVersion }: { noticeVersion?: string }) {
	const [stage, setStage] = useState<Stage>("intro");
	const [paused, setPaused] = useState(false);
	const [results, setResults] = useState<string[]>(blankResults);
	const submittedRef = useRef<Set<number>>(new Set());
	const resultHeadingRef = useRef<HTMLHeadingElement | null>(null);
	const [visit, setVisit] = useState<ResearchVisit>();
	const [saving, setSaving] = useState(false);
	const [saved, setSaved] = useState(false);
	const [saveError, setSaveError] = useState("");
	const [saveRaw, setSaveRaw] = useState(false);
	const traces = useRef<TraceSegment[]>([]);
	const saveInFlight = useRef(false);

	const started = typeof stage === "number";

	const handleStart = useCallback((researchVisit?: ResearchVisit) => {
		traces.current = [];
		setVisit(researchVisit);
		setSaveRaw(researchVisit?.raw ?? false);
		setSaved(false);
		setSaveError("");
		setStage(0);
		setPaused(false);
		setResults(blankResults());
		submittedRef.current = new Set();
	}, []);

	const advance = useCallback(
		(index: number) => {
			if (index < TASK_COUNT - 1) {
				setStage(index + 1);
			} else {
				setStage("results");
			}
		},
		[],
	);

	const handleComplete = useCallback(
		(index: number) => (detail: string) => {
			if (submittedRef.current.has(index)) return;
			submittedRef.current.add(index);
			setResults((prev) => {
				const next = prev.slice();
				next[index] = detail.trim() || "Completed";
				return next;
			});
			advance(index);
		},
		[advance],
	);

	const handleSkip = useCallback(
		(index: number) => () => {
			if (submittedRef.current.has(index)) return;
			submittedRef.current.add(index);
			setResults((prev) => {
				const next = prev.slice();
				next[index] = skippedSummary;
				return next;
			});
			advance(index);
		},
		[advance],
	);

	const handleReset = () => {
		if (saveInFlight.current) return;
		if (visit && !saved) void standRequest({ action: "cancel", token: visit.token }).catch(() => undefined);
		traces.current = [];
		setVisit(undefined);
		setSaveRaw(false);
		setSaved(false);
		setSaveError("");
		setStage("intro");
		setPaused(false);
		setResults(blankResults());
		submittedRef.current = new Set();
	};

	function collect(segment: TraceSegment) {
		const used = traces.current.reduce((sum, trace) => sum + trace.samples.length, 0);
		if (!visit?.raw || segment.samples.length === 0 || used >= maxSessionSamples) return;
		const available = maxSessionSamples - used;
		traces.current.push({
			...segment,
			samples: segment.samples.slice(0, available),
			truncated: segment.truncated || segment.samples.length > available,
		});
	}

	async function save() {
		if (!visit || saveInFlight.current || saved) return;
		saveInFlight.current = true;
		setSaving(true);
		setSaveError("");
		try {
			await standRequest({ action: "save", token: visit.token, summaries: results, raw: saveRaw, segments: saveRaw ? traces.current : [] });
			traces.current = [];
			setSaved(true);
		} catch (cause) {
			setSaveError(cause instanceof Error ? cause.message : "We could not confirm the save.");
		} finally {
			saveInFlight.current = false;
			setSaving(false);
		}
	}

	useEffect(() => {
		if (stage === "results") {
			resultHeadingRef.current?.focus();
		}
	}, [stage]);

	const completedCount = useMemo(
		() => results.filter((r) => r !== "" && r !== skippedSummary).length,
		[results],
	);
	const skippedCount = useMemo(
		() => results.filter((r) => r === skippedSummary).length,
		[results],
	);

	const summaries = useMemo(
		() =>
			titles.map((title, i) => ({
				title,
				detail: results[i] || "Not attempted",
			})),
		[results],
	);

	const currentIndex = typeof stage === "number" ? stage : -1;
	const discardCurrentTrace = () => {
		traces.current = traces.current.filter((trace) => trace.task !== `T${currentIndex + 1}`);
	};
	const progressPct =
		currentIndex >= 0
			? Math.round(((currentIndex) / TASK_COUNT) * 100)
			: 0;

	return (
		<main lang="en" className={css.shell}>
			<header className={css.header}>
				<div className={css.brand}>
					<span>HumanPass</span>
					<span className={css.tag}>Movement Challenge</span>
				</div>
			</header>

			{stage === "intro" && (
				<section className={css.intro} aria-labelledby="stand-intro">
					<div className={css.introCopy}>
						<h1 id="stand-intro">Movement Challenge</h1>
						<p>
							Explore your reaction time, attention, and mouse movements in eight short tasks.
						</p>
						<p>View your results on this device.</p>
						<button
							type="button"
							className={css.button}
							onClick={() => handleStart()}
						>
							Play without saving
						</button>
						{noticeVersion && (
							<button type="button" className={css.researchEntry} onClick={() => setStage("research")}>
								Join the study with a staff member
							</button>
						)}
					</div>
					<div className={css.motif} aria-hidden="true" />
				</section>
			)}

			{stage === "research" && noticeVersion && (
				<ResearchPanel noticeVersion={noticeVersion} start={handleStart} close={handleReset} />
			)}

			{started && (
				<section className={css.stage} aria-live="polite">
					<div
						className={css.bar}
						role="progressbar"
						aria-valuenow={progressPct}
						aria-valuemin={0}
						aria-valuemax={100}
						aria-label={`Task ${currentIndex + 1} / ${TASK_COUNT}`}
					>
						<span
							className={css.progress}
							style={{ width: `${progressPct}%` }}
						/>
					</div>

					<div className={css.activity} key={currentIndex}>
						<header>
							<p>
								Task {currentIndex + 1} / {TASK_COUNT}
							</p>
							<h2>{titles[currentIndex]}</h2>
						</header>

						{paused ? (
							<p className={css.instruction} role="status">
								Paused. This task will restart when you resume.
							</p>
						) : (
							<Tasks
								index={currentIndex}
								complete={handleComplete(currentIndex)}
								capture={visit?.raw ? collect : undefined}
							/>
						)}

						<div className={css.actions}>
							<button
								type="button"
								className={css.secondary}
								onClick={() => {
									if (!paused) discardCurrentTrace();
									setPaused(!paused);
								}}
							>
								{paused ? "Resume task" : "Pause"}
							</button>
							<button
								type="button"
								className={css.secondary}
								onClick={() => {
									setPaused(false);
									discardCurrentTrace();
									handleSkip(currentIndex)();
								}}
							>
								Skip task
							</button>
							<button
								type="button"
								className={css.secondary}
								onClick={handleReset}
							>
								Exit
							</button>
						</div>
					</div>
				</section>
			)}

			{stage === "results" && (
				<section className={css.results} aria-labelledby="results-heading">
					<span className={css.resultMark} aria-hidden="true">✓</span>
					<div className={css.introCopy}>
						<h2 id="results-heading" ref={resultHeadingRef} tabIndex={-1}>
							Thanks for taking part
						</h2>
						<p>
							Here are your results. You can start over to try again.
						</p>
					</div>

					<div className={css.stats}>
						<div>
							<strong>{completedCount}</strong>
							<span>Completed</span>
						</div>
						<div>
							<strong>{skippedCount}</strong>
							<span>Skipped</span>
						</div>
						<div>
							<strong>{TASK_COUNT}</strong>
							<span>Total</span>
						</div>
					</div>

					<ul className={css.list}>
						{summaries.map((s, i) => (
							<li key={i}>
								<strong>{s.title}</strong>
								<em>{s.detail}</em>
							</li>
						))}
					</ul>

					{visit && (
						<div className={css.researchPanel}>
							<h3>Session {visit.code}</h3>
							{saved ? (
								<p role="status">Your data was encrypted and saved on this computer. Keep your session code if you may want to withdraw it later.</p>
							) : (
								<>
									<p>Data to save includes task summaries{saveRaw && traces.current.length > 0 ? " and the mouse movements you consented to share" : ""}.</p>
									{saveRaw && <button type="button" className={css.secondary} disabled={saving} onClick={() => {
										traces.current = [];
										setSaveRaw(false);
									}}>Remove raw mouse data</button>}
									<button type="button" className={css.button} disabled={saving || completedCount === 0} onClick={() => void save()}>
										{saving ? "Saving…" : "Save my research data"}
									</button>
									{saveError && <p role="alert">{saveError}</p>}
								</>
							)}
						</div>
					)}
					<div className={css.actions}>
						<button
							type="button"
							className={css.button}
							onClick={handleReset}
							disabled={saving}
						>
							{visit && !saved ? "Finish without saving" : "Back to start"}
						</button>
					</div>
				</section>
			)}
		</main>
	);
}

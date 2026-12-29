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
import { maxSessionSamples, type TraceSegment } from "./trace";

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
				next[index] = detail.trim() || "Tamamlandı";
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
				next[index] = "Atlandı";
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
			setSaveError(cause instanceof Error ? cause.message : "Kayıt durumu doğrulanamadı.");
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
		() => results.filter((r) => r !== "" && r !== "Atlandı").length,
		[results],
	);
	const skippedCount = useMemo(
		() => results.filter((r) => r === "Atlandı").length,
		[results],
	);

	const summaries = useMemo(
		() =>
			titles.map((title, i) => ({
				title,
				detail: results[i] || "Yapılmadı",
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
		<div className={css.shell}>
			<header className={css.header}>
				<div className={css.brand}>
					<span>HumanPass</span>
					<span className={css.tag}>Hareket parkuru</span>
				</div>
			</header>

			{stage === "intro" && (
				<section className={css.intro} aria-labelledby="stand-intro">
					<div className={css.introCopy}>
						<h1 id="stand-intro">Hareket parkuru</h1>
						<p>
							Sekiz kısa görevde tepki süreni, dikkatini ve fare
							hareketlerini keşfet.
						</p>
						<p>Sonuçların bu cihazda görünür.</p>
						<button
							type="button"
							className={css.button}
							onClick={() => handleStart()}
						>
							Kaydetmeden oyna
						</button>
						{noticeVersion && (
							<button type="button" className={css.researchEntry} onClick={() => setStage("research")}>
								Görevliyle araştırmaya katıl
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
						aria-label={`Görev ${currentIndex + 1} / ${TASK_COUNT}`}
					>
						<span
							className={css.progress}
							style={{ width: `${progressPct}%` }}
						/>
					</div>

					<div className={css.activity} key={currentIndex}>
						<header>
							<p>
								Görev {currentIndex + 1} / {TASK_COUNT}
							</p>
							<h2>{titles[currentIndex]}</h2>
						</header>

						{paused ? (
							<p className={css.instruction} role="status">
								Ara verdin. Devam ettiğinde bu görev baştan başlayacak.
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
								{paused ? "Göreve dön" : "Ara ver"}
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
								Görevi atla
							</button>
							<button
								type="button"
								className={css.secondary}
								onClick={handleReset}
							>
								Deneyimden çık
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
							Katıldığın için teşekkürler
						</h2>
						<p>
							Kısa bir özet aşağıda. İstersen başa dönüp tekrar
							deneyebilirsin.
						</p>
					</div>

					<div className={css.stats}>
						<div>
							<strong>{completedCount}</strong>
							<span>Tamamlanan</span>
						</div>
						<div>
							<strong>{skippedCount}</strong>
							<span>Atlanan</span>
						</div>
						<div>
							<strong>{TASK_COUNT}</strong>
							<span>Toplam</span>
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
							<h3>Oturum {visit.code}</h3>
							{saved ? (
								<p role="status">Kayıt bu bilgisayarda şifreli olarak saklandı. Geri çekme talebi için oturum kodunu not edebilirsin.</p>
							) : (
								<>
									<p>Kaydedilecek veri: görev özetleri{saveRaw && traces.current.length > 0 ? " ve izin verdiğin fare hareketleri" : ""}.</p>
									{saveRaw && <button type="button" className={css.secondary} disabled={saving} onClick={() => {
										traces.current = [];
										setSaveRaw(false);
									}}>Ham kaydı kaldır</button>}
									<button type="button" className={css.button} disabled={saving || completedCount === 0} onClick={() => void save()}>
										{saving ? "Kaydediliyor…" : "Araştırma verimi kaydet"}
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
							{visit && !saved ? "Kaydetmeden bitir" : "Başa dön"}
						</button>
					</div>
				</section>
			)}
		</div>
	);
}

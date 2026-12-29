"use client";

import { useRef, useState } from "react";
import css from "./stand.module.css";

type Props = { complete: (detail: string) => void };

const products = [
	"Red vase",
	"Blue striped mug",
	"Green cushion",
	"Yellow lamp",
	"White clock",
	"Black frame",
	"Orange plate",
	"Purple bookshelf",
	"Pink towel",
	"Coffee cup",
	"Gray blanket",
	"Gold tray",
];

export function Product({ complete }: Props) {
	const [errors, setErrors] = useState(0);
	const startRef = useRef<number>(Date.now());

	const handleSelect = (name: string) => {
		if (name === "Blue striped mug") {
			const elapsed = ((Date.now() - startRef.current) / 1000).toFixed(2);
			complete(`Time ${elapsed} s, incorrect picks ${errors}`);
		} else {
			setErrors((e) => e + 1);
		}
	};

	return (
		<div>
			<p className={css.instruction}>
				Find the &ldquo;Blue striped mug&rdquo; in the list.
			</p>
			<div className={css.list}>
				{products.map((p) => (
					<div key={p}>
						<button
							type="button"
							className={css.choice}
							style={{ width: "100%", justifyContent: "flex-start" }}
							onClick={() => handleSelect(p)}
						>
							{p}
						</button>
					</div>
				))}
			</div>
			{errors > 0 && (
				<p className={css.feedback}>Incorrect picks {errors}</p>
			)}
		</div>
	);
}

export function Cart({ complete }: Props) {
	const [defter, setDefter] = useState(1);
	const [hasKalem, setHasKalem] = useState(true);
	const [errors, setErrors] = useState(0);
	const [feedback, setFeedback] = useState("");
	const [done, setDone] = useState(false);

	const check = () => {
		if (defter === 2 && !hasKalem) {
			setDone(true);
			complete(`Completed with ${errors} incorrect checks`);
		} else {
			const hints: string[] = [];
			if (defter !== 2) {
				hints.push(`You have ${defter} notebooks. Set the quantity to 2.`);
			}
			if (hasKalem) {
				hints.push("Remove the pen from the cart.");
			}
			setFeedback(hints.join(" "));
			setErrors((e) => e + 1);
		}
	};

	if (done) {
		return (
			<div className={css.cart}>
				<p className={css.instruction}>Result</p>
				<div className={css.feedback}>
					2 notebooks, no pen. Incorrect checks {errors}.
				</div>
			</div>
		);
	}

	return (
		<div className={css.cart}>
			<p className={css.instruction}>
				Cart · Notebooks ×{defter}
				{hasKalem ? ", Pen" : ""}
			</p>
			<p style={{ marginBottom: "1rem", opacity: 0.8 }}>
				Keep exactly 2 notebooks and remove the pen.
			</p>
			<div className={css.grid}>
				<button
					type="button"
					className={css.button}
					onClick={() => setDefter((c) => c + 1)}
				>
					Add one notebook
				</button>
				<button
					type="button"
					className={css.button}
					onClick={() => setDefter((c) => Math.max(0, c - 1))}
				>
					Remove one notebook
				</button>
				<button
					type="button"
					className={css.secondary}
					onClick={() => setHasKalem(false)}
					disabled={!hasKalem}
				>
					Remove the pen
				</button>
				<button type="button" className={css.button} onClick={check}>
					Check cart
				</button>
			</div>
			{feedback && (
				<p className={css.feedback}>
					{feedback}
					{errors > 0 && (
						<>
							<br />
							Incorrect checks {errors}
						</>
					)}
				</p>
			)}
		</div>
	);
}

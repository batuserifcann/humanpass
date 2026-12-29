"use client";

import { useRef, useState } from "react";
import css from "./stand.module.css";

type Props = { complete: (detail: string) => void };

const products = [
	"Kırmızı vazo",
	"Mavi çizgili kupa",
	"Yeşil yastık",
	"Sarı lamba",
	"Beyaz saat",
	"Siyah çerçeve",
	"Turuncu tabak",
	"Mor kitaplık",
	"Pembe havlu",
	"Kahve fincan",
	"Gri örtü",
	"Altın tepsi",
];

export function Product({ complete }: Props) {
	const [errors, setErrors] = useState(0);
	const startRef = useRef<number>(Date.now());

	const handleSelect = (name: string) => {
		if (name === "Mavi çizgili kupa") {
			const elapsed = ((Date.now() - startRef.current) / 1000).toFixed(2);
			complete(`${errors} hata, süre: ${elapsed}s`);
		} else {
			setErrors((e) => e + 1);
		}
	};

	return (
		<div>
			<p className={css.instruction}>
				Listeden &ldquo;Mavi çizgili kupa&rdquo; ürününü bulun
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
				<p className={css.feedback}>Hatalı seçim: {errors}</p>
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
			complete(`${errors} başarısız kontrol ile tamamlandı`);
		} else {
			const hints: string[] = [];
			if (defter !== 2) {
				hints.push(`Defter adedi ${defter}; hedef tam 2.`);
			}
			if (hasKalem) {
				hints.push("Kalem hala sepette; çıkarmanız gerekiyor.");
			}
			setFeedback(hints.join(" "));
			setErrors((e) => e + 1);
		}
	};

	if (done) {
		return (
			<div className={css.cart}>
				<p className={css.instruction}>Sonuç</p>
				<div className={css.feedback}>
					Defter: 2, Kalem: yok. Başarısız kontrol: {errors}.
				</div>
			</div>
		);
	}

	return (
		<div className={css.cart}>
			<p className={css.instruction}>
				Sepet: Defter ×{defter}
				{hasKalem ? ", Kalem" : ""}
			</p>
			<p style={{ marginBottom: "1rem", opacity: 0.8 }}>
				Hedef: 2 defter, kalem olmadan.
			</p>
			<div className={css.grid}>
				<button
					type="button"
					className={css.button}
					onClick={() => setDefter((c) => c + 1)}
				>
					Defter adedini artır
				</button>
				<button
					type="button"
					className={css.button}
					onClick={() => setDefter((c) => Math.max(0, c - 1))}
				>
					Defter adedini azalt
				</button>
				<button
					type="button"
					className={css.secondary}
					onClick={() => setHasKalem(false)}
					disabled={!hasKalem}
				>
					Kalemi çıkar
				</button>
				<button type="button" className={css.button} onClick={check}>
					Sonucu kontrol et
				</button>
			</div>
			{feedback && (
				<p className={css.feedback}>
					{feedback}
					{errors > 0 && (
						<>
							<br />
							Başarısız kontrol: {errors}
						</>
					)}
				</p>
			)}
		</div>
	);
}

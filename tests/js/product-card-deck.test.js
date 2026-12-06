/**
 * Product Card stacked deck (blocks/product-card/view.js) without GSAP:
 * JS writes target transform / opacity / z-index inline and the CSS
 * transition in style.css animates it.
 */

const fs = require('fs');
const path = require('path');

document.body.innerHTML = `
<div class="beplus-vmn-product-card" data-autoplay="false" data-delay="3000">
	<div class="beplus-vmn-product-card__track">
		${[0, 1, 2, 3]
			.map(
				(i) =>
					`<div class="beplus-vmn-product-card__slide"><div class="beplus-vmn-product-card__card">Card ${i}</div></div>`
			)
			.join('')}
	</div>
	<button class="beplus-vmn-product-card__arrow--prev">Prev</button>
	<button class="beplus-vmn-product-card__arrow--next">Next</button>
	${[0, 1, 2, 3]
		.map(
			(i) =>
				`<button class="beplus-vmn-product-card__dot" data-index="${i}"></button>`
		)
		.join('')}
</div>`;

jest.useFakeTimers();
require('../../blocks/product-card/view.js');

const slides = () =>
	Array.from(document.querySelectorAll('.beplus-vmn-product-card__slide'));
const TRANSFORM =
	/^translate\((-?[\d.]+)px, (-?[\d.]+)px\) rotate\((-?[\d.]+)deg\) scale\(([\d.]+)\)$/;

function parse(el) {
	const m = TRANSFORM.exec(el.style.transform);
	expect(m).not.toBeNull();
	return { x: +m[1], y: +m[2], rotation: +m[3], scale: +m[4] };
}

test('works without a gsap global', () => {
	expect(window.gsap).toBeUndefined();
	expect(
		document.querySelector('.beplus-vmn-product-card')._deck
	).toBeDefined();
});

test('initial fan: active card straight on top, others offset and rotated', () => {
	const [a, b, c] = slides();
	expect(parse(a)).toEqual({ x: 0, y: 0, rotation: 0, scale: 1 });
	expect(a.style.opacity).toBe('1');
	expect(a.style.zIndex).toBe('4');
	expect(a.classList.contains('is-active')).toBe(true);

	const pb = parse(b);
	expect(pb.x).toBe(10);
	expect(pb.y).toBe(20);
	expect(pb.scale).toBeCloseTo(0.96);
	expect(Math.abs(pb.rotation)).toBeGreaterThanOrEqual(2);
	expect(b.style.opacity).toBe('0.85');
	expect(b.style.zIndex).toBe('3');
	expect(parse(c).y).toBe(40);
});

test('next retargets every slide; the lock keeps the 650ms cadence', () => {
	document.querySelector('.beplus-vmn-product-card__arrow--next').click();
	const [a, b] = slides();
	expect(b.classList.contains('is-active')).toBe(true);
	expect(parse(b)).toEqual({ x: 0, y: 0, rotation: 0, scale: 1 });
	expect(parse(a).x).toBe(-10);

	// A rapid second click inside the transition window is ignored, as before.
	document.querySelector('.beplus-vmn-product-card__arrow--next').click();
	expect(b.classList.contains('is-active')).toBe(true);

	jest.advanceTimersByTime(650);
	document.querySelector('.beplus-vmn-product-card__arrow--next').click();
	expect(slides()[2].classList.contains('is-active')).toBe(true);
});

test('style.css: power2.out-equivalent 0.6s transition, none for reduced motion', () => {
	const css = fs.readFileSync(
		path.join(__dirname, '../../blocks/product-card/style.css'),
		'utf8'
	);
	expect(css).toContain('--beplus-vmn-deck-duration: 0.6s;');
	expect(css).toContain(
		'--beplus-vmn-deck-easing: cubic-bezier(0.33, 1, 0.68, 1);'
	);
	expect(css).toMatch(
		/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.beplus-vmn-product-card__slide\s*\{\s*transition: none/
	);
});

test('style.css: the card becoming active rises at once (z-index 0s), the leaving card keeps the delayed drop', () => {
	const css = fs.readFileSync(
		path.join(__dirname, '../../blocks/product-card/style.css'),
		'utf8'
	);
	expect(css).toContain('z-index 0.5s step-end;');
	expect(css).toMatch(
		/\.beplus-vmn-product-card__slide\.is-active\s*\{[^}]*z-index 0s;/
	);
});

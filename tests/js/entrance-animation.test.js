/**
 * Mega panel item entrance in assets/js/frontend.js (Web Animations API).
 *
 * Covers the easing, duration and stagger carried over from the former GSAP
 * tween, cancellation on close / re-open, the reduced-motion static path and
 * the static fallback when element.animate() is unavailable.
 */

let reducedMotion = false;

window.matchMedia = (query) => ({
	get matches() {
		if (query.includes('prefers-reduced-motion')) {
			return reducedMotion;
		}
		const min = /min-width:\s*(\d+)px/.exec(query);
		const max = /max-width:\s*(\d+)px/.exec(query);
		return (
			(!min || 1440 >= Number(min[1])) && (!max || 1440 <= Number(max[1]))
		);
	},
	media: query,
	addEventListener() {},
	removeEventListener() {},
});

const ITEMS = [
	'animation-fade-in-up',
	'animation-fade-in-down',
	'animation-fade-in-left',
	'animation-fade-in-right',
	'animation-zoom-in',
	'animation-zoom-out',
	'animation-fade-in-up',
	'animation-fade-in-up',
];

document.body.innerHTML = `
<nav class="is-desktop-only">
	<ul class="beplus-nav-menu">
		<li id="menu-item-2" class="menu-item has-mega-menu">
			<a href="/shop/">Shop</a>
			<div class="beplus-vmn-mega-panel" data-width="full"><div class="beplus-vmn-mega-panel__inner">
				${ITEMS.map((c, i) => `<div class="item ${c}" data-i="${i}">Item ${i}</div>`).join('')}
			</div></div>
		</li>
	</ul>
</nav>
<a id="outside" href="/outside/">Outside</a>`;

const animations = [];
function mockAnimate() {
	const animation = { cancel: jest.fn(), onfinish: null };
	animations.push({ el: this, args: Array.from(arguments), animation });
	return animation;
}

window.Element.prototype.animate = mockAnimate;
require('../../assets/js/frontend.js');

const li = document.getElementById('menu-item-2');
const items = () => Array.from(document.querySelectorAll('.item'));

function open() {
	li.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
}
function close() {
	document.body.dispatchEvent(
		new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
	);
}

beforeEach(() => {
	close();
	animations.length = 0;
	reducedMotion = false;
	window.Element.prototype.animate = mockAnimate;
});

test('animates every item with power2.out easing, 450ms and capped 40ms stagger', () => {
	open();
	expect(animations).toHaveLength(ITEMS.length);
	animations.forEach(({ args }, i) => {
		const [, options] = args;
		expect(options.easing).toBe('cubic-bezier(0.33, 1, 0.68, 1)');
		expect(options.duration).toBe(450);
		expect(options.delay).toBe(Math.min(i * 40, 240));
		expect(options.fill).toBe('backwards');
	});
	expect(animations.map(({ args }) => args[1].delay)).toEqual([
		0, 40, 80, 120, 160, 200, 240, 240,
	]);
});

test('start frame matches the animation-* class, end frame is identity', () => {
	open();
	const from = animations.map(({ args }) => args[0][0]);
	expect(from.map((f) => f.transform)).toEqual([
		'translate(0px, 14px) scale(1)',
		'translate(0px, -14px) scale(1)',
		// Left / right keep the default 14px rise, exactly as the GSAP tween did.
		'translate(-14px, 14px) scale(1)',
		'translate(14px, 14px) scale(1)',
		'translate(0px, 14px) scale(0.94)',
		'translate(0px, 14px) scale(1.06)',
		'translate(0px, 14px) scale(1)',
		'translate(0px, 14px) scale(1)',
	]);
	from.forEach((f) => expect(f.opacity).toBe(0));
	animations.forEach(({ args }) => {
		expect(args[0][1]).toEqual({
			opacity: 1,
			transform: 'translate(0px, 0px) scale(1)',
		});
	});
	// The settled state is inline, so it holds once the animation ends.
	items().forEach((el) => {
		expect(el.style.opacity).toBe('1');
		expect(el.style.transform).toBe('');
		expect(el.classList.contains('nextora-scroll-animation--ready')).toBe(
			true
		);
	});
});

test('closing cancels running entrances and clears inline state', () => {
	open();
	const first = animations.map(({ animation }) => animation);
	close();
	first.forEach((a) => expect(a.cancel).toHaveBeenCalledTimes(1));
	items().forEach((el) => {
		expect(el.style.opacity).toBe('');
		expect(el.style.transform).toBe('');
	});
});

test('re-opening restarts the entrance without stacking animations', () => {
	open();
	close();
	animations.length = 0;
	open();
	expect(animations).toHaveLength(ITEMS.length);
});

test('reduced motion: no animation, final state applied immediately', () => {
	reducedMotion = true;
	open();
	expect(animations).toHaveLength(0);
	items().forEach((el) => {
		expect(el.style.opacity).toBe('1');
		expect(el.style.transform).toBe('none');
		expect(el.classList.contains('nextora-scroll-animation--ready')).toBe(
			true
		);
	});
});

test('without element.animate(), items are shown statically', () => {
	delete window.Element.prototype.animate;
	open();
	expect(animations).toHaveLength(0);
	items().forEach((el) => {
		expect(el.style.opacity).toBe('1');
		expect(el.style.transform).toBe('none');
	});
});

test('reduced motion is read on every open, so toggling the setting applies', () => {
	reducedMotion = true;
	open();
	expect(animations).toHaveLength(0);
	close();
	reducedMotion = false;
	animations.length = 0;
	open();
	expect(animations).toHaveLength(ITEMS.length);
});
